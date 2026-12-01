import { defaultHttpClient, type HttpClient } from './httpClient';
import type {
  AdminCheckResponse,
  AuthMeResponse,
  AuthSessionResponse,
  GoogleLoginDto,
  LogoutDto,
  LogoutResponse,
  OtpRequestDto,
  OtpRequestResponse,
  OtpVerifyDto,
  PasswordLoginDto,
  RefreshTokenDto,
  RefreshTokenResponse,
  RegisterDto,
  TenantContextResponse,
} from './types';

export function createAuthApi(client: HttpClient = defaultHttpClient) {
  return {
    requestOtp(payload: OtpRequestDto): Promise<OtpRequestResponse> {
      return client.request<OtpRequestResponse>('/auth/otp/request', {
        method: 'POST',
        body: payload,
        skipAuthRefresh: true,
      });
    },

    verifyOtp(payload: OtpVerifyDto): Promise<AuthSessionResponse> {
      return client.request<AuthSessionResponse>('/auth/otp/verify', {
        method: 'POST',
        body: payload,
        skipAuthRefresh: true,
      });
    },

    loginWithPassword(payload: PasswordLoginDto): Promise<AuthSessionResponse> {
      return client.request<AuthSessionResponse>('/auth/login', {
        method: 'POST',
        body: payload,
        skipAuthRefresh: true,
      });
    },

    registerWithPassword(payload: RegisterDto): Promise<AuthSessionResponse> {
      return client.request<AuthSessionResponse>('/auth/register', {
        method: 'POST',
        body: payload,
        skipAuthRefresh: true,
      });
    },

    loginWithGoogle(payload: GoogleLoginDto): Promise<AuthSessionResponse> {
      return client.request<AuthSessionResponse>('/auth/google', {
        method: 'POST',
        body: payload,
        skipAuthRefresh: true,
      });
    },

    refreshSession(payload: RefreshTokenDto): Promise<RefreshTokenResponse> {
      return client.request<RefreshTokenResponse>('/auth/refresh', {
        method: 'POST',
        body: payload,
        skipAuthRefresh: true,
      });
    },

    logoutSession(payload: LogoutDto, accessToken?: string | null): Promise<LogoutResponse> {
      return client.request<LogoutResponse>('/auth/logout', {
        method: 'POST',
        body: payload,
        accessToken,
        skipAuthRefresh: true,
      });
    },

    getMe(accessToken?: string | null): Promise<AuthMeResponse> {
      return client.request<AuthMeResponse>('/auth/me', {
        method: 'GET',
        accessToken,
      });
    },

    checkTenantContext(tenantId: string): Promise<TenantContextResponse> {
      return client.request<TenantContextResponse>(
        `/tenants/${encodeURIComponent(tenantId)}/context`,
        { method: 'GET' },
      );
    },

    checkTenantAdmin(tenantId: string): Promise<AdminCheckResponse> {
      return client.request<AdminCheckResponse>(
        `/tenants/${encodeURIComponent(tenantId)}/admin-check`,
        { method: 'GET' },
      );
    },

    checkPlatformAdmin(): Promise<AdminCheckResponse> {
      return client.request<AdminCheckResponse>('/admin/platform-check', {
        method: 'GET',
      });
    },
  };
}

export const authApi = createAuthApi();
