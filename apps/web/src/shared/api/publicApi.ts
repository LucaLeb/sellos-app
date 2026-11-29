import { defaultHttpClient, type HttpClient } from './httpClient';
import type {
  PublicCategory,
  PublicMerchantDetail,
  PublicMerchantListResponse,
  PublicPromotionListResponse,
} from './types';

function buildQuery(params: Record<string, string | number | undefined>): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      searchParams.set(key, String(value));
    }
  }
  const serialized = searchParams.toString();
  return serialized ? `?${serialized}` : '';
}

export function createPublicApi(client: HttpClient = defaultHttpClient) {
  return {
    getCategories(): Promise<PublicCategory[]> {
      return client.request<PublicCategory[]>('/public/categories');
    },

    listMerchants(
      params: {
        search?: string;
        category?: string;
        page?: number;
        pageSize?: number;
      } = {},
    ): Promise<PublicMerchantListResponse> {
      return client.request<PublicMerchantListResponse>(
        `/public/merchants${buildQuery(params)}`,
      );
    },

    getMerchant(slug: string): Promise<PublicMerchantDetail> {
      return client.request<PublicMerchantDetail>(
        `/public/merchants/${encodeURIComponent(slug)}`,
      );
    },

    listPromotions(
      params: {
        search?: string;
        category?: string;
        page?: number;
        pageSize?: number;
      } = {},
    ): Promise<PublicPromotionListResponse> {
      return client.request<PublicPromotionListResponse>(
        `/public/promotions${buildQuery(params)}`,
      );
    },

    trackAdClick(campaignId: string): Promise<{ tracked: boolean }> {
      return client.request<{ tracked: boolean }>(
        `/public/ads/${encodeURIComponent(campaignId)}/click`,
        { method: 'POST', skipAuthRefresh: true },
      );
    },
  };
}

export type PublicApi = ReturnType<typeof createPublicApi>;
export const publicApi = createPublicApi();
