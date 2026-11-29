import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHttpClient } from './httpClient';
import { createMerchantApi } from './merchantApi';
import { createPlatformApi } from './platformApi';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeClient() {
  return createHttpClient({
    baseUrl: '/api/v1',
    getAccessToken: () => 'test-access-token',
  });
}

describe('merchantApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('construye rutas del tenant con encoding y adjunta el access token', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ tenant: {}, profile: null, category: null }));

    const api = createMerchantApi(makeClient());
    await api.getProfile('ten 1');

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/v1/tenants/ten%201/profile',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-access-token',
        }),
      }),
    );
  });

  it('envía POST al crear una sucursal y DELETE al desactivar un miembro', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ id: 'br-1' }, 201))
      .mockResolvedValueOnce(jsonResponse({ id: 'm-1', status: 'SUSPENDED' }));

    const api = createMerchantApi(makeClient());
    await api.createBranch('ten-1', {
      name: 'Centro',
      addressLine: 'San Martín 123',
      isPrimary: true,
      businessHours: [
        { dayOfWeek: 1, opensAtMinutes: 540, closesAtMinutes: 1080, isClosed: false },
      ],
    });
    await api.deactivateMember('ten-1', 'm-1');

    const [createUrl, createOptions] = fetchSpy.mock.calls[0] ?? [];
    expect(createUrl).toBe('/api/v1/tenants/ten-1/branches');
    expect(createOptions).toMatchObject({ method: 'POST' });
    expect(JSON.parse(String(createOptions?.body))).toMatchObject({
      name: 'Centro',
      isPrimary: true,
    });

    const [deleteUrl, deleteOptions] = fetchSpy.mock.calls[1] ?? [];
    expect(deleteUrl).toBe('/api/v1/tenants/ten-1/members/m-1');
    expect(deleteOptions).toMatchObject({ method: 'DELETE' });
  });
});

describe('platformApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('serializa filtros de listado y actualiza el estado del comercio', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse({ items: [], total: 0, page: 1, pageSize: 20 }),
      )
      .mockResolvedValueOnce(jsonResponse({ id: 'ten-1', status: 'ACTIVE' }));

    const api = createPlatformApi(makeClient());
    await api.listTenants({ status: 'PENDING', search: 'cafe sur', page: 2 });
    await api.updateTenantStatus('ten-1', { status: 'ACTIVE' });

    const [listUrl] = fetchSpy.mock.calls[0] ?? [];
    expect(String(listUrl)).toBe(
      '/api/v1/admin/tenants?status=PENDING&search=cafe+sur&page=2',
    );

    const [statusUrl, statusOptions] = fetchSpy.mock.calls[1] ?? [];
    expect(statusUrl).toBe('/api/v1/admin/tenants/ten-1/status');
    expect(statusOptions).toMatchObject({ method: 'PATCH' });
    expect(JSON.parse(String(statusOptions?.body))).toEqual({ status: 'ACTIVE' });
  });
});
