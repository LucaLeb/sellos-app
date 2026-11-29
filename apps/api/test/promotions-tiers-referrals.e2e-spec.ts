import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseEnv } from 'node:util';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import {
  BranchStatus,
  LoyaltyProgramStatus,
  LoyaltyProgramType,
  Prisma,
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

function readRealDatabaseUrlFromDotEnv(): string {
  const rootEnvPath = path.resolve(__dirname, '..', '..', '..', '.env');
  const parsed = parseEnv(fs.readFileSync(rootEnvPath, 'utf8'));
  if (!parsed.DATABASE_URL) throw new Error('DATABASE_URL missing for E2E test');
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
      'test_access_secret_at_least_64_characters_long_for_etapa5_e2e_01',
    JWT_REFRESH_SECRET:
      'test_refresh_secret_at_least_64_characters_long_for_etapa5_e2e_02',
    JWT_ACCESS_TTL: '15m',
    JWT_REFRESH_TTL: '30d',
    OTP_PROVIDER: 'mock',
    OTP_TTL_SECONDS: '300',
    OTP_MAX_ATTEMPTS: '5',
    QR_SIGNING_SECRET:
      'test_qr_signing_secret_at_least_64_characters_long_for_etapa5_e2e_03',
    QR_TTL_SECONDS: '60',
    THROTTLE_TTL_MS: '60000',
    THROTTLE_LIMIT: '1000',
  };
}

async function createEtapa5TestApp(): Promise<{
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
      if (snapshot[key] === undefined) delete process.env[key];
      else process.env[key] = snapshot[key];
    }
  };
  try {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const app = moduleRef.createNestApplication();
    configureApp(app, app.get(AppConfigService));
    app.enableShutdownHooks();
    await app.init();
    return { app, prisma: app.get(PrismaService), restoreEnv };
  } catch (error) {
    restoreEnv();
    throw error;
  }
}

