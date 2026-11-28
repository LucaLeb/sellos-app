import { Logger } from '@nestjs/common';
import type { PrismaService } from '../../core/prisma/prisma.service';
import { DatabaseHealthService } from './database-health.service';

describe('DatabaseHealthService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('returns true when Prisma SELECT 1 succeeds', async () => {
    const mockQueryRaw = jest.fn().mockResolvedValue([{ 1: 1 }]);
    const service = new DatabaseHealthService({
      $queryRaw: mockQueryRaw,
    } as unknown as PrismaService);

    await expect(service.ping()).resolves.toBe(true);
    expect(mockQueryRaw).toHaveBeenCalledTimes(1);
  });

  it('returns false when query fails without throwing or leaking credentials', async () => {
    const secret = 'SecretDbPass123';
    const mockQueryRaw = jest.fn().mockRejectedValue(
      Object.assign(
        new Error(
          `connect ECONNREFUSED mysql://dbuser:${secret}@127.0.0.1:39999/sellos_app`,
        ),
        { code: 'P1001' },
      ),
    );
    const warnSpy = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const service = new DatabaseHealthService({
      $queryRaw: mockQueryRaw,
    } as unknown as PrismaService);

    await expect(service.ping()).resolves.toBe(false);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    const logged = String(warnSpy.mock.calls[0]?.[0] ?? '');
    expect(logged).toContain('P1001');
    expect(logged).not.toContain(secret);
    expect(logged).not.toContain('dbuser');
    expect(logged).not.toContain('39999');
  });

  it('returns false when query exceeds 2000ms timeout', async () => {
    jest.useFakeTimers();
    const mockQueryRaw = jest.fn(
      () => new Promise<unknown>(() => undefined),
    );
    const warnSpy = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const service = new DatabaseHealthService({
      $queryRaw: mockQueryRaw,
    } as unknown as PrismaService);

    const pingPromise = service.ping();
    await jest.advanceTimersByTimeAsync(2000);

    await expect(pingPromise).resolves.toBe(false);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('DB_TIMEOUT'),
    );
  });
});
