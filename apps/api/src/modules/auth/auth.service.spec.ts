import { createHash, createHmac } from 'node:crypto';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OtpPurpose, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import type { AppConfigService } from '../../core/config/app-config.service';
import type { PrismaService } from '../../core/prisma/prisma.service';
import { AuditService } from './audit.service';
import { AuthService } from './auth.service';
import type { OtpProvider } from './otp/otp-provider.interface';

function createBaseConfig(): AppConfigService {
  return {
    jwtAccessSecret: 'unit_test_jwt_access_secret_at_least_32_characters_01',
    jwtRefreshSecret: 'unit_test_jwt_refresh_secret_at_least_32_characters_02',
    jwtAccessTtl: '15m',
    jwtAccessTtlSeconds: 900,
    jwtRefreshTtl: '30d',
    jwtRefreshTtlMs: 30 * 86_400_000,
    otpTtlSeconds: 300,
    otpMaxAttempts: 3,
  } as AppConfigService;
}

describe('AuthService', () => {
  const config = createBaseConfig();
  const jwtService = new JwtService();

  it('rejects invalid phone numbers on requestOtp with 400', async () => {
    const prisma = {} as PrismaService;
    const audit = { record: jest.fn() } as unknown as AuditService;
    const otpProvider: OtpProvider = { name: 'mock', sendOtp: jest.fn() };
    const service = new AuthService(prisma, config, jwtService, audit, otpProvider);

    await expect(
      service.requestOtp({ phone: '1123456789' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('stores HMAC-hashed OTP, supersedes prior challenges, and cleans up if OtpProvider fails', async () => {
    const otpChallengeDelete = jest.fn().mockResolvedValue({});
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(null) },
      otpChallenge: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        create: jest.fn().mockResolvedValue({ id: 'chg-1' }),
        delete: otpChallengeDelete,
      },
    } as unknown as PrismaService;
    const audit = {
      record: jest.fn().mockResolvedValue(undefined),
    } as unknown as AuditService;
    const failingProvider: OtpProvider = {
      name: 'disabled',
      sendOtp: jest
        .fn()
        .mockRejectedValue(new ServiceUnavailableException('disabled')),
    };

    const service = new AuthService(
      prisma,
      config,
      jwtService,
      audit,
      failingProvider,
    );

    await expect(
      service.requestOtp({ phone: '+54 9 11 1234-5678' }),
    ).rejects.toThrow(ServiceUnavailableException);
    expect(otpChallengeDelete).toHaveBeenCalledWith({
      where: { id: 'chg-1' },
    });
  });

  it('enforces OTP_MAX_ATTEMPTS before verifying code and increments attempts on mismatch', async () => {
    const phone = '+5491112345678';
    const validHash = createHmac('sha256', config.jwtRefreshSecret)
      .update(`${phone}:${OtpPurpose.AUTH}:123456`)
      .digest('hex');

    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const findFirst = jest
      .fn()
      .mockResolvedValueOnce({
        id: 'chg-1',
        phone,
        purpose: OtpPurpose.AUTH,
        codeHash: validHash,
        attempts: 2,
        maxAttempts: 3,
        expiresAt: new Date(Date.now() + 60_000),
        consumedAt: null,
        userId: null,
      })
      .mockResolvedValueOnce({
        id: 'chg-1',
        phone,
        purpose: OtpPurpose.AUTH,
        codeHash: validHash,
        attempts: 3,
        maxAttempts: 3,
        expiresAt: new Date(Date.now() + 60_000),
        consumedAt: null,
        userId: null,
      });

    const prisma = {
      otpChallenge: { findFirst, updateMany },
    } as unknown as PrismaService;
    const audit = {
      record: jest.fn().mockResolvedValue(undefined),
    } as unknown as AuditService;
    const otpProvider: OtpProvider = { name: 'mock', sendOtp: jest.fn() };
    const service = new AuthService(prisma, config, jwtService, audit, otpProvider);

    await expect(
      service.verifyOtp({ phone, code: '000000' }),
    ).rejects.toThrow(UnauthorizedException);
    expect(updateMany).toHaveBeenCalledTimes(1);

    let maxAttemptsErr: unknown;
    try {
      await service.verifyOtp({ phone, code: '123456' });
    } catch (error) {
      maxAttemptsErr = error;
    }
    expect(maxAttemptsErr).toBeInstanceOf(HttpException);
    expect((maxAttemptsErr as HttpException).getStatus()).toBe(
      HttpStatus.TOO_MANY_REQUESTS,
    );
  });

  it('consumes challenge, persists optional/false marketing consent, and issues tokens on valid OTP', async () => {
    const phone = '+5491112345678';
    const code = '654321';
    const codeHash = createHmac('sha256', config.jwtRefreshSecret)
      .update(`${phone}:${OtpPurpose.AUTH}:${code}`)
      .digest('hex');

    const consentCreate = jest.fn().mockResolvedValue({});
    const sessionCreate = jest.fn().mockResolvedValue({ id: 'sess-1' });
    const txClient = {
      otpChallenge: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn().mockResolvedValue({}),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          id: 'user-1',
          phone,
          email: null,
          fullName: 'Ana',
          isPlatformAdmin: false,
          status: UserStatus.ACTIVE,
          tenantMemberships: [],
        }),
      },
      consent: { create: consentCreate },
      userSession: { create: sessionCreate },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };

    const prisma = {
      otpChallenge: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'chg-2',
          phone,
          purpose: OtpPurpose.AUTH,
          codeHash,
          attempts: 0,
          maxAttempts: 3,
          expiresAt: new Date(Date.now() + 60_000),
          consumedAt: null,
          userId: null,
        }),
      },
      $transaction: jest
        .fn()
        .mockImplementation((cb: (tx: typeof txClient) => Promise<unknown>) =>
          cb(txClient),
        ),
    } as unknown as PrismaService;

    const audit = new AuditService(prisma);
    const otpProvider: OtpProvider = { name: 'mock', sendOtp: jest.fn() };
    const service = new AuthService(prisma, config, jwtService, audit, otpProvider);

    const res = await service.verifyOtp({
      phone,
      code,
      fullName: 'Ana',
      consents: [
        { scope: 'TERMS', version: 'v1', granted: true },
        { scope: 'MARKETING', version: 'v1', granted: false },
      ],
    });

    expect(res.expiresIn).toBe('15m');
    expect(res.user.id).toBe('user-1');
    expect(res.user.memberships).toEqual([]);
    expect(consentCreate).toHaveBeenCalledTimes(2);
    expect(sessionCreate).toHaveBeenCalledTimes(1);
    const sessionData = sessionCreate.mock.calls[0]?.[0]?.data as {
      tokenHash: string;
    };
    expect(sessionData.tokenHash).toBe(
      createHash('sha256').update(res.refreshToken).digest('hex'),
    );
  });

  it('verifies Argon2id login and rejects suspended user', async () => {
    const passwordHash = await argon2.hash('ValidPass123!', {
      type: argon2.argon2id,
    });

    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'staff-1',
          phone: '+5491199990000',
          email: 'staff@example.com',
          passwordHash,
          fullName: 'Staff',
          isPlatformAdmin: false,
          status: UserStatus.SUSPENDED,
          tenantMemberships: [],
        }),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    } as unknown as PrismaService;

    const audit = new AuditService(prisma);
    const otpProvider: OtpProvider = { name: 'mock', sendOtp: jest.fn() };
    const service = new AuthService(prisma, config, jwtService, audit, otpProvider);

    await expect(
      service.login({
        identifier: 'staff@example.com',
        password: 'ValidPass123!',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('revokes entire tokenFamilyId when a rotated refresh token is replayed', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 2 });
    const prisma = {
      userSession: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'sess-old',
          userId: 'user-1',
          tokenFamilyId: 'fam-1',
          revokedAt: new Date(),
          replacedBySessionId: 'sess-new',
          expiresAt: new Date(Date.now() + 60_000),
          user: {
            id: 'user-1',
            status: UserStatus.ACTIVE,
            isPlatformAdmin: false,
          },
        }),
        updateMany,
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    } as unknown as PrismaService;

    const audit = new AuditService(prisma);
    const otpProvider: OtpProvider = { name: 'mock', sendOtp: jest.fn() };
    const service = new AuthService(prisma, config, jwtService, audit, otpProvider);

    await expect(
      service.refresh({ refreshToken: 'replayed-token' }),
    ).rejects.toThrow(UnauthorizedException);

    expect(updateMany).toHaveBeenCalledWith({
      where: { tokenFamilyId: 'fam-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('revokes all sessions on logout with allSessions=true', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 3 });
    const prisma = {
      userSession: { updateMany },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    } as unknown as PrismaService;

    const audit = new AuditService(prisma);
    const otpProvider: OtpProvider = { name: 'mock', sendOtp: jest.fn() };
    const service = new AuthService(prisma, config, jwtService, audit, otpProvider);

    const out = await service.logout(
      {
        id: 'user-1',
        phone: '+5491112345678',
        email: null,
        fullName: 'User',
        isPlatformAdmin: false,
        status: UserStatus.ACTIVE,
        sessionId: 'sess-1',
      },
      { allSessions: true },
    );

    expect(out).toEqual({ revoked: true });
    expect(updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });
});
