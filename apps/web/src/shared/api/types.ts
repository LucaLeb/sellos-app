import type {
  BranchStatus,
  LoyaltyProgramType,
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

export interface LoyaltyProgram {
  id: string;
  tenantId: string;
  name: string;
  description: string | null;
  type: LoyaltyProgramType;
  status: 'ACTIVE' | 'INACTIVE';
  stampsRequired: number | null;
  pointsPerUnit: number | null;
  minPurchaseAmount: number | null;
  createdAt: string;
}

export interface LoyaltyReward {
  id: string;
  tenantId: string;
  programId: string;
  name: string;
  description: string | null;
  costStamps: number | null;
  costPoints: number | null;
  stock: number | null;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface LoyaltyAccount {
  id: string;
  tenantId: string;
  programId: string;
  userId: string;
  stampsBalance: number;
  pointsBalance: number;
  lifetimeStamps: number;
  lifetimePoints: number;
  updatedAt: string;
}

export interface LoyaltyTier {
  id: string;
  tenantId: string;
  programId: string;
  name: string;
  minPoints: number;
  minStamps: number;
  benefits: string | null;
  sortOrder: number;
}

export interface CreateLoyaltyTierInput {
  name: string;
  minPoints?: number;
  minStamps?: number;
  benefits?: string;
  sortOrder?: number;
}

export interface UpdateLoyaltyTierInput {
  name?: string;
  minPoints?: number;
  minStamps?: number;
  benefits?: string | null;
  sortOrder?: number;
}

export type PromotionType =
  | 'PERCENTAGE'
  | 'FIXED_AMOUNT'
  | 'TWO_FOR_ONE'
  | 'PRODUCT';

export type PromotionStatus = 'ACTIVE' | 'INACTIVE';

export interface Promotion {
  id: string;
  tenantId: string;
  name: string;
  description: string | null;
  type: PromotionType;
  code: string | null;
  value: number | null;
  startsAt: string | null;
  endsAt: string | null;
  maxTotalRedemptions: number | null;
  maxPerUser: number;
  minPurchaseAmount: number | null;
  conditions: string | null;
  status: PromotionStatus;
  redemptionCount?: number;
}

export interface ConsumerPromotion extends Promotion {
  tenantName: string;
  tenantSlug: string;
}

export interface PromotionRedemption {
  id: string;
  tenantId: string;
  promotionId: string;
  userId: string;
  branchId: string | null;
  actorUserId: string | null;
  slot: number;
  userSlot: number;
  purchaseAmount: number | null;
  valueApplied: number | null;
  createdAt: string;
  promotionName?: string;
  customerName?: string;
  branchName?: string | null;
}

export interface PromotionRedeemResponse {
  promotion: Promotion;
  redemption: PromotionRedemption;
  remainingTotal: number | null;
  remainingPerUser: number | null;
}

export interface CreatePromotionInput {
  name: string;
  description?: string;
  type: PromotionType;
  code?: string;
  value?: number;
  startsAt?: string;
  endsAt?: string;
  maxTotalRedemptions?: number;
  maxPerUser?: number;
  minPurchaseAmount?: number;
  conditions?: string;
  status?: PromotionStatus;
}

export type UpdatePromotionInput = Partial<CreatePromotionInput>;

export interface RedeemPromotionInput {
  promotionId?: string;
  code?: string;
  userId: string;
  branchId: string;
  purchaseAmount?: number;
  idempotencyKey: string;
  note?: string;
}

export interface Referral {
  id: string;
  status: 'PENDING' | 'QUALIFIED' | 'CANCELLED';
  qualifiedAt: string | null;
  createdAt: string;
  inviteeName: string;
}

export interface ReferralOverview {
  code: string;
  referrals: Referral[];
}

export interface LoyaltyTransaction {
  id: string;
  tenantId: string;
  programId: string;
  userId: string;
  branchId: string | null;
  actorUserId: string | null;
  rewardId: string | null;
  type: string;
  source: string;
  stampsDelta: number;
  pointsDelta: number;
  purchaseAmount: number | null;
  stampsBalanceAfter: number;
  pointsBalanceAfter: number;
  reason: string | null;
  createdAt: string;
  programName?: string;
  rewardName?: string | null;
  branchName?: string | null;
  customerName?: string | null;
}

export interface CreateLoyaltyProgramInput {
  name: string;
  description?: string;
  type: LoyaltyProgramType;
  stampsRequired?: number;
  pointsPerUnit?: number;
  minPurchaseAmount?: number;
}

export interface UpdateLoyaltyProgramInput {
  name?: string;
  description?: string | null;
  status?: 'ACTIVE' | 'INACTIVE';
  stampsRequired?: number;
  pointsPerUnit?: number;
  minPurchaseAmount?: number | null;
}

export interface CreateRewardInput {
  name: string;
  description?: string;
  costStamps?: number;
  costPoints?: number;
  stock?: number;
}

export interface UpdateRewardInput {
  name?: string;
  description?: string | null;
  costStamps?: number;
  costPoints?: number;
  stock?: number | null;
  status?: 'ACTIVE' | 'INACTIVE';
}

export interface EarnLoyaltyInput {
  programId: string;
  userId: string;
  branchId: string;
  quantity?: number;
  purchaseAmount?: number;
  idempotencyKey: string;
  note?: string;
}

export interface RedeemLoyaltyInput {
  programId: string;
  userId: string;
  rewardId: string;
  branchId: string;
  idempotencyKey: string;
  note?: string;
}

export interface LoyaltyEarnResponse {
  program: LoyaltyProgram;
  account: LoyaltyAccount;
  transaction: LoyaltyTransaction;
  rewardAvailable: boolean;
}

export interface LoyaltyRedeemResponse {
  program: LoyaltyProgram;
  reward: LoyaltyReward;
  account: LoyaltyAccount;
  transaction: LoyaltyTransaction;
}

export interface ConsumerLoyaltyAccount {
  account: LoyaltyAccount;
  program: LoyaltyProgram;
  tenant: { id: string; name: string; slug: string };
  rewards: LoyaltyReward[];
  tier: LoyaltyTier | null;
  nextTier: LoyaltyTier | null;
  tierProgress: number | null;
}

export interface MerchantCustomerLoyalty {
  user: {
    id: string;
    fullName: string | null;
    email: string | null;
    phone: string | null;
    displayName: string | null;
  };
  programs: Array<{
    program: LoyaltyProgram;
    account: LoyaltyAccount | null;
    rewards: LoyaltyReward[];
    tier: LoyaltyTier | null;
    nextTier: LoyaltyTier | null;
    tierProgress: number | null;
  }>;
}

export interface MerchantCustomerAccount {
  account: LoyaltyAccount;
  program: { id: string; name: string; type: LoyaltyProgramType };
  user: {
    id: string;
    fullName: string | null;
    email: string | null;
    phone: string | null;
    displayName: string | null;
  };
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
