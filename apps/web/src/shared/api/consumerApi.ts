import { defaultHttpClient, type HttpClient } from './httpClient';
import type {
  ConsumerLoyaltyAccount,
  ConsumerProfileResponse,
  ConsumerPromotion,
  IssueQrResult,
  LoyaltyTransaction,
  Referral,
  ReferralOverview,
  UpdateConsumerProfileInput,
} from './types';

export function createConsumerApi(client: HttpClient = defaultHttpClient) {
  return {
    getProfile(): Promise<ConsumerProfileResponse> {
      return client.request<ConsumerProfileResponse>('/consumer/profile');
    },

    updateProfile(
      payload: UpdateConsumerProfileInput,
    ): Promise<ConsumerProfileResponse> {
      return client.request<ConsumerProfileResponse>('/consumer/profile', {
        method: 'PUT',
        body: payload,
      });
    },

    issueQr(): Promise<IssueQrResult> {
      return client.request<IssueQrResult>('/consumer/qr', {
        method: 'POST',
      });
    },

    listLoyaltyAccounts(): Promise<ConsumerLoyaltyAccount[]> {
      return client.request<ConsumerLoyaltyAccount[]>('/consumer/loyalty/accounts');
    },

    listLoyaltyTransactions(programId?: string): Promise<LoyaltyTransaction[]> {
      const query = programId ? `?programId=${encodeURIComponent(programId)}` : '';
      return client.request<LoyaltyTransaction[]>(
        `/consumer/loyalty/transactions${query}`,
      );
    },

    listPromotions(): Promise<ConsumerPromotion[]> {
      return client.request<ConsumerPromotion[]>('/consumer/promotions');
    },

    getReferral(): Promise<ReferralOverview> {
      return client.request<ReferralOverview>('/consumer/referral');
    },

    applyReferral(code: string): Promise<Referral> {
      return client.request<Referral>('/consumer/referral/apply', {
        method: 'POST',
        body: { code },
      });
    },
  };
}

export type ConsumerApi = ReturnType<typeof createConsumerApi>;
