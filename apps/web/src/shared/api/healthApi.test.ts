import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHealthApi } from './healthApi';
import { createHttpClient } from './httpClient';

describe('healthApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('getHealthLive consulta GET /api/v1/health/live', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ status: 'ok', timestamp: '2026-11-26T15:00:00Z' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const api = createHealthApi(createHttpClient({ baseUrl: '/api/v1' }));
    const result = await api.getHealthLive();

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/v1/health/live',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(result.status).toBe('ok');
  });

  it('getHealthReady soporta 200 (database up) y 503 (database down)', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'ok',
            database: 'up',
            timestamp: '2026-11-26T15:00:00Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'error',
            database: 'down',
            timestamp: '2026-11-26T15:00:05Z',
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const api = createHealthApi(createHttpClient({ baseUrl: '/api/v1' }));

    const up = await api.getHealthReady();
    expect(up.httpStatus).toBe(200);
    expect(up.body).toMatchObject({ status: 'ok', database: 'up' });

    const down = await api.getHealthReady();
    expect(down.httpStatus).toBe(503);
    expect(down.body).toMatchObject({ status: 'error', database: 'down' });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});
