import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseEnv } from 'node:util';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import {
  BranchStatus,
  TenantMemberStatus,
  TenantRole,
  TenantStatus,
  UserStatus,
} from '@prisma/client';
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

function buildTestEnv(): Record<string, string> {
  return {
    SKIP_DOTENV: 'true',
    NODE_ENV: 'test',
    API_PORT: '3000',
    CORS_ORIGIN: 'http://localhost:5173',
    DATABASE_URL: readRealDatabaseUrlFromDotEnv(),
    JWT_ACCESS_SECRET:
      'test_access_secret_at_least_64_characters_long_for_consumer_qr_01',
    JWT_REFRESH_SECRET:
      'test_refresh_secret_at_least_64_characters_long_for_consumer_qr_02',
    JWT_ACCESS_TTL: '15m',
    JWT_REFRESH_TTL: '30d',
    OTP_PROVIDER: 'mock',
    OTP_TTL_SECONDS: '300',
    OTP_MAX_ATTEMPTS: '5',
    QR_SIGNING_SECRET:
      'test_qr_signing_secret_at_least_64_characters_long_for_consumer_qr_03',
    QR_TTL_SECONDS: '60',
    THROTTLE_TTL_MS: '60000',
    THROTTLE_LIMIT: '1000',
  };
}

async function createConsumerTestApp(): Promise<{
  app: INestApplication;
  prisma: PrismaService;
  restoreEnv: () => void;
}> {
  const snapshot: NodeJS.ProcessEnv = { ...process.env };
  const testEnv = buildTestEnv();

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

    return { app, prisma: app.get(PrismaService), restoreEnv };
  } catch (error) {
    restoreEnv();
    throw error;
  }
}

