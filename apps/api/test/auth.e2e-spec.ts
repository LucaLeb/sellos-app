import { randomInt, randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseEnv } from 'node:util';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TenantMemberStatus, TenantStatus, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { AppConfigService } from '../src/core/config/app-config.service';
import { PrismaService } from '../src/core/prisma/prisma.service';
import { MockOtpProvider } from '../src/modules/auth/otp/mock-otp.provider';

function readRealDatabaseUrlFromDotEnv(): string {
  const rootEnvPath = path.resolve(__dirname, '..', '..', '..', '.env');
  const parsed = parseEnv(fs.readFileSync(rootEnvPath, 'utf8'));
  if (!parsed.DATABASE_URL) {
    throw new Error('DATABASE_URL missing in repository .env for E2E test');
  }
  return parsed.DATABASE_URL;
}

function buildTestEnv(
  overrides: Record<string, string> = {},
): Record<string, string> {
  return {
    SKIP_DOTENV: 'true',
    NODE_ENV: 'test',
    API_PORT: '3000',
    CORS_ORIGIN: 'http://localhost:5173',
    DATABASE_URL: readRealDatabaseUrlFromDotEnv(),
    JWT_ACCESS_SECRET:
      'test_access_secret_at_least_64_characters_long_for_auth_e2e_verify_01',
    JWT_REFRESH_SECRET:
      'test_refresh_secret_at_least_64_characters_long_for_auth_e2e_verify_02',
    JWT_ACCESS_TTL: '15m',
    JWT_REFRESH_TTL: '30d',
    OTP_PROVIDER: 'mock',
    OTP_TTL_SECONDS: '300',
    OTP_MAX_ATTEMPTS: '3',
    QR_SIGNING_SECRET:
      'test_qr_signing_secret_at_least_64_characters_long_for_auth_e2e_03',
    QR_TTL_SECONDS: '60',
    THROTTLE_TTL_MS: '60000',
    THROTTLE_LIMIT: '100',
    ...overrides,
  };
}

async function createAuthTestApp(
  envOverrides: Record<string, string> = {},
): Promise<{
  app: INestApplication;
  prisma: PrismaService;
  restoreEnv: () => void;
}> {
  const snapshot: NodeJS.ProcessEnv = { ...process.env };
  const testEnv = buildTestEnv(envOverrides);

  for (const key of Object.keys(process.env)) {
    if (
      key in testEnv ||
      key === 'DB_HOST' ||
      key === 'DB_PORT' ||
      key === 'DB_NAME' ||
      key === 'DB_USER' ||
      key === 'DB_PASSWORD'
    ) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, testEnv);

  const restoreEnv = () => {
    for (const key of Object.keys(testEnv)) {
      if (snapshot[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = snapshot[key];
      }
    }
  };

  try {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const app = moduleRef.createNestApplication();
    const config = app.get(AppConfigService);
    configureApp(app, config);
    app.enableShutdownHooks();
    await app.init();

    const prisma = app.get(PrismaService);
    return { app, prisma, restoreEnv };
  } catch (error) {
    restoreEnv();
    throw error;
  }
}

function makeUniquePhone(): string {
  const suffix = randomInt(10000000, 99999999);
  return `+54911${suffix}`;
}

function decodeJwtPayload(jwt: string): Record<string, unknown> {
  const parts = jwt.split('.');
  if (parts.length !== 3 || !parts[1]) {
    throw new Error('Malformed JWT');
  }
  return JSON.parse(
    Buffer.from(parts[1], 'base64url').toString('utf8'),
  ) as Record<string, unknown>;
}

async function cleanupTrackedFixtures(
  prisma: PrismaService,
  tracked: {
    userIds: string[];
    tenantIds: string[];
    phones: string[];
    startedAt?: Date;
  },
): Promise<void> {
  if (tracked.phones.length > 0 || tracked.userIds.length > 0) {
    const otpChallenges = await prisma.otpChallenge.findMany({
      where: {
        OR: [
          ...(tracked.phones.length > 0
            ? [{ phone: { in: tracked.phones } }]
            : []),
          ...(tracked.userIds.length > 0
            ? [{ userId: { in: tracked.userIds } }]
            : []),
        ],
      },
      select: { id: true },
    });
    const otpChallengeIds = otpChallenges.map((c) => c.id);
    if (otpChallengeIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: {
          targetType: 'otp_challenge',
          targetId: { in: otpChallengeIds },
        },
      });
    }
  }

  if (tracked.startedAt) {
    await prisma.auditLog.deleteMany({
      where: {
        actorUserId: null,
        tenantId: null,
        createdAt: { gte: tracked.startedAt },
      },
    });
  }

  if (tracked.userIds.length > 0) {
    await prisma.auditLog.deleteMany({
      where: { actorUserId: { in: tracked.userIds } },
    });
    await prisma.consent.deleteMany({
      where: { userId: { in: tracked.userIds } },
    });
    await prisma.userSession.updateMany({
      where: { userId: { in: tracked.userIds } },
      data: { replacedBySessionId: null },
    });
    await prisma.userSession.deleteMany({
      where: { userId: { in: tracked.userIds } },
    });
  }

  if (tracked.phones.length > 0 || tracked.userIds.length > 0) {
    await prisma.otpChallenge.deleteMany({
      where: {
        OR: [
          ...(tracked.phones.length > 0
            ? [{ phone: { in: tracked.phones } }]
            : []),
          ...(tracked.userIds.length > 0
            ? [{ userId: { in: tracked.userIds } }]
            : []),
        ],
      },
    });
  }

  if (tracked.tenantIds.length > 0) {
    await prisma.auditLog.deleteMany({
      where: { tenantId: { in: tracked.tenantIds } },
    });
    await prisma.tenantMember.deleteMany({
      where: { tenantId: { in: tracked.tenantIds } },
    });
    await prisma.tenant.deleteMany({
      where: { id: { in: tracked.tenantIds } },
    });
  }

  if (tracked.userIds.length > 0) {
    await prisma.user.deleteMany({
      where: { id: { in: tracked.userIds } },
    });
  }
}

