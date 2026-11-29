import { defaultHttpClient, type HttpClient } from './httpClient';
import type {
  AdCampaign,
  CreateAdCampaignInput,
  CreatePlanInput,
  CreatePlatformTenantInput,
  ListPlatformTenantsQuery,
  Plan,
  PlatformTenantListItem,
  PlatformTenantListResponse,
  Subscription,
  TenantSubscriptionListResponse,
  UpdateAdCampaignInput,
  UpdatePlanInput,
  UpdatePlatformTenantStatusInput,
  UpsertSubscriptionInput,
} from './types';

function buildQuery(query: ListPlatformTenantsQuery): string {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (query.search) params.set('search', query.search);
  if (query.page) params.set('page', String(query.page));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

export function createPlatformApi(client: HttpClient = defaultHttpClient) {
  return {
    listTenants(
      query: ListPlatformTenantsQuery = {},
    ): Promise<PlatformTenantListResponse> {
      return client.request<PlatformTenantListResponse>(
        `/admin/tenants${buildQuery(query)}`,
      );
    },

    createTenant(payload: CreatePlatformTenantInput): Promise<PlatformTenantListItem> {
      return client.request<PlatformTenantListItem>('/admin/tenants', {
        method: 'POST',
        body: payload,
      });
    },

    updateTenantStatus(
      tenantId: string,
      payload: UpdatePlatformTenantStatusInput,
    ): Promise<PlatformTenantListItem> {
      return client.request<PlatformTenantListItem>(
        `/admin/tenants/${encodeURIComponent(tenantId)}/status`,
        { method: 'PATCH', body: payload },
      );
    },

    listPlans(): Promise<Plan[]> {
      return client.request<Plan[]>('/admin/plans');
    },

    createPlan(payload: CreatePlanInput): Promise<Plan> {
      return client.request<Plan>('/admin/plans', {
        method: 'POST',
        body: payload,
      });
    },

    updatePlan(planId: string, payload: UpdatePlanInput): Promise<Plan> {
      return client.request<Plan>(`/admin/plans/${encodeURIComponent(planId)}`, {
        method: 'PATCH',
        body: payload,
      });
    },

    listSubscriptions(
      params: { search?: string; page?: number; pageSize?: number } = {},
    ): Promise<TenantSubscriptionListResponse> {
      const searchParams = new URLSearchParams();
      if (params.search) searchParams.set('search', params.search);
      if (params.page) searchParams.set('page', String(params.page));
      if (params.pageSize) searchParams.set('pageSize', String(params.pageSize));
      const query = searchParams.toString();
      return client.request<TenantSubscriptionListResponse>(
        `/admin/subscriptions${query ? `?${query}` : ''}`,
      );
    },

    upsertSubscription(
      tenantId: string,
      payload: UpsertSubscriptionInput,
    ): Promise<Subscription> {
      return client.request<Subscription>(
        `/admin/tenants/${encodeURIComponent(tenantId)}/subscription`,
        { method: 'PUT', body: payload },
      );
    },

    listAdCampaigns(): Promise<AdCampaign[]> {
      return client.request<AdCampaign[]>('/admin/ad-campaigns');
    },

    createAdCampaign(payload: CreateAdCampaignInput): Promise<AdCampaign> {
      return client.request<AdCampaign>('/admin/ad-campaigns', {
        method: 'POST',
        body: payload,
      });
    },

    updateAdCampaign(
      campaignId: string,
      payload: UpdateAdCampaignInput,
    ): Promise<AdCampaign> {
      return client.request<AdCampaign>(
        `/admin/ad-campaigns/${encodeURIComponent(campaignId)}`,
        { method: 'PATCH', body: payload },
      );
    },
  };
}

export type PlatformApi = ReturnType<typeof createPlatformApi>;
