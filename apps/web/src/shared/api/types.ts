import type { TenantRole } from '@loyalty/shared-types';

export type ConsentScope = 'TERMS' | 'PRIVACY' | 'MARKETING';
export type OtpPurpose = 'AUTH' | 'VERIFY_PHONE';

export interface ConsentInput {
  scope: ConsentScope;
  version: string;
  granted: boolean;
}

export interface TenantMembershipSummary {
  tenantId: string;
  tenantSlug: string;
  tenantName?: string;
  role: TenantRole;
  status: string;
}

export interface AuthUser {
  id: string;
  phone: string | null;
  email: string | null;
  fullName: string | null;
  isPlatformAdmin: boolean;
  status?: string;
  memberships?: TenantMembershipSummary[];
}

export interface HealthLiveResponse {
  status: 'ok';
  timestamp: string;
}

export interface HealthReadyResponse {
  status: 'ok' | 'error';
  database: 'up' | 'down';
  timestamp: string;
}

export interface OtpRequestDto {
  phone: string;
  purpose?: OtpPurpose;
}

export interface OtpRequestResponse {
  challengeId: string;
  expiresAt: string;
  expiresInSeconds: number;
}

export interface OtpVerifyDto {
  phone: string;
  code: string;
  purpose?: OtpPurpose;
  fullName?: string;
  consents?: ConsentInput[];
}

export interface PasswordLoginDto {
  identifier: string;
  password: string;
}

export interface AuthSessionResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  user: AuthUser;
}

export interface RefreshTokenDto {
  refreshToken: string;
}

export interface RefreshTokenResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export interface LogoutDto {
  refreshToken?: string;
  allSessions?: boolean;
}

export interface LogoutResponse {
  revoked: boolean;
}

export interface AuthMeResponse {
  user: AuthUser;
  memberships: TenantMembershipSummary[];
}

export interface TenantContextResponse {
  tenant: {
    id: string;
    name?: string;
    slug?: string;
    status?: string;
  };
  membership: TenantMembershipSummary;
}

export interface AdminCheckResponse {
  ok?: boolean;
  allowed?: boolean;
}
