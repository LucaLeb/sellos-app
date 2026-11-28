import { createContext, useContext } from 'react';
import type {
  AuthSessionResponse,
  AuthUser,
  OtpRequestDto,
  OtpRequestResponse,
  OtpVerifyDto,
  PasswordLoginDto,
  TenantMembershipSummary,
} from '../api/types';
import type { createAuthApi } from '../api/authApi';

export type AuthApi = ReturnType<typeof createAuthApi>;

export interface AuthContextValue {
  user: AuthUser | null;
  memberships: TenantMembershipSummary[];
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authApi: AuthApi;
  requestOtp: (payload: OtpRequestDto) => Promise<OtpRequestResponse>;
  verifyOtp: (payload: OtpVerifyDto) => Promise<AuthSessionResponse>;
  loginWithPassword: (payload: PasswordLoginDto) => Promise<AuthSessionResponse>;
  logout: (allSessions?: boolean) => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearSession: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de AuthProvider.');
  }
  return ctx;
}
