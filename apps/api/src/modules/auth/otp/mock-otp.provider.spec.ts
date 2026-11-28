import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { OtpPurpose } from '@prisma/client';
import type { AppConfigService } from '../../../core/config/app-config.service';
import { createOtpProvider } from '../auth.module';
import { DisabledOtpProvider } from './disabled-otp.provider';
import { MockOtpProvider } from './mock-otp.provider';

describe('OTP Providers & Production Mock Block', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it('allows MockOtpProvider in development and test and logs phone + code', async () => {
    process.env.NODE_ENV = 'test';
    const provider = new MockOtpProvider('test');
    const logSpy = jest
      .spyOn(
        (provider as unknown as { logger: { log: (msg: string) => void } })
          .logger,
        'log',
      )
      .mockImplementation(() => undefined);

    await provider.sendOtp({
      phone: '+5491112345678',
      code: '482910',
      purpose: OtpPurpose.AUTH,
      expiresInSeconds: 300,
    });

    expect(logSpy).toHaveBeenCalledTimes(1);
    const logged = logSpy.mock.calls[0]?.[0] ?? '';
    expect(logged).toContain('+5491112345678');
    expect(logged).toContain('code=482910');
    expect(logged).toContain('purpose=AUTH');
  });

  it('rejects MockOtpProvider construction outside development/test', () => {
    expect(() => new MockOtpProvider('production')).toThrow(/forbidden/i);
    expect(() => new MockOtpProvider('staging')).toThrow(/forbidden/i);
  });

  it('blocks MockOtpProvider.sendOtp() if runtime NODE_ENV changes to production', async () => {
    process.env.NODE_ENV = 'test';
    const provider = new MockOtpProvider('test');
    process.env.NODE_ENV = 'production';

    await expect(
      provider.sendOtp({
        phone: '+5491112345678',
        code: '123456',
        purpose: OtpPurpose.AUTH,
        expiresInSeconds: 300,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks mock provider in AuthModule factory when nodeEnv is production', () => {
    const fakeProdMockConfig = {
      nodeEnv: 'production',
      otpProvider: 'mock',
    } as AppConfigService;

    expect(() => createOtpProvider(fakeProdMockConfig)).toThrow(/forbidden/i);
  });

  it.each(['disabled', 'noop', 'webhook', 'twilio', 'console'] as const)(
    'creates DisabledOtpProvider in production for non-mock provider=%s and throws 503 on sendOtp',
    async (providerName) => {
      const config = {
        nodeEnv: 'production',
        otpProvider: providerName,
      } as AppConfigService;

      const provider = createOtpProvider(config);
      expect(provider).toBeInstanceOf(DisabledOtpProvider);
      await expect(
        provider.sendOtp({
          phone: '+5491112345678',
          code: '123456',
          purpose: OtpPurpose.AUTH,
          expiresInSeconds: 300,
        }),
      ).rejects.toThrow(ServiceUnavailableException);
    },
  );
});