describe('Etapa 5 - Promociones, niveles y referidos', () => {
  const suffix = randomUUID().slice(0, 8);
  const tracked = {
    userIds: new Set<string>(),
    tenantIds: new Set<string>(),
  };

  let setup: Awaited<ReturnType<typeof createEtapa5TestApp>>;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let prisma: PrismaService;
  let jwtService: JwtService;
  let jwtSecret: string;

  let tenantAId: string;
  let tenantBId: string;
  let branchAId: string;
  let branchesBId: string;
  let ownerAId: string;
  let employeeAId: string;
  let ownerBId: string;
  let consumer1Id: string;
  let consumer2Id: string;
  let consumer3Id: string;
  let consumer4Id: string;
  let pointsProgramId: string;
  let stampProgramId: string;
  let tokenOwnerA: string;
  let tokenEmployeeA: string;
  let tokenOwnerB: string;
  let tokenConsumer1: string;
  let tokenConsumer2: string;

  async function mintToken(userId: string): Promise<string> {
    return jwtService.signAsync(
      { sub: userId, sid: randomUUID(), jti: randomUUID(), isPlatformAdmin: false },
      { secret: jwtSecret, expiresIn: 900 },
    );
  }

  async function seedUser(name: string): Promise<string> {
    const user = await prisma.user.create({
      data: {
        email: `etapa5-${name}-${suffix}-${randomUUID().slice(0, 6)}@test.local`,
        fullName: name,
        status: UserStatus.ACTIVE,
      },
      select: { id: true },
    });
    tracked.userIds.add(user.id);
    return user.id;
  }

  beforeAll(async () => {
    setup = await createEtapa5TestApp();
    server = setup.app.getHttpServer();
    prisma = setup.prisma;
    jwtService = setup.app.get(JwtService);
    jwtSecret = setup.app.get(AppConfigService).jwtAccessSecret;

    const tenantA = await prisma.tenant.create({
      data: {
        name: 'Etapa5 Comercio A',
        slug: `etapa5-a-${suffix}`,
        status: TenantStatus.ACTIVE,
      },
      select: { id: true },
    });
    tenantAId = tenantA.id;
    tracked.tenantIds.add(tenantAId);

    const tenantB = await prisma.tenant.create({
      data: {
        name: 'Etapa5 Comercio B',
        slug: `etapa5-b-${suffix}`,
        status: TenantStatus.ACTIVE,
      },
      select: { id: true },
    });
    tenantBId = tenantB.id;
    tracked.tenantIds.add(tenantBId);

    branchAId = (
      await prisma.branch.create({
        data: {
          tenantId: tenantAId,
          name: 'Sucursal A',
          addressLine: 'Calle 1',
          status: BranchStatus.ACTIVE,
        },
        select: { id: true },
      })
    ).id;
    branchesBId = (
      await prisma.branch.create({
        data: {
          tenantId: tenantBId,
          name: 'Sucursal B',
          addressLine: 'Calle 2',
          status: BranchStatus.ACTIVE,
        },
        select: { id: true },
      })
    ).id;

    ownerAId = await seedUser('owner-a');
    employeeAId = await seedUser('employee-a');
    ownerBId = await seedUser('owner-b');
    consumer1Id = await seedUser('consumer-1');
    consumer2Id = await seedUser('consumer-2');
    consumer3Id = await seedUser('consumer-3');
    consumer4Id = await seedUser('consumer-4');

    await prisma.tenantMember.createMany({
      data: [
        {
          tenantId: tenantAId,
          userId: ownerAId,
          role: TenantRole.OWNER,
          status: TenantMemberStatus.ACTIVE,
        },
        {
          tenantId: tenantAId,
          userId: employeeAId,
          role: TenantRole.EMPLOYEE,
          status: TenantMemberStatus.ACTIVE,
        },
        {
          tenantId: tenantBId,
          userId: ownerBId,
          role: TenantRole.OWNER,
          status: TenantMemberStatus.ACTIVE,
        },
      ],
    });

    pointsProgramId = (
      await prisma.loyaltyProgram.create({
        data: {
          tenantId: tenantAId,
          name: 'Puntos Etapa5',
          type: LoyaltyProgramType.POINTS,
          status: LoyaltyProgramStatus.ACTIVE,
          pointsPerUnit: new Prisma.Decimal('0.1'),
          minPurchaseAmount: new Prisma.Decimal('100.00'),
        },
        select: { id: true },
      })
    ).id;
    stampProgramId = (
      await prisma.loyaltyProgram.create({
        data: {
          tenantId: tenantAId,
          name: 'Sellos Etapa5',
          type: LoyaltyProgramType.STAMPS,
          status: LoyaltyProgramStatus.ACTIVE,
          stampsRequired: 5,
        },
        select: { id: true },
      })
    ).id;

    tokenOwnerA = await mintToken(ownerAId);
    tokenEmployeeA = await mintToken(employeeAId);
    tokenOwnerB = await mintToken(ownerBId);
    tokenConsumer1 = await mintToken(consumer1Id);
    tokenConsumer2 = await mintToken(consumer2Id);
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
      if (userIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    } finally {
      await setup.app.close();
      setup.restoreEnv();
    }
  });

  it('crea promociones con validación y permisos', async () => {
    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/promotions`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({ name: 'No permitido', type: 'PERCENTAGE', value: 10 })
      .expect(403);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/promotions`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Sin valor', type: 'PERCENTAGE' })
      .expect(400);

    const created = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/promotions`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({
        name: 'Descuento 15%',
        type: 'PERCENTAGE',
        value: 15,
        code: 'CAFE15',
        minPurchaseAmount: 100,
        maxPerUser: 1,
        maxTotalRedemptions: 2,
      })
      .expect(201);
    expect(created.body.code).toBe('CAFE15');
    expect(created.body.value).toBe(15);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/promotions`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Duplicada', type: 'FIXED_AMOUNT', value: 500, code: 'CAFE15' })
      .expect(409);

    const listed = await request(server)
      .get(`/api/v1/tenants/${tenantAId}/promotions`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .expect(200);
    expect(listed.body.some((p: { code: string }) => p.code === 'CAFE15')).toBe(true);
  });

  it('canjea cupones con límites, importe mínimo, idempotencia y aislamiento', async () => {
    const key = randomUUID();
    const redeemed = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/promotions/redeem`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        code: 'CAFE15',
        userId: consumer1Id,
        branchId: branchAId,
        purchaseAmount: 2000,
        idempotencyKey: key,
      })
      .expect(200);
    expect(redeemed.body.redemption.valueApplied).toBe(300);
    expect(redeemed.body.remainingPerUser).toBe(0);

    const replay = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/promotions/redeem`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        code: 'CAFE15',
        userId: consumer1Id,
        branchId: branchAId,
        purchaseAmount: 2000,
        idempotencyKey: key,
      })
      .expect(200);
    expect(replay.body.redemption.id).toBe(redeemed.body.redemption.id);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/promotions/redeem`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        code: 'CAFE15',
        userId: consumer1Id,
        branchId: branchAId,
        purchaseAmount: 2000,
        idempotencyKey: randomUUID(),
      })
      .expect(409);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/promotions/redeem`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        code: 'CAFE15',
        userId: consumer2Id,
        branchId: branchAId,
        purchaseAmount: 50,
        idempotencyKey: randomUUID(),
      })
      .expect(400);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/promotions/redeem`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        code: 'CAFE15',
        userId: consumer2Id,
        branchId: branchAId,
        purchaseAmount: 500,
        idempotencyKey: randomUUID(),
      })
      .expect(200);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/promotions/redeem`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        code: 'CAFE15',
        userId: consumer3Id,
        branchId: branchAId,
        purchaseAmount: 500,
        idempotencyKey: randomUUID(),
      })
      .expect(409);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/promotions/redeem`)
      .set('Authorization', `Bearer ${tokenOwnerB}`)
      .send({
        code: 'CAFE15',
        userId: consumer1Id,
        branchId: branchesBId,
        purchaseAmount: 500,
        idempotencyKey: randomUUID(),
      })
      .expect(403);

    const consumerPromos = await request(server)
      .get('/api/v1/consumer/promotions')
      .set('Authorization', `Bearer ${tokenConsumer1}`)
      .expect(200);
    expect(
      consumerPromos.body.some(
        (promotion: { code: string }) => promotion.code === 'CAFE15',
      ),
    ).toBe(true);

    await request(server)
      .get(`/api/v1/tenants/${tenantAId}/promotions/redemptions`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .expect(403);
    const redemptions = await request(server)
      .get(`/api/v1/tenants/${tenantAId}/promotions/redemptions`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .expect(200);
    expect(redemptions.body.length).toBe(2);
  });

  it('valida ventanas y estado de la promoción', async () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const inactive = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/promotions`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({
        name: 'Inactiva Etapa5',
        type: 'FIXED_AMOUNT',
        value: 100,
        code: 'INACTIVA5',
        status: 'INACTIVE',
      })
      .expect(201);
    expect(inactive.body.status).toBe('INACTIVE');

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/promotions/redeem`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        promotionId: inactive.body.id,
        userId: consumer4Id,
        branchId: branchAId,
        purchaseAmount: 500,
        idempotencyKey: randomUUID(),
      })
      .expect(400);

    const futurePromo = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/promotions`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({
        name: 'Futura Etapa5',
        type: 'FIXED_AMOUNT',
        value: 100,
        code: 'FUTURA5',
        startsAt: future,
      })
      .expect(201);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/promotions/redeem`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        promotionId: futurePromo.body.id,
        userId: consumer4Id,
        branchId: branchAId,
        purchaseAmount: 500,
        idempotencyKey: randomUUID(),
      })
      .expect(400);
  });

  it('configura niveles y expone el nivel actual del consumidor', async () => {
    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/programs/${pointsProgramId}/tiers`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({ name: 'No permitido', minPoints: 0 })
      .expect(403);

    const bronce = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/programs/${pointsProgramId}/tiers`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Bronce', minPoints: 0, sortOrder: 1 })
      .expect(201);
    expect(bronce.body.name).toBe('Bronce');

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/programs/${pointsProgramId}/tiers`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Plata', minPoints: 100, sortOrder: 2 })
      .expect(201);
    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/programs/${pointsProgramId}/tiers`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Oro', minPoints: 300, sortOrder: 3 })
      .expect(201);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/programs/${pointsProgramId}/tiers`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Plata', minPoints: 500 })
      .expect(409);

    const earn = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/earn`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        programId: pointsProgramId,
        userId: consumer1Id,
        branchId: branchAId,
        purchaseAmount: 1250.5,
        idempotencyKey: randomUUID(),
      })
      .expect(200);
    expect(earn.body.account.lifetimePoints).toBe(125);

    const accounts = await request(server)
      .get('/api/v1/consumer/loyalty/accounts')
      .set('Authorization', `Bearer ${tokenConsumer1}`)
      .expect(200);
    const pointsAccount = accounts.body.find(
      (item: { program: { id: string } }) => item.program.id === pointsProgramId,
    );
    expect(pointsAccount.tier.name).toBe('Plata');
    expect(pointsAccount.nextTier.name).toBe('Oro');
    expect(pointsAccount.tierProgress).toBeGreaterThan(0);
  });

  it('gestiona referidos sin autorreferido, duplicados y califica con la primera acreditación', async () => {
    const overview = await request(server)
      .get('/api/v1/consumer/referral')
      .set('Authorization', `Bearer ${tokenConsumer1}`)
      .expect(200);
    const code = overview.body.code as string;
    expect(code).toMatch(/^[A-Z0-9]{10}$/);

    await request(server)
      .post('/api/v1/consumer/referral/apply')
      .set('Authorization', `Bearer ${tokenConsumer1}`)
      .send({ code })
      .expect(400);

    const applied = await request(server)
      .post('/api/v1/consumer/referral/apply')
      .set('Authorization', `Bearer ${tokenConsumer2}`)
      .send({ code })
      .expect(201);
    expect(applied.body.status).toBe('PENDING');

    await request(server)
      .post('/api/v1/consumer/referral/apply')
      .set('Authorization', `Bearer ${tokenConsumer2}`)
      .send({ code })
      .expect(409);

    await request(server)
      .post('/api/v1/consumer/referral/apply')
      .set('Authorization', `Bearer ${tokenConsumer2}`)
      .send({ code: 'NOEXISTE1' })
      .expect(404);

    const before = await request(server)
      .get('/api/v1/consumer/referral')
      .set('Authorization', `Bearer ${tokenConsumer1}`)
      .expect(200);
    expect(before.body.referrals[0].status).toBe('PENDING');

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/earn`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        programId: stampProgramId,
        userId: consumer2Id,
        branchId: branchAId,
        quantity: 1,
        idempotencyKey: randomUUID(),
      })
      .expect(200);

    const after = await request(server)
      .get('/api/v1/consumer/referral')
      .set('Authorization', `Bearer ${tokenConsumer1}`)
      .expect(200);
    expect(after.body.referrals[0].status).toBe('QUALIFIED');
    expect(after.body.referrals[0].qualifiedAt).not.toBeNull();

    const audits = await prisma.auditLog.findMany({
      where: {
        OR: [
          { action: 'REFERRAL_APPLIED' },
          { action: 'REFERRAL_QUALIFIED' },
        ],
      },
      select: { action: true },
    });
    const actions = audits.map((audit) => audit.action);
    expect(actions).toContain('REFERRAL_APPLIED');
    expect(actions).toContain('REFERRAL_QUALIFIED');
  });
});
