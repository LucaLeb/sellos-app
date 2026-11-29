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
      'test_access_secret_at_least_64_characters_long_for_loyalty_e2e_01',
    JWT_REFRESH_SECRET:
      'test_refresh_secret_at_least_64_characters_long_for_loyalty_e2e_02',
    JWT_ACCESS_TTL: '15m',
    JWT_REFRESH_TTL: '30d',
    OTP_PROVIDER: 'mock',
    OTP_TTL_SECONDS: '300',
    OTP_MAX_ATTEMPTS: '5',
    QR_SIGNING_SECRET:
      'test_qr_signing_secret_at_least_64_characters_long_for_loyalty_e2e_03',
    QR_TTL_SECONDS: '60',
    THROTTLE_TTL_MS: '60000',
    THROTTLE_LIMIT: '1000',
  };
}

async function createLoyaltyTestApp(): Promise<{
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

describe('Etapa 4 - Fidelización', () => {
  const suffix = randomUUID().slice(0, 8);
  const tracked = {
    userIds: new Set<string>(),
    tenantIds: new Set<string>(),
  };

  let setup: Awaited<ReturnType<typeof createLoyaltyTestApp>>;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let prisma: PrismaService;
  let jwtService: JwtService;
  let jwtSecret: string;

  let tenantAId: string;
  let tenantBId: string;
  let ownerAId: string;
  let employeeAId: string;
  let ownerBId: string;
  let consumer1Id: string;
  let consumer2Id: string;
  let branchAId: string;
  let branchBId: string;
  let stampProgramId: string;
  let pointsProgramId: string;
  let stampRewardId: string;
  let pointRewardId: string;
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

  async function seedUser(fullName: string): Promise<string> {
    const user = await prisma.user.create({
      data: {
        email: `loyalty-${fullName}-${suffix}-${randomUUID().slice(0, 6)}@test.local`,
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
        slug: `loyalty-${suffix}-${randomUUID().slice(0, 8)}`,
        status: TenantStatus.ACTIVE,
      },
      select: { id: true },
    });
    tracked.tenantIds.add(tenant.id);
    return tenant.id;
  }

  async function seedBranch(tenantId: string, name: string): Promise<string> {
    const branch = await prisma.branch.create({
      data: {
        tenantId,
        name,
        addressLine: 'Calle Loyalty 123',
        status: BranchStatus.ACTIVE,
      },
      select: { id: true },
    });
    return branch.id;
  }

  beforeAll(async () => {
    setup = await createLoyaltyTestApp();
    server = setup.app.getHttpServer();
    prisma = setup.prisma;
    jwtService = setup.app.get(JwtService);
    jwtSecret = setup.app.get(AppConfigService).jwtAccessSecret;

    tenantAId = await seedTenant('Comercio Fidelización A');
    tenantBId = await seedTenant('Comercio Fidelización B');
    branchAId = await seedBranch(tenantAId, 'Sucursal Loyalty A');
    branchBId = await seedBranch(tenantBId, 'Sucursal Loyalty B');

    ownerAId = await seedUser('owner-loyalty-a');
    employeeAId = await seedUser('employee-loyalty-a');
    ownerBId = await seedUser('owner-loyalty-b');
    consumer1Id = await seedUser('consumer-loyalty-1');
    consumer2Id = await seedUser('consumer-loyalty-2');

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

    const stampProgram = await prisma.loyaltyProgram.create({
      data: {
        tenantId: tenantAId,
        name: 'Tarjeta 5 sellos E2E',
        type: LoyaltyProgramType.STAMPS,
        status: LoyaltyProgramStatus.ACTIVE,
        stampsRequired: 5,
      },
      select: { id: true },
    });
    stampProgramId = stampProgram.id;

    const pointsProgram = await prisma.loyaltyProgram.create({
      data: {
        tenantId: tenantAId,
        name: 'Puntos E2E',
        type: LoyaltyProgramType.POINTS,
        status: LoyaltyProgramStatus.ACTIVE,
        pointsPerUnit: new Prisma.Decimal('0.1'),
        minPurchaseAmount: new Prisma.Decimal('100.00'),
      },
      select: { id: true },
    });
    pointsProgramId = pointsProgram.id;

    const stampReward = await prisma.reward.create({
      data: {
        tenantId: tenantAId,
        programId: stampProgramId,
        name: 'Café gratis E2E',
        costStamps: 5,
        stock: 2,
      },
      select: { id: true },
    });
    stampRewardId = stampReward.id;

    const pointReward = await prisma.reward.create({
      data: {
        tenantId: tenantAId,
        programId: pointsProgramId,
        name: 'Descuento 100 puntos E2E',
        costPoints: 100,
        stock: null,
      },
      select: { id: true },
    });
    pointRewardId = pointReward.id;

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

  it('crea y valida programas de sellos/puntos y recompensas con permisos', async () => {
    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/programs`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({ name: 'No permitido', type: 'STAMPS', stampsRequired: 5 })
      .expect(403);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/programs`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Sellos sin meta', type: 'STAMPS' })
      .expect(400);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/programs`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Puntos sin tasa', type: 'POINTS' })
      .expect(400);

    const created = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/programs`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({
        name: 'Tarjeta CRUD E2E',
        type: 'STAMPS',
        stampsRequired: 3,
        description: 'Programa de prueba',
      })
      .expect(201);
    expect(created.body.stampsRequired).toBe(3);
    expect(created.body.pointsPerUnit).toBeNull();

    const updated = await request(server)
      .patch(`/api/v1/tenants/${tenantAId}/loyalty/programs/${created.body.id}`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ status: 'INACTIVE', stampsRequired: 4 })
      .expect(200);
    expect(updated.body.status).toBe('INACTIVE');
    expect(updated.body.stampsRequired).toBe(4);

    const reward = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/programs/${created.body.id}/rewards`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Premio CRUD E2E', costStamps: 4, stock: 1 })
      .expect(201);
    expect(reward.body.costStamps).toBe(4);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/programs/${created.body.id}/rewards`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Premio inválido', costPoints: 10 })
      .expect(400);

    const listed = await request(server)
      .get(`/api/v1/tenants/${tenantAId}/loyalty/programs`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .expect(200);
    expect(listed.body.length).toBeGreaterThanOrEqual(3);
  });

  it('acredita sellos con idempotencia y audita el movimiento', async () => {
    const key = randomUUID();
    const first = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/earn`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        programId: stampProgramId,
        userId: consumer1Id,
        branchId: branchAId,
        quantity: 5,
        idempotencyKey: key,
      })
      .expect(200);

    expect(first.body.account.stampsBalance).toBe(5);
    expect(first.body.rewardAvailable).toBe(true);
    expect(first.body.transaction.type).toBe('STAMP_EARN');

    const replay = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/earn`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        programId: stampProgramId,
        userId: consumer1Id,
        branchId: branchAId,
        quantity: 5,
        idempotencyKey: key,
      })
      .expect(200);
    expect(replay.body.transaction.id).toBe(first.body.transaction.id);
    expect(replay.body.account.stampsBalance).toBe(5);

    const audits = await prisma.auditLog.count({
      where: { tenantId: tenantAId, action: 'LOYALTY_STAMP_EARNED' },
    });
    expect(audits).toBe(1);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/earn`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        programId: stampProgramId,
        userId: consumer1Id,
        branchId: branchBId,
        quantity: 1,
        idempotencyKey: randomUUID(),
      })
      .expect(400);
  });

  it('calcula puntos por importe, exige mínimo y respeta idempotencia', async () => {
    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/earn`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        programId: pointsProgramId,
        userId: consumer2Id,
        branchId: branchAId,
        purchaseAmount: 50,
        idempotencyKey: randomUUID(),
      })
      .expect(400);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/earn`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        programId: pointsProgramId,
        userId: consumer2Id,
        branchId: branchAId,
        idempotencyKey: randomUUID(),
      })
      .expect(400);

    const key = randomUUID();
    const earned = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/earn`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        programId: pointsProgramId,
        userId: consumer2Id,
        branchId: branchAId,
        purchaseAmount: 1250.5,
        idempotencyKey: key,
      })
      .expect(200);

    expect(earned.body.transaction.pointsDelta).toBe(125);
    expect(earned.body.account.pointsBalance).toBe(125);
    expect(earned.body.transaction.purchaseAmount).toBe(1250.5);

    const replay = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/earn`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        programId: pointsProgramId,
        userId: consumer2Id,
        branchId: branchAId,
        purchaseAmount: 1250.5,
        idempotencyKey: key,
      })
      .expect(200);
    expect(replay.body.account.pointsBalance).toBe(125);
  });

  it('canjea recompensas de sellos con control de saldo, stock e idempotencia', async () => {
    const key = randomUUID();
    const redeemed = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/redeem`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        programId: stampProgramId,
        userId: consumer1Id,
        rewardId: stampRewardId,
        branchId: branchAId,
        idempotencyKey: key,
      })
      .expect(200);

    expect(redeemed.body.account.stampsBalance).toBe(0);
    expect(redeemed.body.transaction.stampsDelta).toBe(-5);
    expect(redeemed.body.reward.id).toBe(stampRewardId);

    const replay = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/redeem`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        programId: stampProgramId,
        userId: consumer1Id,
        rewardId: stampRewardId,
        branchId: branchAId,
        idempotencyKey: key,
      })
      .expect(200);
    expect(replay.body.transaction.id).toBe(redeemed.body.transaction.id);
    expect(replay.body.account.stampsBalance).toBe(0);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/redeem`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        programId: stampProgramId,
        userId: consumer1Id,
        rewardId: stampRewardId,
        branchId: branchAId,
        idempotencyKey: randomUUID(),
      })
      .expect(409);

    const rewardAfter = await prisma.reward.findUniqueOrThrow({
      where: { id: stampRewardId },
      select: { stock: true },
    });
    expect(rewardAfter.stock).toBe(1);
  });

  it('canjea puntos y bloquea canje sin saldo suficiente', async () => {
    const redeemed = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/redeem`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        programId: pointsProgramId,
        userId: consumer2Id,
        rewardId: pointRewardId,
        branchId: branchAId,
        idempotencyKey: randomUUID(),
      })
      .expect(200);
    expect(redeemed.body.account.pointsBalance).toBe(25);
    expect(redeemed.body.transaction.pointsDelta).toBe(-100);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/redeem`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({
        programId: pointsProgramId,
        userId: consumer2Id,
        rewardId: pointRewardId,
        branchId: branchAId,
        idempotencyKey: randomUUID(),
      })
      .expect(409);
  });

  it('devuelve tarjetas e historial solo al consumidor autenticado', async () => {
    const accounts = await request(server)
      .get('/api/v1/consumer/loyalty/accounts')
      .set('Authorization', `Bearer ${tokenConsumer1}`)
      .expect(200);
    expect(accounts.body.length).toBe(1);
    expect(accounts.body[0].program.id).toBe(stampProgramId);
    expect(accounts.body[0].account.stampsBalance).toBe(0);
    expect(accounts.body[0].rewards[0].id).toBe(stampRewardId);

    const history = await request(server)
      .get('/api/v1/consumer/loyalty/transactions')
      .set('Authorization', `Bearer ${tokenConsumer1}`)
      .expect(200);
    const types = history.body.map((t: { type: string }) => t.type);
    expect(types).toContain('STAMP_EARN');
    expect(types).toContain('REWARD_REDEEM');

    const accounts2 = await request(server)
      .get('/api/v1/consumer/loyalty/accounts')
      .set('Authorization', `Bearer ${tokenConsumer2}`)
      .expect(200);
    expect(accounts2.body[0].program.id).toBe(pointsProgramId);
  });

  it('respeta aislamiento entre comercios y permisos de lectura de clientes', async () => {
    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/earn`)
      .set('Authorization', `Bearer ${tokenOwnerB}`)
      .send({
        programId: stampProgramId,
        userId: consumer1Id,
        branchId: branchAId,
        quantity: 1,
        idempotencyKey: randomUUID(),
      })
      .expect(403);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/loyalty/earn`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({
        programId: stampProgramId,
        userId: consumer1Id,
        branchId: branchAId,
        quantity: 1,
        idempotencyKey: randomUUID(),
      })
      .expect(200);

    await request(server)
      .get(`/api/v1/tenants/${tenantAId}/loyalty/customers`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .expect(403);

    const customers = await request(server)
      .get(`/api/v1/tenants/${tenantAId}/loyalty/customers`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .expect(200);
    expect(
      customers.body.some(
        (item: { account: { userId: string } }) =>
          item.account.userId === consumer1Id,
      ),
    ).toBe(true);

    const customer = await request(server)
      .get(`/api/v1/tenants/${tenantAId}/loyalty/customers/${consumer1Id}`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .expect(200);
    expect(customer.body.programs.length).toBeGreaterThanOrEqual(2);
  });
});
