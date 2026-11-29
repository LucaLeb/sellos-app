import { defaultHttpClient, type HttpClient } from './httpClient';
import type {
  CreatePlatformTenantInput,
  ListPlatformTenantsQuery,
  PlatformTenantListItem,
  PlatformTenantListResponse,
  UpdatePlatformTenantStatusInput,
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
  };
}

export type PlatformApi = ReturnType<typeof createPlatformApi>;
