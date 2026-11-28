import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, buildApiUrl, createHttpClient } from './httpClient';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('httpClient', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('construye URLs correctamente con y sin override de baseUrl', () => {
    expect(buildApiUrl('/health/live')).toBe('/api/v1/health/live');
    expect(buildApiUrl('/health/live', 'https://api.sellos.local/api/v1/')).toBe(
      'https://api.sellos.local/api/v1/health/live',
    );
    expect(buildApiUrl('/api/v1/auth/me', 'https://api.sellos.local/api/v1')).toBe(
      'https://api.sellos.local/api/v1/auth/me',
    );
  });

  it('adjunta Authorization Bearer y parsea JSON 200', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    const client = createHttpClient({
      baseUrl: '/api/v1',
      getAccessToken: () => 'jwt-abc',
    });

    const result = await client.request<{ ok: boolean }>('/auth/me');

    expect(result).toEqual({ ok: true });
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/v1/auth/me',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-abc',
        }),
      }),
    );
  });

  it('lanza ApiError tipado ante respuestas 400 (array), 429 y errores de red', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse(
          { message: ['Teléfono inválido', 'Falta consentimiento TERMS'] },
          400,
        ),
      )
      .mockResolvedValueOnce(jsonResponse({ message: 'Demasiados intentos' }, 429))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));

    const client = createHttpClient({ baseUrl: '/api/v1' });

    await expect(
      client.request('/auth/otp/verify', { method: 'POST', body: {} }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      message: 'Teléfono inválido. Falta consentimiento TERMS',
      isNetworkError: false,
    });

    await expect(
      client.request('/auth/otp/request', { method: 'POST', body: {} }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 429,
      message: 'Demasiados intentos',
      isNetworkError: false,
    });

    await expect(client.request('/health/live')).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      message: 'No pudimos conectarnos con la API. Verificá que el servidor esté activo.',
      isNetworkError: true,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('reintenta una sola vez tras 401 cuando onRefreshToken entrega un nuevo token', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ message: 'Token expirado' }, 401))
      .mockResolvedValueOnce(jsonResponse({ user: { id: 'u1' } }, 200));

    const onRefreshToken = vi.fn().mockResolvedValue('nuevo-access-token');

    const client = createHttpClient({
      baseUrl: '/api/v1',
      getAccessToken: () => 'viejo-token',
      onRefreshToken,
    });

    const data = await client.request<{ user: { id: string } }>('/auth/me');

    expect(data).toEqual({ user: { id: 'u1' } });
    expect(onRefreshToken).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy.mock.calls[1]?.[1]).toMatchObject({
      headers: expect.objectContaining({
        Authorization: 'Bearer nuevo-access-token',
      }),
    });
  });

  it('propaga ApiError 401 cuando el refresh falla o devuelve null', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({ message: 'Sesión revocada' }, 401),
    );

    const onRefreshToken = vi.fn().mockResolvedValue(null);
    const client = createHttpClient({
      baseUrl: '/api/v1',
      getAccessToken: () => 'viejo-token',
      onRefreshToken,
    });

    await expect(client.request('/auth/me')).rejects.toBeInstanceOf(ApiError);
    expect(onRefreshToken).toHaveBeenCalledTimes(1);
  });
});
