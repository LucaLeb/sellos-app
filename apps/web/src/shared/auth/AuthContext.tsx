import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createAuthApi } from '../api/authApi';
import { createConsumerApi, type ConsumerApi } from '../api/consumerApi';
import { createHttpClient } from '../api/httpClient';
import { createMerchantApi, type MerchantApi } from '../api/merchantApi';
import { createPlatformApi, type PlatformApi } from '../api/platformApi';
import type {
  AuthSessionResponse,
  AuthUser,
  GoogleLoginDto,
  OtpRequestDto,
  OtpVerifyDto,
  PasswordLoginDto,
  RegisterDto,
  TenantMembershipSummary,
} from '../api/types';
import { AuthContext, type AuthApi, type AuthContextValue } from './authContextStore';
import {
  clearStoredSession,
  loadStoredSession,
  saveStoredSession,
  type StoredSessionTokens,
} from './sessionStorage';

export interface AuthProviderProps {
  children: ReactNode;
  authApiOverride?: AuthApi;
  consumerApiOverride?: ConsumerApi;
  merchantApiOverride?: MerchantApi;
  platformApiOverride?: PlatformApi;
}

export function AuthProvider({
  children,
  authApiOverride,
  consumerApiOverride,
  merchantApiOverride,
  platformApiOverride,
}: AuthProviderProps) {
  const initialTokens = useMemo(() => loadStoredSession(), []);
  const [tokens, setTokens] = useState<StoredSessionTokens | null>(initialTokens);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [memberships, setMemberships] = useState<TenantMembershipSummary[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(initialTokens !== null);

  const tokensRef = useRef<StoredSessionTokens | null>(initialTokens);
  const refreshPromiseRef = useRef<Promise<string | null> | null>(null);

  const clearSession = useCallback(() => {
    tokensRef.current = null;
    clearStoredSession();
    setTokens(null);
    setUser(null);
    setMemberships([]);
  }, []);

  const persistSession = useCallback((nextTokens: StoredSessionTokens) => {
    tokensRef.current = nextTokens;
    saveStoredSession(nextTokens);
    setTokens(nextTokens);
  }, []);

  const rawClient = useMemo(() => createHttpClient(), []);
  const rawAuthApi = useMemo(
    () => authApiOverride ?? createAuthApi(rawClient),
    [authApiOverride, rawClient],
  );

  const refreshAccessToken = useCallback(async (): Promise<string | null> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    const currentRefreshToken = tokensRef.current?.refreshToken;
    if (!currentRefreshToken) {
      clearSession();
      return null;
    }

    const promise = (async () => {
      try {
        const refreshed = await rawAuthApi.refreshSession({
          refreshToken: currentRefreshToken,
        });
        persistSession({
          accessToken: refreshed.accessToken,
          refreshToken: refreshed.refreshToken,
        });
        return refreshed.accessToken;
      } catch {
        clearSession();
        return null;
      } finally {
        refreshPromiseRef.current = null;
      }
    })();

    refreshPromiseRef.current = promise;
    return promise;
  }, [clearSession, persistSession, rawAuthApi]);

  const authedClient = useMemo(
    () =>
      createHttpClient({
        getAccessToken: () => tokensRef.current?.accessToken ?? null,
        onRefreshToken: refreshAccessToken,
      }),
    [refreshAccessToken],
  );

  const authApi = useMemo(
    () => authApiOverride ?? createAuthApi(authedClient),
    [authApiOverride, authedClient],
  );

  const consumerApi = useMemo(
    () => consumerApiOverride ?? createConsumerApi(authedClient),
    [consumerApiOverride, authedClient],
  );

  const merchantApi = useMemo(
    () => merchantApiOverride ?? createMerchantApi(authedClient),
    [merchantApiOverride, authedClient],
  );

  const platformApi = useMemo(
    () => platformApiOverride ?? createPlatformApi(authedClient),
    [platformApiOverride, authedClient],
  );

  const applyAuthSession = useCallback(
    (response: AuthSessionResponse) => {
      persistSession({
        accessToken: response.accessToken,
        refreshToken: response.refreshToken,
      });
      setUser(response.user);
      setMemberships(response.user.memberships ?? []);
    },
    [persistSession],
  );

  const refreshProfile = useCallback(async () => {
    if (!tokensRef.current?.accessToken) {
      clearSession();
      return;
    }
    const me = await authApi.getMe();
    setUser(me.user);
    setMemberships(me.memberships ?? []);
  }, [authApi, clearSession]);

  useEffect(() => {
    if (!initialTokens) {
      return;
    }

    let active = true;
    authApi
      .getMe(initialTokens.accessToken)
      .then((me) => {
        if (!active) return;
        setUser(me.user);
        setMemberships(me.memberships ?? []);
      })
      .catch(() => {
        if (!active) return;
        clearSession();
      })
      .finally(() => {
        if (!active) return;
        setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authApi, clearSession, initialTokens]);

  const requestOtp = useCallback(
    (payload: OtpRequestDto) => authApi.requestOtp(payload),
    [authApi],
  );

  const verifyOtp = useCallback(
    async (payload: OtpVerifyDto) => {
      const result = await authApi.verifyOtp(payload);
      applyAuthSession(result);
      return result;
    },
    [applyAuthSession, authApi],
  );

  const loginWithPassword = useCallback(
    async (payload: PasswordLoginDto) => {
      const result = await authApi.loginWithPassword(payload);
      applyAuthSession(result);
      return result;
    },
    [applyAuthSession, authApi],
  );

  const registerWithPassword = useCallback(
    async (payload: RegisterDto) => {
      const result = await authApi.registerWithPassword(payload);
      applyAuthSession(result);
      return result;
    },
    [applyAuthSession, authApi],
  );

  const loginWithGoogle = useCallback(
    async (payload: GoogleLoginDto) => {
      const result = await authApi.loginWithGoogle(payload);
      applyAuthSession(result);
      return result;
    },
    [applyAuthSession, authApi],
  );

  const logout = useCallback(
    async (allSessions = false) => {
      const current = tokensRef.current;
      try {
        if (current?.accessToken) {
          await authApi.logoutSession(
            {
              refreshToken: current.refreshToken,
              allSessions,
            },
            current.accessToken,
          );
        }
      } catch {
        // Always clear local session even if backend session was already revoked/offline.
      } finally {
        clearSession();
      }
    },
    [authApi, clearSession],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      memberships,
      accessToken: tokens?.accessToken ?? null,
      isAuthenticated: Boolean(tokens?.accessToken && user),
      isLoading,
      authApi,
      consumerApi,
      merchantApi,
      platformApi,
      requestOtp,
      verifyOtp,
      loginWithPassword,
      registerWithPassword,
      loginWithGoogle,
      logout,
      refreshProfile,
      clearSession,
    }),
    [
      authApi,
      clearSession,
      consumerApi,
      isLoading,
      loginWithGoogle,
      loginWithPassword,
      logout,
      memberships,
      merchantApi,
      platformApi,
      refreshProfile,
      registerWithPassword,
      requestOtp,
      tokens?.accessToken,
      user,
      verifyOtp,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