describe('Etapa 3 - Consumidores y QR', () => {
  const suffix = randomUUID().slice(0, 8);
  const tracked = {
    userIds: new Set<string>(),
    tenantIds: new Set<string>(),
    phones: new Set<string>(),
  };

  let setup: Awaited<ReturnType<typeof createConsumerTestApp>>;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let prisma: PrismaService;
  let jwtService: JwtService;
  let jwtSecret: string;

  let consumerId: string;
  let tenantAId: string;
  let tenantBId: string;
  let ownerAId: string;
  let ownerBId: string;
  let branchAId: string;
  let branchAInactiveId: string;
  let branchBId: string;
  let consumerToken: string;
  let ownerAToken: string;
  let ownerBToken: string;

  async function mintToken(userId: string, isPlatformAdmin = false): Promise<string> {
    return jwtService.signAsync(
      { sub: userId, sid: randomUUID(), jti: randomUUID(), isPlatformAdmin },
      { secret: jwtSecret, expiresIn: 900 },
    );
  }

  async function seedUser(fullName: string, phone?: string): Promise<string> {
    const user = await prisma.user.create({
      data: {
        ...(phone ? { phone } : {}),
        email: `consumer-qr-${fullName}-${suffix}-${randomUUID().slice(0, 6)}@test.local`,
        fullName,
        status: UserStatus.ACTIVE,
      },
      select: { id: true },
    });
    tracked.userIds.add(user.id);
    return user.id;
  }

  async function seedTenant(name: string): Promise<string> {
    const tenant = await prisma.tenant.create({
      data: {
        name,
        slug: `consumer-qr-${suffix}-${randomUUID().slice(0, 8)}`,
        status: TenantStatus.ACTIVE,
      },
      select: { id: true },
    });
    tracked.tenantIds.add(tenant.id);
    return tenant.id;
  }

  async function seedBranch(
    tenantId: string,
    name: string,
    status: BranchStatus = BranchStatus.ACTIVE,
  ): Promise<string> {
    const branch = await prisma.branch.create({
      data: {
        tenantId,
        name,
        addressLine: 'Calle E2E 123',
        status,
      },
      select: { id: true },
    });
    return branch.id;
  }

  async function issueQrPayload(token = consumerToken): Promise<{
    token: string;
    manualCode: string;
    expiresAt: string;
    expiresInSeconds: number;
  }> {
    const res = await request(server)
      .post('/api/v1/consumer/qr')
      .set('Authorization', `Bearer ${token}`)
      .expect(201);
    expect(typeof res.body.token).toBe('string');
    expect(typeof res.body.manualCode).toBe('string');
    return res.body as {
      token: string;
      manualCode: string;
      expiresAt: string;
      expiresInSeconds: number;
    };
  }

  async function issueQr(token = consumerToken): Promise<string> {
    return (await issueQrPayload(token)).token;
  }

  beforeAll(async () => {
    setup = await createConsumerTestApp();
    server = setup.app.getHttpServer();
    prisma = setup.prisma;
    jwtService = setup.app.get(JwtService);
    jwtSecret = setup.app.get(AppConfigService).jwtAccessSecret;

    tenantAId = await seedTenant('Comercio QR A');
    tenantBId = await seedTenant('Comercio QR B');
    branchAId = await seedBranch(tenantAId, 'Sucursal A Centro');
    branchAInactiveId = await seedBranch(
      tenantAId,
      'Sucursal A Cerrada',
      BranchStatus.INACTIVE,
    );
    branchBId = await seedBranch(tenantBId, 'Sucursal B');

    consumerId = await seedUser('consumidor-qr');
    ownerAId = await seedUser('owner-qr-a');
    ownerBId = await seedUser('owner-qr-b');

    await prisma.tenantMember.create({
      data: {
        tenantId: tenantAId,
        userId: ownerAId,
        role: TenantRole.OWNER,
        status: TenantMemberStatus.ACTIVE,
      },
    });
    await prisma.tenantMember.create({
      data: {
        tenantId: tenantBId,
        userId: ownerBId,
        role: TenantRole.OWNER,
        status: TenantMemberStatus.ACTIVE,
      },
    });

    consumerToken = await mintToken(consumerId);
    ownerAToken = await mintToken(ownerAId);
    ownerBToken = await mintToken(ownerBId);
  });

  afterAll(async () => {
    try {
      const tenantIds = [...tracked.tenantIds];
      const userIds = [...tracked.userIds];
      if (tenantIds.length > 0 || userIds.length > 0) {
        await prisma.auditLog.deleteMany({
          where: {
            OR: [
              ...(tenantIds.length > 0 ? [{ tenantId: { in: tenantIds } }] : []),
              ...(userIds.length > 0 ? [{ actorUserId: { in: userIds } }] : []),
            ],
          },
        });
      }
      if (tenantIds.length > 0) {
        await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } });
      }
      const phones = [...tracked.phones];
      if (phones.length > 0 || userIds.length > 0) {
        await prisma.otpChallenge.deleteMany({
          where: {
            OR: [
              ...(phones.length > 0 ? [{ phone: { in: phones } }] : []),
              ...(userIds.length > 0 ? [{ userId: { in: userIds } }] : []),
            ],
          },
        });
      }
      if (userIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    } finally {
      await setup.app.close();
      setup.restoreEnv();
    }
  });

  it('marca el teléfono como verificado al completar OTP', async () => {
    const phone = `+54911${Math.floor(10000000 + Math.random() * 89999999)}`;
    tracked.phones.add(phone);
    const captured: string[] = [];
    const spy = jest
      .spyOn(MockOtpProvider.prototype, 'sendOtp')
      .mockImplementation(async (payload) => {
        captured.push(payload.code);
      });

    try {
      await request(server)
        .post('/api/v1/auth/otp/request')
        .send({ phone, purpose: 'AUTH' })
        .expect(201);
      const code = captured[0];
      expect(code).toMatch(/^\d{6}$/);

      const verify = await request(server)
        .post('/api/v1/auth/otp/verify')
        .send({
          phone,
          code,
          consents: [
            { scope: 'TERMS', version: '1.0', granted: true },
            { scope: 'PRIVACY', version: '1.0', granted: true },
          ],
        })
        .expect(200);

      const userId = verify.body.user.id as string;
      tracked.userIds.add(userId);
      const dbUser = await prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { phoneVerifiedAt: true },
      });
      expect(dbUser.phoneVerifiedAt).not.toBeNull();

      const profile = await request(server)
        .get('/api/v1/consumer/profile')
        .set('Authorization', `Bearer ${verify.body.accessToken}`)
        .expect(200);
      expect(profile.body.user.phoneVerified).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });

  it('permite leer y editar el perfil propio con validación de fecha', async () => {
    await request(server).get('/api/v1/consumer/profile').expect(401);

    const initial = await request(server)
      .get('/api/v1/consumer/profile')
      .set('Authorization', `Bearer ${consumerToken}`)
      .expect(200);
    expect(initial.body.user.id).toBe(consumerId);
    expect(initial.body.user.phoneVerified).toBe(false);
    expect(initial.body.profile).toBeNull();

    const updated = await request(server)
      .put('/api/v1/consumer/profile')
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({
        fullName: 'Lucía Gómez',
        displayName: 'Luli',
        birthDate: '1996-05-20',
        city: 'Caleta Olivia',
      })
      .expect(200);

    expect(updated.body.user.fullName).toBe('Lucía Gómez');
    expect(updated.body.profile).toMatchObject({
      displayName: 'Luli',
      birthDate: '1996-05-20',
      city: 'Caleta Olivia',
    });

    await request(server)
      .put('/api/v1/consumer/profile')
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({ birthDate: '2999-01-01' })
      .expect(400);

    await request(server)
      .put('/api/v1/consumer/profile')
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({ birthDate: '20-05-1996' })
      .expect(400);
  });

  it('emite un QR firmado sin datos personales legibles y lo persiste hasheado', async () => {
    const res = await request(server)
      .post('/api/v1/consumer/qr')
      .set('Authorization', `Bearer ${consumerToken}`)
      .expect(201);

    const token = res.body.token as string;
    expect(token).toContain('.');
    expect(res.body.expiresInSeconds).toBe(60);
    expect(Number.isNaN(Date.parse(res.body.expiresAt))).toBe(false);

    const encodedPayload = token.split('.')[0] ?? '';
    const payloadJson = Buffer.from(encodedPayload, 'base64url').toString('utf8');
    expect(payloadJson).not.toContain('Lucía');
    expect(payloadJson).not.toContain('+549');
    const payload = JSON.parse(payloadJson) as { n: string; e: number; v: number };
    expect(payload.v).toBe(1);
    expect(payload.n.length).toBeGreaterThanOrEqual(16);

    const nonceHash = createHash('sha256').update(payload.n).digest('hex');
    const stored = await prisma.qrToken.findUnique({
      where: { nonceHash },
      select: { userId: true, consumedAt: true },
    });
    expect(stored?.userId).toBe(consumerId);
    expect(stored?.consumedAt).toBeNull();
  });

  it('escanea el QR en una sucursal activa y rechaza la reutilización', async () => {
    const token = await issueQr();

    const scan = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/qr/scan`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ token, branchId: branchAId })
      .expect(200);

    expect(scan.body.customer).toEqual(
      expect.objectContaining({
        id: consumerId,
        displayName: 'Luli',
        phoneVerified: false,
      }),
    );
    expect(scan.body.customer.phone).toBeUndefined();
    expect(scan.body.tenantId).toBe(tenantAId);
    expect(scan.body.branch).toEqual({ id: branchAId, name: 'Sucursal A Centro' });

    const stored = await prisma.qrToken.findFirstOrThrow({
      where: { userId: consumerId },
      orderBy: { createdAt: 'desc' },
      select: {
        consumedAt: true,
        consumedByUserId: true,
        consumedByTenantId: true,
        consumedAtBranchId: true,
      },
    });
    expect(stored.consumedAt).not.toBeNull();
    expect(stored.consumedByUserId).toBe(ownerAId);
    expect(stored.consumedByTenantId).toBe(tenantAId);
    expect(stored.consumedAtBranchId).toBe(branchAId);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/qr/scan`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ token, branchId: branchAId })
      .expect(409);

    const audits = await prisma.auditLog.findMany({
      where: { tenantId: tenantAId, targetType: 'qr_token' },
      select: { action: true },
    });
    const actions = audits.map((a) => a.action);
    expect(actions).toContain('QR_SCAN_SUCCESS');
    expect(actions).toContain('QR_SCAN_REJECTED');
  });

  it('escanea con código manual normalizado y rechaza reutilización', async () => {
    const issued = await issueQrPayload();
    expect(issued.manualCode).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);

    const normalizedInput = issued.manualCode
      .toLowerCase()
      .replace('-', ' ');

    const scan = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/qr/scan`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ manualCode: normalizedInput, branchId: branchAId })
      .expect(200);

    expect(scan.body.customer.id).toBe(consumerId);
    expect(scan.body.customer.phone).toBeUndefined();

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/qr/scan`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ manualCode: issued.manualCode, branchId: branchAId })
      .expect(409);
  });

  it('rechaza QR con firma inválida, vencidos y sucursales de otro tenant o inactivas', async () => {
    const token = await issueQr();
    const tampered = `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`;

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/qr/scan`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ token: tampered, branchId: branchAId })
      .expect(401);

    const foreignBranch = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/qr/scan`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ token, branchId: branchBId })
      .expect(404);
    expect(foreignBranch.body.message).toBeDefined();

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/qr/scan`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ token, branchId: branchAInactiveId })
      .expect(400);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/qr/scan`)
      .set('Authorization', `Bearer ${ownerBToken}`)
      .send({ token, branchId: branchBId })
      .expect(403);

    const expiredToken = await issueQr();
    await prisma.qrToken.updateMany({
      where: { userId: consumerId, consumedAt: null },
      data: { expiresAt: new Date(Date.now() - 5_000) },
    });
    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/qr/scan`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ token: expiredToken, branchId: branchAId })
      .expect(401);
  });

  it('invalida el QR anterior al emitir uno nuevo y audita la emisión', async () => {
    const first = await issueQr();
    const second = await issueQr();

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/qr/scan`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ token: first, branchId: branchAId })
      .expect(409);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/qr/scan`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ token: second, branchId: branchAId })
      .expect(200);

    const issuedAudits = await prisma.auditLog.count({
      where: { actorUserId: consumerId, action: 'QR_TOKEN_ISSUED' },
    });
    expect(issuedAudits).toBeGreaterThanOrEqual(2);
  });
});
