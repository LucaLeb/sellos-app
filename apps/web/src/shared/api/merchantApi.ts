import { defaultHttpClient, type HttpClient } from './httpClient';
import type {
  AdCampaign,
  CreateBranchInput,
  CreateLoyaltyProgramInput,
  CreateLoyaltyTierInput,
  CreatePromotionInput,
  CreateRewardInput,
  CreateTenantMemberInput,
  EarnLoyaltyInput,
  LoyaltyEarnResponse,
  LoyaltyProgram,
  LoyaltyRedeemResponse,
  LoyaltyReward,
  LoyaltyTier,
  LoyaltyTransaction,
  MerchantCustomerAccount,
  MerchantCustomerLoyalty,
  MerchantProfileResponse,
  Promotion,
  PromotionRedeemResponse,
  PromotionRedemption,
  RedeemLoyaltyInput,
  RedeemPromotionInput,
  RegisterTenantInput,
  RegisterTenantResponse,
  ScanQrInput,
  ScanQrResult,
  Subscription,
  TenantBranch,
  TenantCategorySummary,
  TenantMember,
  UpdateBranchInput,
  UpdateLoyaltyProgramInput,
  UpdateLoyaltyTierInput,
  UpdateMerchantProfileInput,
  UpdatePromotionInput,
  UpdateRewardInput,
  UpdateTenantMemberInput,
} from './types';

function tenantPath(tenantId: string, suffix = ''): string {
  return `/tenants/${encodeURIComponent(tenantId)}${suffix}`;
}

