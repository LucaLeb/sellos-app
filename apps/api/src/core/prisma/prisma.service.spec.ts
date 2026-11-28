import { Logger } from '@nestjs/common';
import type { AppConfigService } from '../config/app-config.service';
import { PrismaService } from './prisma.service';

describe('PrismaService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('connects on module init when database is reachable', async () => {
    const service = new PrismaService({
      databaseUrl: 'mysql://user:pass@127.0.0.1:3306/sellos_app',
    } as AppConfigService);
    const connectSpy = jest
      .spyOn(service, '$connect')
      .mockResolvedValue(undefined);

    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(connectSpy).toHaveBeenCalledTimes(1);
  });

  it('catches initial connection failures on module init without crashing or leaking credentials', async () => {
    const secret = 'SuperSecretPass987';
    const service = new PrismaService({
      databaseUrl: `mysql://myuser:${secret}@127.0.0.1:39999/sellos_app`,
    } as AppConfigService);
    jest
      .spyOn(service, '$connect')
      .mockRejectedValue(
        Object.assign(
          new Error(`Can't reach mysql://myuser:${secret}@127.0.0.1:39999`),
          { code: 'P1001' },
        ),
      );
    const warnSpy = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);

    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(warnSpy).toHaveBeenCalledTimes(1);
    const logged = String(warnSpy.mock.calls[0]?.[0] ?? '');
    expect(logged).toContain('P1001');
    expect(logged).not.toContain(secret);
    expect(logged).not.toContain('myuser');
    expect(logged).not.toContain('39999');
  });

  it('disconnects cleanly on module destroy and handles disconnect errors', async () => {
    const service = new PrismaService({
      databaseUrl: 'mysql://user:pass@127.0.0.1:3306/sellos_app',
    } as AppConfigService);
    const disconnectSpy = jest
      .spyOn(service, '$disconnect')
      .mockResolvedValue(undefined);

    await expect(service.onModuleDestroy()).resolves.toBeUndefined();
    expect(disconnectSpy).toHaveBeenCalledTimes(1);

    disconnectSpy.mockRejectedValueOnce(new Error('disconnect failed'));
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    await expect(service.onModuleDestroy()).resolves.toBeUndefined();
  });
});
