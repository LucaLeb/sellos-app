import { defaultHttpClient, type HttpClient } from './httpClient';
import type {
  CreateBranchInput,
  CreateTenantMemberInput,
  MerchantProfileResponse,
  RegisterTenantInput,
  RegisterTenantResponse,
  ScanQrInput,
  ScanQrResult,
  TenantBranch,
  TenantCategorySummary,
  TenantMember,
  UpdateBranchInput,
  UpdateMerchantProfileInput,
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

    scanQr(tenantId: string, payload: ScanQrInput): Promise<ScanQrResult> {
      return client.request<ScanQrResult>(tenantPath(tenantId, '/qr/scan'), {
        method: 'POST',
        body: payload,
      });
    },
  };
}

export type MerchantApi = ReturnType<typeof createMerchantApi>;
