import type {
  BranchStatus,
  TenantRole,
  TenantStatus,
} from '@loyalty/shared-types';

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
  tenantStatus?: TenantStatus;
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

export interface TenantCategorySummary {
  id: string;
  slug: string;
  name: string;
  sortOrder: number;
}

export interface MerchantProfile {
  id: string;
  tenantId: string;
  categoryId: string | null;
  description: string | null;
  publicPhone: string | null;
  whatsapp: string | null;
  website: string | null;
  addressLine: string | null;
  city: string | null;
  province: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MerchantProfileResponse {
  tenant: {
    id: string;
    name: string;
    slug: string;
    status: TenantStatus;
  };
  profile: MerchantProfile | null;
  category: TenantCategorySummary | null;
}

export interface RegisterTenantInput {
  name: string;
  description?: string;
  categoryId?: string;
  publicPhone?: string;
  whatsapp?: string;
  website?: string;
  addressLine?: string;
  city?: string;
  province?: string;
  logoUrl?: string;
  coverUrl?: string;
}

export interface RegisterTenantResponse {
  tenant: { id: string; name: string; slug: string; status: TenantStatus };
  membershipId: string;
  role: TenantRole;
}

export interface UpdateMerchantProfileInput {
  name?: string;
  categoryId?: string | null;
  description?: string | null;
  publicPhone?: string | null;
  whatsapp?: string | null;
  website?: string | null;
  addressLine?: string | null;
  city?: string | null;
  province?: string | null;
  logoUrl?: string | null;
  coverUrl?: string | null;
}

export interface BusinessHourInput {
  dayOfWeek: number;
  opensAtMinutes: number;
  closesAtMinutes: number;
  isClosed: boolean;
}

export interface BranchBusinessHour extends BusinessHourInput {
  id: string;
}

export interface TenantBranch {
  id: string;
  tenantId: string;
  name: string;
  addressLine: string;
  city: string | null;
  province: string | null;
  phone: string | null;
  isPrimary: boolean;
  status: BranchStatus;
  businessHours: BranchBusinessHour[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateBranchInput {
  name: string;
  addressLine: string;
  city?: string;
  province?: string;
  phone?: string;
  isPrimary?: boolean;
  status?: BranchStatus;
  businessHours?: BusinessHourInput[];
}

export type UpdateBranchInput = Partial<CreateBranchInput>;

export interface TenantMemberUser {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string | null;
  status: string;
}

export interface TenantMember {
  id: string;
  tenantId: string;
  userId: string;
  role: TenantRole;
  status: string;
  user: TenantMemberUser;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTenantMemberInput {
  email: string;
  fullName?: string;
  role: TenantRole;
  password?: string;
}

export interface UpdateTenantMemberInput {
  role?: TenantRole;
  status?: 'ACTIVE' | 'SUSPENDED';
}

export interface ConsumerUser {
  id: string;
  phone: string | null;
  email: string | null;
  fullName: string | null;
  phoneVerified: boolean;
  phoneVerifiedAt: string | null;
  status: string;
}

export interface CustomerProfile {
  id: string;
  displayName: string | null;
  birthDate: string | null;
  city: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConsumerProfileResponse {
  user: ConsumerUser;
  profile: CustomerProfile | null;
}

export interface UpdateConsumerProfileInput {
  fullName?: string;
  displayName?: string;
  birthDate?: string;
  city?: string;
}

export interface IssueQrResult {
  token: string;
  expiresAt: string;
  expiresInSeconds: number;
}

export interface ScanQrInput {
  token: string;
  branchId?: string;
}

export interface ScanQrResult {
  customer: {
    id: string;
    displayName: string;
    phoneVerified: boolean;
  };
  tenantId: string;
  branch: { id: string; name: string } | null;
  consumedAt: string;
}

export interface PlatformTenantListItem {
  id: string;
  name: string;
  slug: string;
  status: TenantStatus;
  category: { id: string; slug: string; name: string } | null;
  counts: { members: number; branches: number };
  createdAt: string;
}

export interface PlatformTenantListResponse {
  items: PlatformTenantListItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ListPlatformTenantsQuery {
  status?: TenantStatus;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface CreatePlatformTenantInput {
  name: string;
  slug?: string;
  status?: TenantStatus;
  categoryId?: string;
  ownerEmail?: string;
  ownerFullName?: string;
  ownerPassword?: string;
}

export interface UpdatePlatformTenantStatusInput {
  status: TenantStatus;
  reason?: string;
}