export function createMerchantApi(client: HttpClient = defaultHttpClient) {
  return {
    listCategories(): Promise<TenantCategorySummary[]> {
      return client.request<TenantCategorySummary[]>('/tenant-categories');
    },

    registerTenant(payload: RegisterTenantInput): Promise<RegisterTenantResponse> {
      return client.request<RegisterTenantResponse>('/tenants', {
        method: 'POST',
        body: payload,
      });
    },

    getProfile(tenantId: string): Promise<MerchantProfileResponse> {
      return client.request<MerchantProfileResponse>(tenantPath(tenantId, '/profile'));
    },

    updateProfile(
      tenantId: string,
      payload: UpdateMerchantProfileInput,
    ): Promise<MerchantProfileResponse> {
      return client.request<MerchantProfileResponse>(tenantPath(tenantId, '/profile'), {
        method: 'PUT',
        body: payload,
      });
    },

    listBranches(tenantId: string): Promise<TenantBranch[]> {
      return client.request<TenantBranch[]>(tenantPath(tenantId, '/branches'));
    },

    createBranch(tenantId: string, payload: CreateBranchInput): Promise<TenantBranch> {
      return client.request<TenantBranch>(tenantPath(tenantId, '/branches'), {
        method: 'POST',
        body: payload,
      });
    },

    updateBranch(
      tenantId: string,
      branchId: string,
      payload: UpdateBranchInput,
    ): Promise<TenantBranch> {
      return client.request<TenantBranch>(
        tenantPath(tenantId, `/branches/${encodeURIComponent(branchId)}`),
        { method: 'PATCH', body: payload },
      );
    },

    deactivateBranch(tenantId: string, branchId: string): Promise<TenantBranch> {
      return client.request<TenantBranch>(
        tenantPath(tenantId, `/branches/${encodeURIComponent(branchId)}`),
        { method: 'DELETE' },
      );
    },

    listMembers(tenantId: string): Promise<TenantMember[]> {
      return client.request<TenantMember[]>(tenantPath(tenantId, '/members'));
    },

    createMember(
      tenantId: string,
      payload: CreateTenantMemberInput,
    ): Promise<TenantMember> {
      return client.request<TenantMember>(tenantPath(tenantId, '/members'), {
        method: 'POST',
        body: payload,
      });
    },

    updateMember(
      tenantId: string,
      memberId: string,
      payload: UpdateTenantMemberInput,
    ): Promise<TenantMember> {
      return client.request<TenantMember>(
        tenantPath(tenantId, `/members/${encodeURIComponent(memberId)}`),
        { method: 'PATCH', body: payload },
      );
    },

    deactivateMember(tenantId: string, memberId: string): Promise<TenantMember> {
      return client.request<TenantMember>(
        tenantPath(tenantId, `/members/${encodeURIComponent(memberId)}`),
        { method: 'DELETE' },
      );
    },

    listLoyaltyPrograms(tenantId: string): Promise<LoyaltyProgram[]> {
      return client.request<LoyaltyProgram[]>(tenantPath(tenantId, '/loyalty/programs'));
    },

    createLoyaltyProgram(
      tenantId: string,
      payload: CreateLoyaltyProgramInput,
    ): Promise<LoyaltyProgram> {
      return client.request<LoyaltyProgram>(tenantPath(tenantId, '/loyalty/programs'), {
        method: 'POST',
        body: payload,
      });
    },

    updateLoyaltyProgram(
      tenantId: string,
      programId: string,
      payload: UpdateLoyaltyProgramInput,
    ): Promise<LoyaltyProgram> {
      return client.request<LoyaltyProgram>(
        tenantPath(tenantId, `/loyalty/programs/${encodeURIComponent(programId)}`),
        { method: 'PATCH', body: payload },
      );
    },

    listRewards(tenantId: string, programId: string): Promise<LoyaltyReward[]> {
      return client.request<LoyaltyReward[]>(
        tenantPath(tenantId, `/loyalty/programs/${encodeURIComponent(programId)}/rewards`),
      );
    },

    createReward(
      tenantId: string,
      programId: string,
      payload: CreateRewardInput,
    ): Promise<LoyaltyReward> {
      return client.request<LoyaltyReward>(
        tenantPath(tenantId, `/loyalty/programs/${encodeURIComponent(programId)}/rewards`),
        { method: 'POST', body: payload },
      );
    },

    updateReward(
      tenantId: string,
      programId: string,
      rewardId: string,
      payload: UpdateRewardInput,
    ): Promise<LoyaltyReward> {
      return client.request<LoyaltyReward>(
        tenantPath(
          tenantId,
          `/loyalty/programs/${encodeURIComponent(programId)}/rewards/${encodeURIComponent(rewardId)}`,
        ),
        { method: 'PATCH', body: payload },
      );
    },

    earnLoyalty(tenantId: string, payload: EarnLoyaltyInput): Promise<LoyaltyEarnResponse> {
      return client.request<LoyaltyEarnResponse>(tenantPath(tenantId, '/loyalty/earn'), {
        method: 'POST',
        body: payload,
      });
    },

    redeemLoyalty(
      tenantId: string,
      payload: RedeemLoyaltyInput,
    ): Promise<LoyaltyRedeemResponse> {
      return client.request<LoyaltyRedeemResponse>(
        tenantPath(tenantId, '/loyalty/redeem'),
        { method: 'POST', body: payload },
      );
    },

    getCustomerLoyalty(
      tenantId: string,
      userId: string,
    ): Promise<MerchantCustomerLoyalty> {
      return client.request<MerchantCustomerLoyalty>(
        tenantPath(tenantId, `/loyalty/customers/${encodeURIComponent(userId)}`),
      );
    },

    listLoyaltyCustomers(
      tenantId: string,
      programId?: string,
    ): Promise<MerchantCustomerAccount[]> {
      const query = programId ? `?programId=${encodeURIComponent(programId)}` : '';
      return client.request<MerchantCustomerAccount[]>(
        tenantPath(tenantId, `/loyalty/customers${query}`),
      );
    },

    listLoyaltyTransactions(
      tenantId: string,
      filters: { programId?: string; userId?: string } = {},
    ): Promise<LoyaltyTransaction[]> {
      const params = new URLSearchParams();
      if (filters.programId) params.set('programId', filters.programId);
      if (filters.userId) params.set('userId', filters.userId);
      const serialized = params.toString();
      return client.request<LoyaltyTransaction[]>(
        tenantPath(tenantId, `/loyalty/transactions${serialized ? `?${serialized}` : ''}`),
      );
    },

    listTiers(tenantId: string, programId: string): Promise<LoyaltyTier[]> {
      return client.request<LoyaltyTier[]>(
        tenantPath(tenantId, `/loyalty/programs/${encodeURIComponent(programId)}/tiers`),
      );
    },

    createTier(
      tenantId: string,
      programId: string,
      payload: CreateLoyaltyTierInput,
    ): Promise<LoyaltyTier> {
      return client.request<LoyaltyTier>(
        tenantPath(tenantId, `/loyalty/programs/${encodeURIComponent(programId)}/tiers`),
        { method: 'POST', body: payload },
      );
    },

    updateTier(
      tenantId: string,
      programId: string,
      tierId: string,
      payload: UpdateLoyaltyTierInput,
    ): Promise<LoyaltyTier> {
      return client.request<LoyaltyTier>(
        tenantPath(
          tenantId,
          `/loyalty/programs/${encodeURIComponent(programId)}/tiers/${encodeURIComponent(tierId)}`,
        ),
        { method: 'PATCH', body: payload },
      );
    },

    listPromotions(tenantId: string): Promise<Promotion[]> {
      return client.request<Promotion[]>(tenantPath(tenantId, '/promotions'));
    },

    createPromotion(
      tenantId: string,
      payload: CreatePromotionInput,
    ): Promise<Promotion> {
      return client.request<Promotion>(tenantPath(tenantId, '/promotions'), {
        method: 'POST',
        body: payload,
      });
    },

    updatePromotion(
      tenantId: string,
      promotionId: string,
      payload: UpdatePromotionInput,
    ): Promise<Promotion> {
      return client.request<Promotion>(
        tenantPath(tenantId, `/promotions/${encodeURIComponent(promotionId)}`),
        { method: 'PATCH', body: payload },
      );
    },

    redeemPromotion(
      tenantId: string,
      payload: RedeemPromotionInput,
    ): Promise<PromotionRedeemResponse> {
      return client.request<PromotionRedeemResponse>(
        tenantPath(tenantId, '/promotions/redeem'),
        { method: 'POST', body: payload },
      );
    },

    listPromotionRedemptions(
      tenantId: string,
      promotionId?: string,
    ): Promise<PromotionRedemption[]> {
      const query = promotionId
        ? `?promotionId=${encodeURIComponent(promotionId)}`
        : '';
      return client.request<PromotionRedemption[]>(
        tenantPath(tenantId, `/promotions/redemptions${query}`),
      );
    },

    getSubscription(tenantId: string): Promise<Subscription | null> {
      return client.request<Subscription | null>(tenantPath(tenantId, '/subscription'));
    },

    listAdCampaigns(tenantId: string): Promise<AdCampaign[]> {
      return client.request<AdCampaign[]>(tenantPath(tenantId, '/ad-campaigns'));
    },

    scanQr(tenantId: string, payload: ScanQrInput): Promise<ScanQrResult> {
      return client.request<ScanQrResult>(tenantPath(tenantId, '/qr/scan'), {
        method: 'POST',
        body: payload,
      });
    },
  };
}

export type MerchantApi = ReturnType<typeof createMerchantApi>;