describe('Auth & Multi-Tenant E2E (MySQL 8 sellos_app)', () => {
  it('blocks OTP_PROVIDER=mock in production startup while allowing OTP_PROVIDER=disabled (503 on send)', async () => {
    await expect(
      createAuthTestApp({
        NODE_ENV: 'production',
        OTP_PROVIDER: 'mock',
        CORS_ORIGIN: 'https://app.example.com',
      }),
    ).rejects.toThrow(/OTP_PROVIDER/i);

    const prodApp = await createAuthTestApp({
      NODE_ENV: 'production',
      OTP_PROVIDER: 'disabled',
      CORS_ORIGIN: 'https://app.example.com',
    });

    try {
      const server = prodApp.app.getHttpServer();
      const docsRes = await request(server).get('/api/docs-json');
      expect(docsRes.status).toBe(404);

      const otpRes = await request(server)
        .post('/api/v1/auth/otp/request')
        .send({ phone: makeUniquePhone() });
      expect(otpRes.status).toBe(503);
    } finally {
      await prodApp.app.close();
      prodApp.restoreEnv();
    }
  });

  it('executes consumer OTP flow, Ley 25.326 consents, max attempts, expiry, refresh rotation, reuse revocation, and logout', async () => {
    const setup = await createAuthTestApp({ OTP_MAX_ATTEMPTS: '3' });
    const tracked = {
      userIds: [] as string[],
      tenantIds: [] as string[],
      phones: [] as string[],
      startedAt: new Date(Date.now() - 2000),
    };

    const capturedOtps: string[] = [];
    const sendSpy = jest.spyOn(MockOtpProvider.prototype, 'sendOtp');
    sendSpy.mockImplementation(async (payload) => {
      capturedOtps.push(payload.code);
    });

    try {
      const server = setup.app.getHttpServer();
      const phone = makeUniquePhone();
      tracked.phones.push(phone);
      const rawPhone = `${phone.slice(0, 5)} ${phone.slice(5, 8)}-${phone.slice(8)}`;

      const badPhoneRes = await request(server)
        .post('/api/v1/auth/otp/request')
        .send({ phone: '1123456789' });
      expect(badPhoneRes.status).toBe(400);

      const reqRes = await request(server)
        .post('/api/v1/auth/otp/request')
        .send({ phone: rawPhone, purpose: 'AUTH' });
      expect([200, 201]).toContain(reqRes.status);
      expect(typeof reqRes.body.challengeId).toBe('string');
      expect(typeof reqRes.body.expiresAt).toBe('string');
      expect(typeof reqRes.body.expiresInSeconds).toBe('number');
      expect(JSON.stringify(reqRes.body)).not.toContain(capturedOtps[0]);

      const firstOtp = capturedOtps[0];
      expect(firstOtp).toMatch(/^\d{6}$/);

      // Exhaust maxAttempts=3 (attempts 1,2,3 -> 401; attempt 4 -> 429)
      for (let i = 0; i < 3; i += 1) {
        const wrongRes = await request(server)
          .post('/api/v1/auth/otp/verify')
          .send({ phone, code: '000000' });
        expect(wrongRes.status).toBe(401);
      }

      const lockedRes = await request(server)
        .post('/api/v1/auth/otp/verify')
        .send({ phone, code: firstOtp });
      expect(lockedRes.status).toBe(429);

      // Request fresh OTP and verify with optional MARKETING=false consent
      const reqRes2 = await request(server)
        .post('/api/v1/auth/otp/request')
        .send({ phone });
      expect([200, 201]).toContain(reqRes2.status);
      const secondOtp = capturedOtps[1];
      expect(secondOtp).toMatch(/^\d{6}$/);

      const verifyRes = await request(server)
        .post('/api/v1/auth/otp/verify')
        .send({
          phone: rawPhone,
          code: secondOtp,
          fullName: 'Consumidor Prueba',
          consents: [
            { scope: 'TERMS', version: '2026-11', granted: true },
            { scope: 'PRIVACY', version: '2026-11', granted: true },
            { scope: 'MARKETING', version: '2026-11', granted: false },
          ],
        });
      expect(verifyRes.status).toBe(200);
      expect(typeof verifyRes.body.accessToken).toBe('string');
      expect(typeof verifyRes.body.refreshToken).toBe('string');
      expect(typeof verifyRes.body.expiresIn).toBe('string');
      expect(Array.isArray(verifyRes.body.user.memberships)).toBe(true);

      const userId = verifyRes.body.user.id as string;
      tracked.userIds.push(userId);

      const jwtClaims = decodeJwtPayload(verifyRes.body.accessToken as string);
      expect(jwtClaims.sub).toBe(userId);
      const iat = jwtClaims.iat as number;
      const exp = jwtClaims.exp as number;
      expect(exp - iat).toBeGreaterThan(0);
      expect(exp - iat).toBeLessThanOrEqual(3600);

      // Single-use replay must fail 401
      const replayOtpRes = await request(server)
        .post('/api/v1/auth/otp/verify')
        .send({ phone, code: secondOtp });
      expect(replayOtpRes.status).toBe(401);

      // Verify consents + audit logs persisted
      const consents = await setup.prisma.consent.findMany({
        where: { userId },
      });
      expect(consents).toHaveLength(3);
      const marketing = consents.find((c) => c.scope === 'MARKETING');
      expect(marketing?.granted).toBe(false);

      // Expired OTP check
      const reqRes3 = await request(server)
        .post('/api/v1/auth/otp/request')
        .send({ phone });
      expect([200, 201]).toContain(reqRes3.status);
      await setup.prisma.otpChallenge.update({
        where: { id: reqRes3.body.challengeId as string },
        data: { expiresAt: new Date(Date.now() - 5000) },
      });
      const expiredRes = await request(server)
        .post('/api/v1/auth/otp/verify')
        .send({ phone, code: capturedOtps[2] });
      expect(expiredRes.status).toBe(401);

      // Refresh rotation + reuse detection
      const refresh1 = verifyRes.body.refreshToken as string;
      const rotateRes = await request(server)
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: refresh1 });
      expect(rotateRes.status).toBe(200);
      expect(typeof rotateRes.body.accessToken).toBe('string');
      expect(typeof rotateRes.body.refreshToken).toBe('string');
      expect(rotateRes.body.refreshToken).not.toBe(refresh1);

      const refresh2 = rotateRes.body.refreshToken as string;

      // Original accessToken remains accepted on /auth/me after refresh rotation
      const meRes = await request(server)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${verifyRes.body.accessToken as string}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.id).toBe(userId);
      expect(Array.isArray(meRes.body.memberships)).toBe(true);

      // Replaying rotated refresh1 revokes the entire tokenFamilyId
      const reuseRes = await request(server)
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: refresh1 });
      expect(reuseRes.status).toBe(401);

      const victimRefreshRes = await request(server)
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: refresh2 });
      expect(victimRefreshRes.status).toBe(401);

      // Logout allSessions
      const logoutRes = await request(server)
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${rotateRes.body.accessToken as string}`)
        .send({ allSessions: true });
      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body).toEqual({ revoked: true });

      const audits = await setup.prisma.auditLog.findMany({
        where: { actorUserId: userId },
      });
      expect(audits.length).toBeGreaterThanOrEqual(3);
      const serializedAudits = JSON.stringify(audits);
      expect(serializedAudits).not.toContain(refresh1);
      expect(serializedAudits).not.toContain(refresh2);
      expect(serializedAudits).not.toContain(secondOtp);
    } finally {
      sendSpy.mockRestore();
      await cleanupTrackedFixtures(setup.prisma, tracked);
      await setup.app.close();
      setup.restoreEnv();
    }
  }, 120000);

  it('enforces Argon2id login, multi-tenant DB isolation, role hierarchy, platform admin bounds, and suspended JWT rejection', async () => {
    const setup = await createAuthTestApp();
    const tracked = {
      userIds: [] as string[],
      tenantIds: [] as string[],
      phones: [] as string[],
      startedAt: new Date(Date.now() - 2000),
    };

    try {
      const server = setup.app.getHttpServer();
      const plainPassword = 'KravixStrongPassword#2026';
      const passwordHash = await argon2.hash(plainPassword, {
        type: argon2.argon2id,
      });

      const tenantA = await setup.prisma.tenant.create({
        data: {
          name: 'Comercio Alpha',
          slug: `alpha-${randomUUID().slice(0, 8)}`,
          status: TenantStatus.ACTIVE,
        },
      });
      const tenantB = await setup.prisma.tenant.create({
        data: {
          name: 'Comercio Beta',
          slug: `beta-${randomUUID().slice(0, 8)}`,
          status: TenantStatus.ACTIVE,
        },
      });
      tracked.tenantIds.push(tenantA.id, tenantB.id);

      const ownerPhone = makeUniquePhone();
      const empPhone = makeUniquePhone();
      const superPhone = makeUniquePhone();
      tracked.phones.push(ownerPhone, empPhone, superPhone);

      const owner = await setup.prisma.user.create({
        data: {
          phone: ownerPhone,
          email: `owner-${randomUUID().slice(0, 8)}@example.com`,
          passwordHash,
          fullName: 'Owner Alpha',
          isPlatformAdmin: false,
          status: UserStatus.ACTIVE,
        },
      });
      const employee = await setup.prisma.user.create({
        data: {
          phone: empPhone,
          email: `emp-${randomUUID().slice(0, 8)}@example.com`,
          passwordHash,
          fullName: 'Employee Alpha',
          isPlatformAdmin: false,
          status: UserStatus.ACTIVE,
        },
      });
      const superAdmin = await setup.prisma.user.create({
        data: {
          phone: superPhone,
          email: `super-${randomUUID().slice(0, 8)}@example.com`,
          passwordHash,
          fullName: 'Platform Superadmin',
          isPlatformAdmin: true,
          status: UserStatus.ACTIVE,
        },
      });
      tracked.userIds.push(owner.id, employee.id, superAdmin.id);

      await setup.prisma.tenantMember.createMany({
        data: [
          {
            tenantId: tenantA.id,
            userId: owner.id,
            role: 'OWNER',
            status: TenantMemberStatus.ACTIVE,
          },
          {
            tenantId: tenantA.id,
            userId: employee.id,
            role: 'EMPLOYEE',
            status: TenantMemberStatus.ACTIVE,
          },
        ],
      });

      // Invalid password fails 401 and audit log never leaks password
      const badLoginRes = await request(server)
        .post('/api/v1/auth/login')
        .send({ identifier: owner.email, password: 'WrongPassword999!' });
      expect(badLoginRes.status).toBe(401);

      // Owner login via phone
      const ownerLoginRes = await request(server)
        .post('/api/v1/auth/login')
        .send({ identifier: ownerPhone, password: plainPassword });
      expect(ownerLoginRes.status).toBe(200);
      expect(ownerLoginRes.body.user.memberships).toHaveLength(1);
      expect(JSON.stringify(ownerLoginRes.body)).not.toContain('$argon2id$');

      // Employee login via email
      const empLoginRes = await request(server)
        .post('/api/v1/auth/login')
        .send({ identifier: employee.email, password: plainPassword });
      expect(empLoginRes.status).toBe(200);

      // Superadmin login
      const superLoginRes = await request(server)
        .post('/api/v1/auth/login')
        .send({ identifier: superAdmin.email, password: plainPassword });
      expect(superLoginRes.status).toBe(200);

      const ownerToken = ownerLoginRes.body.accessToken as string;
      const empToken = empLoginRes.body.accessToken as string;
      const superToken = superLoginRes.body.accessToken as string;

      // Tenant A context allowed for Owner & Employee
      const ownerCtxA = await request(server)
        .get(`/api/v1/tenants/${tenantA.id}/context`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(ownerCtxA.status).toBe(200);
      expect(ownerCtxA.body.tenant.id).toBe(tenantA.id);

      const empCtxA = await request(server)
        .get(`/api/v1/tenants/${tenantA.id}/context`)
        .set('Authorization', `Bearer ${empToken}`);
      expect(empCtxA.status).toBe(200);

      // Cross-tenant access to Tenant B blocked (403) even with spoofed x-tenant-id
      const crossTenantRes = await request(server)
        .get(`/api/v1/tenants/${tenantB.id}/context`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('x-tenant-id', tenantA.id);
      expect(crossTenantRes.status).toBe(403);

      // Role hierarchy: Employee 403 on admin-check, Owner 200
      const empAdminRes = await request(server)
        .get(`/api/v1/tenants/${tenantA.id}/admin-check`)
        .set('Authorization', `Bearer ${empToken}`);
      expect(empAdminRes.status).toBe(403);

      const ownerAdminRes = await request(server)
        .get(`/api/v1/tenants/${tenantA.id}/admin-check`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(ownerAdminRes.status).toBe(200);

      // Platform admin check: Owner 403, Superadmin 200; Superadmin non-member 403 on Tenant B
      const ownerPlatformRes = await request(server)
        .get('/api/v1/admin/platform-check')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(ownerPlatformRes.status).toBe(403);

      const superPlatformRes = await request(server)
        .get('/api/v1/admin/platform-check')
        .set('Authorization', `Bearer ${superToken}`);
      expect(superPlatformRes.status).toBe(200);

      const superTenantBRes = await request(server)
        .get(`/api/v1/tenants/${tenantB.id}/context`)
        .set('Authorization', `Bearer ${superToken}`);
      expect(superTenantBRes.status).toBe(403);

      // Suspending user in DB immediately invalidates existing JWT
      await setup.prisma.user.update({
        where: { id: employee.id },
        data: { status: UserStatus.SUSPENDED },
      });
      const suspendedMeRes = await request(server)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${empToken}`);
      expect(suspendedMeRes.status).toBe(401);

      const audits = await setup.prisma.auditLog.findMany({
        where: { actorUserId: { in: tracked.userIds } },
      });
      expect(JSON.stringify(audits)).not.toContain('WrongPassword999!');
      expect(JSON.stringify(audits)).not.toContain(plainPassword);
    } finally {
      await cleanupTrackedFixtures(setup.prisma, tracked);
      await setup.app.close();
      setup.restoreEnv();
    }
  }, 120000);

  it('enforces endpoint-specific @Throttle rate limit on /auth/login while preserving security headers', async () => {
    const setup = await createAuthTestApp();
    const startedAt = new Date(Date.now() - 2000);
    try {
      const server = setup.app.getHttpServer();
      let saw429 = false;

      for (let i = 0; i < 20; i += 1) {
        const res = await request(server)
          .post('/api/v1/auth/login')
          .set('Origin', 'http://localhost:5173')
          .send({
            identifier: 'nonexistent@example.com',
            password: 'SomePassword123!',
          });

        if (res.status === 429) {
          saw429 = true;
          expect(res.headers['x-content-type-options']).toBe('nosniff');
          expect(res.headers['access-control-allow-origin']).toBe(
            'http://localhost:5173',
          );
          break;
        }
        expect(res.status).toBe(401);
      }

      expect(saw429).toBe(true);
    } finally {
      await setup.prisma.auditLog.deleteMany({
        where: {
          actorUserId: null,
          tenantId: null,
          createdAt: { gte: startedAt },
        },
      });
      await setup.app.close();
      setup.restoreEnv();
    }
  }, 120000);
});
