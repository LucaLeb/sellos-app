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
  PromotionStatus,
  PromotionType,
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
      'test_access_secret_at_least_64_characters_long_for_etapa67_e2e_01',
    JWT_REFRESH_SECRET:
      'test_refresh_secret_at_least_64_characters_long_for_etapa67_e2e_02',
    JWT_ACCESS_TTL: '15m',
    JWT_REFRESH_TTL: '30d',
    OTP_PROVIDER: 'mock',
    OTP_TTL_SECONDS: '300',
    OTP_MAX_ATTEMPTS: '5',
    QR_SIGNING_SECRET:
      'test_qr_signing_secret_at_least_64_characters_long_for_etapa67_e2e_03',
    QR_TTL_SECONDS: '60',
    THROTTLE_TTL_MS: '60000',
    THROTTLE_LIMIT: '1000',
  };
}

async function createEtapa67TestApp(): Promise<{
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

describe('Etapas 6 y 7 - Directorio público, planes y publicidad', () => {
  const suffix = randomUUID().slice(0, 8);
  const tracked = {
    userIds: new Set<string>(),
    tenantIds: new Set<string>(),
  };

  let setup: Awaited<ReturnType<typeof createEtapa67TestApp>>;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let prisma: PrismaService;
  let jwtService: JwtService;
  let jwtSecret: string;

  let categoryId: string;
  let tenantAId: string;
  let tenantBId: string;
  let tenantCId: string;
  let tenantDId: string;
  let tenantEId: string;
  let ownerAId: string;
  let employeeAId: string;
  let ownerBId: string;
  let ownerEId: string;
  let employeeEId: string;
  let platformAdminId: string;
  let initialPlanId: string;
  let tokenOwnerA: string;
  let tokenEmployeeA: string;
  let tokenOwnerB: string;
  let tokenOwnerE: string;
  let tokenEmployeeE: string;
  let tokenPlatform: string;
  let campaignAId: string;

  async function mintToken(userId: string, isPlatformAdmin = false): Promise<string> {
    return jwtService.signAsync(
      { sub: userId, sid: randomUUID(), jti: randomUUID(), isPlatformAdmin },
      { secret: jwtSecret, expiresIn: 900 },
    );
  }

  async function seedUser(name: string): Promise<string> {
    const user = await prisma.user.create({
      data: {
        email: `etapa67-${name}-${suffix}-${randomUUID().slice(0, 6)}@test.local`,
        fullName: name,
        status: UserStatus.ACTIVE,
      },
      select: { id: true },
    });
    tracked.userIds.add(user.id);
    return user.id;
  }

  async function seedTenant(
    name: string,
    slug: string,
    status: TenantStatus = TenantStatus.ACTIVE,
  ): Promise<string> {
    const tenant = await prisma.tenant.create({
      data: { name, slug: `${slug}-${suffix}`, status },
      select: { id: true },
    });
    tracked.tenantIds.add(tenant.id);
    return tenant.id;
  }

  async function seedProfile(
    tenantId: string,
    description: string,
    city = 'Caleta Olivia',
  ): Promise<void> {
    await prisma.merchantProfile.create({
      data: {
        tenantId,
        categoryId,
        description,
        addressLine: 'Av. San Martín 100',
        city,
        publicPhone: '+5492974000000',
      },
    });
  }

  async function seedBranch(
    tenantId: string,
    name: string,
    isPrimary = true,
  ): Promise<void> {
    await prisma.branch.create({
      data: {
        tenantId,
        name,
        addressLine: `Dirección ${name}`,
        city: 'Caleta Olivia',
        isPrimary,
        status: BranchStatus.ACTIVE,
        businessHours: {
          create: [
            {
              dayOfWeek: 1,
              opensAtMinutes: 540,
              closesAtMinutes: 1080,
              isClosed: false,
            },
          ],
        },
      },
    });
  }

  async function seedMembership(
    tenantId: string,
    userId: string,
    role: TenantRole,
  ): Promise<void> {
    await prisma.tenantMember.create({
      data: {
        tenantId,
        userId,
        role,
        status: TenantMemberStatus.ACTIVE,
      },
    });
  }

  beforeAll(async () => {
    setup = await createEtapa67TestApp();
    server = setup.app.getHttpServer();
    prisma = setup.prisma;
    jwtService = setup.app.get(JwtService);
    jwtSecret = setup.app.get(AppConfigService).jwtAccessSecret;

    const category = await prisma.tenantCategory.findFirstOrThrow({
      orderBy: { sortOrder: 'asc' },
      select: { id: true },
    });
    categoryId = category.id;

    tenantAId = await seedTenant('Zeta Publico', 'zeta-publico');
    tenantBId = await seedTenant('Alfa Publico', 'alfa-publico');
    tenantCId = await seedTenant('Suspendido Publico', 'suspendido-publico', TenantStatus.SUSPENDED);
    tenantDId = await seedTenant('Sin Perfil', 'sin-perfil');
    tenantEId = await seedTenant('Limites Publico', 'limites-publico');

    await seedProfile(tenantAId, 'Cafetería de especialidad');
    await seedProfile(tenantBId, 'Panadería artesanal');
    await seedProfile(tenantCId, 'Comercio suspendido');
    await seedBranch(tenantAId, 'Sucursal Centro', true);
    await seedBranch(tenantAId, 'Sucursal Norte', false);
    await seedBranch(tenantBId, 'Única', true);
    await seedBranch(tenantCId, 'Sucursal Suspendida', true);
    await seedBranch(tenantEId, 'Sucursal Límites', true);
    void tenantDId;

    ownerAId = await seedUser('owner-a');
    employeeAId = await seedUser('employee-a');
    ownerBId = await seedUser('owner-b');
    ownerEId = await seedUser('owner-e');
    employeeEId = await seedUser('employee-e');
    platformAdminId = await seedUser('platform-admin');
    await prisma.user.update({
      where: { id: platformAdminId },
      data: { isPlatformAdmin: true },
    });

    await seedMembership(tenantAId, ownerAId, TenantRole.OWNER);
    await seedMembership(tenantAId, employeeAId, TenantRole.EMPLOYEE);
    await seedMembership(tenantBId, ownerBId, TenantRole.OWNER);
    await seedMembership(tenantEId, ownerEId, TenantRole.OWNER);
    await seedMembership(tenantEId, employeeEId, TenantRole.EMPLOYEE);

    await prisma.promotion.createMany({
      data: [
        {
          tenantId: tenantAId,
          name: 'Cupón público 10%',
          type: PromotionType.PERCENTAGE,
          value: new Prisma.Decimal('10.00'),
          code: 'PUBLIC10',
          status: PromotionStatus.ACTIVE,
        },
        {
          tenantId: tenantAId,
          name: 'Promo vencida',
          type: PromotionType.FIXED_AMOUNT,
          value: new Prisma.Decimal('500.00'),
          code: 'VENCIDA',
          status: PromotionStatus.ACTIVE,
          endsAt: new Date(Date.now() - 86_400_000),
        },
        {
          tenantId: tenantAId,
          name: 'Promo inactiva',
          type: PromotionType.TWO_FOR_ONE,
          code: 'INACTIVA',
          status: PromotionStatus.INACTIVE,
        },
      ],
    });

    await prisma.loyaltyProgram.create({
      data: {
        tenantId: tenantEId,
        name: 'Programa Límites',
        type: LoyaltyProgramType.STAMPS,
        status: LoyaltyProgramStatus.ACTIVE,
        stampsRequired: 5,
      },
    });
    await prisma.promotion.create({
      data: {
        tenantId: tenantEId,
        name: 'Promo Límites',
        type: PromotionType.PERCENTAGE,
        value: new Prisma.Decimal('10.00'),
        code: 'LIMITE10',
        status: PromotionStatus.ACTIVE,
      },
    });

    const initialPlan = await prisma.plan.findUniqueOrThrow({
      where: { code: 'inicial' },
      select: { id: true },
    });
    initialPlanId = initialPlan.id;

    tokenOwnerA = await mintToken(ownerAId);
    tokenEmployeeA = await mintToken(employeeAId);
    tokenOwnerB = await mintToken(ownerBId);
    tokenOwnerE = await mintToken(ownerEId);
    tokenEmployeeE = await mintToken(employeeEId);
    tokenPlatform = await mintToken(platformAdminId, true);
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

  it('publica directorio, búsqueda, detalle y promociones solo de comercios activos', async () => {
    const categories = await request(server)
      .get('/api/v1/public/categories')
      .expect(200);
    const category = categories.body.find(
      (item: { id: string }) => item.id === categoryId,
    );
    expect(category.merchantCount).toBeGreaterThanOrEqual(2);

    const list = await request(server)
      .get('/api/v1/public/merchants')
      .query({ search: 'Publico' })
      .expect(200);
    expect(list.body.total).toBe(2);
    const names = list.body.items.map((item: { name: string }) => item.name);
    expect(names).toEqual(expect.arrayContaining(['Zeta Publico', 'Alfa Publico']));
    expect(names).not.toContain('Suspendido Publico');
    expect(names).not.toContain('Sin Perfil');

    const filtered = await request(server)
      .get('/api/v1/public/merchants')
      .query({ category: 'gastronomia' })
      .expect(200);
    expect(filtered.body.total).toBe(2);

    const detail = await request(server)
      .get('/api/v1/public/merchants/zeta-publico-' + suffix)
      .expect(200);
    expect(detail.body.branches).toHaveLength(2);
    expect(detail.body.branches[0].businessHours).toHaveLength(1);
    expect(detail.body.promotions).toHaveLength(1);
    expect(detail.body.promotions[0].code).toBe('PUBLIC10');

    await request(server)
      .get('/api/v1/public/merchants/suspendido-publico-' + suffix)
      .expect(404);

    const promotions = await request(server)
      .get('/api/v1/public/promotions')
      .query({ search: 'público' })
      .expect(200);
    expect(
      promotions.body.items.some(
        (promotion: { code: string }) => promotion.code === 'PUBLIC10',
      ),
    ).toBe(true);
    expect(
      promotions.body.items.some(
        (promotion: { code: string }) => promotion.code === 'VENCIDA',
      ),
    ).toBe(false);
  });

  it('muestra publicidad identificada, ordena destacados y registra impresiones/clics', async () => {
    const created = await request(server)
      .post('/api/v1/admin/ad-campaigns')
      .set('Authorization', `Bearer ${tokenPlatform}`)
      .send({
        tenantId: tenantAId,
        name: 'Destacado Explorar',
        placement: 'EXPLORE',
        status: 'ACTIVE',
      })
      .expect(201);
    campaignAId = created.body.id;

    const list = await request(server)
      .get('/api/v1/public/merchants')
      .query({ search: 'Publico' })
      .expect(200);
    expect(list.body.items[0].name).toBe('Zeta Publico');
    expect(list.body.items[0].sponsored).toBe(true);
    expect(list.body.items[0].sponsoredCampaignId).toBe(campaignAId);

    const campaign = await prisma.adCampaign.findUniqueOrThrow({
      where: { id: campaignAId },
      select: { impressions: true, clicks: true },
    });
    expect(campaign.impressions).toBeGreaterThanOrEqual(1);

    await request(server)
      .post(`/api/v1/public/ads/${campaignAId}/click`)
      .expect(200);
    const afterClick = await prisma.adCampaign.findUniqueOrThrow({
      where: { id: campaignAId },
      select: { clicks: true },
    });
    expect(afterClick.clicks).toBe(1);

    await request(server)
      .post(`/api/v1/public/ads/${randomUUID()}/click`)
      .expect(404);
  });

  it('gestiona planes y suscripciones desde superadmin y las expone al comercio', async () => {
    await request(server)
      .get('/api/v1/admin/plans')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .expect(403);

    const plans = await request(server)
      .get('/api/v1/admin/plans')
      .set('Authorization', `Bearer ${tokenPlatform}`)
      .expect(200);
    expect(plans.body.map((plan: { code: string }) => plan.code)).toEqual(
      expect.arrayContaining(['inicial', 'comercio', 'premium']),
    );

    const subscription = await request(server)
      .put(`/api/v1/admin/tenants/${tenantEId}/subscription`)
      .set('Authorization', `Bearer ${tokenPlatform}`)
      .send({
        planId: initialPlanId,
        status: 'ACTIVE',
        currentPeriodStart: new Date().toISOString(),
        currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      })
      .expect(200);
    expect(subscription.body.plan.code).toBe('inicial');
    expect(subscription.body.status).toBe('ACTIVE');

    const merchantView = await request(server)
      .get(`/api/v1/tenants/${tenantEId}/subscription`)
      .set('Authorization', `Bearer ${tokenOwnerE}`)
      .expect(200);
    expect(merchantView.body.plan.code).toBe('inicial');

    await request(server)
      .get(`/api/v1/tenants/${tenantEId}/subscription`)
      .set('Authorization', `Bearer ${tokenEmployeeE}`)
      .expect(403);

    const listed = await request(server)
      .get('/api/v1/admin/subscriptions')
      .set('Authorization', `Bearer ${tokenPlatform}`)
      .expect(200);
    const tenantItem = listed.body.items.find(
      (item: { tenantId: string }) => item.tenantId === tenantEId,
    );
    expect(tenantItem.subscription.plan.code).toBe('inicial');
  });

  it('aplica límites del plan a sucursales, empleados, programas y promociones', async () => {
    await request(server)
      .post(`/api/v1/tenants/${tenantEId}/branches`)
      .set('Authorization', `Bearer ${tokenOwnerE}`)
      .send({ name: 'Extra', addressLine: 'Calle 999' })
      .expect(403);

    await request(server)
      .post(`/api/v1/tenants/${tenantEId}/members`)
      .set('Authorization', `Bearer ${tokenOwnerE}`)
      .send({
        email: `extra-${suffix}@test.local`,
        role: 'EMPLOYEE',
        password: 'ExtraPass!123',
      })
      .expect(403);

    await request(server)
      .post(`/api/v1/tenants/${tenantEId}/loyalty/programs`)
      .set('Authorization', `Bearer ${tokenOwnerE}`)
      .send({ name: 'Extra Program', type: 'STAMPS', stampsRequired: 5 })
      .expect(403);

    await request(server)
      .post(`/api/v1/tenants/${tenantEId}/promotions`)
      .set('Authorization', `Bearer ${tokenOwnerE}`)
      .send({ name: 'Extra Promo', type: 'PERCENTAGE', value: 5 })
      .expect(403);
  });

  it('deja de aplicar límites cuando la suscripción no está operativa', async () => {
    await request(server)
      .put(`/api/v1/admin/tenants/${tenantEId}/subscription`)
      .set('Authorization', `Bearer ${tokenPlatform}`)
      .send({ planId: initialPlanId, status: 'CANCELLED' })
      .expect(200);

    await request(server)
      .post(`/api/v1/tenants/${tenantEId}/branches`)
      .set('Authorization', `Bearer ${tokenOwnerE}`)
      .send({ name: 'Extra sin límite', addressLine: 'Calle 1000' })
      .expect(201);
  });

  it('permite al superadmin administrar campañas y al comercio ver sus métricas', async () => {
    await request(server)
      .post('/api/v1/admin/ad-campaigns')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ tenantId: tenantBId, name: 'No permitido', placement: 'HOME' })
      .expect(403);

    const created = await request(server)
      .post('/api/v1/admin/ad-campaigns')
      .set('Authorization', `Bearer ${tokenPlatform}`)
      .send({
        tenantId: tenantBId,
        name: 'Destacado Inicio',
        placement: 'HOME',
        status: 'ACTIVE',
      })
      .expect(201);

    const merchantList = await request(server)
      .get(`/api/v1/tenants/${tenantBId}/ad-campaigns`)
      .set('Authorization', `Bearer ${tokenOwnerB}`)
      .expect(200);
    expect(merchantList.body.some((c: { id: string }) => c.id === created.body.id)).toBe(true);

    await request(server)
      .get(`/api/v1/tenants/${tenantAId}/ad-campaigns`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .expect(403);

    const updated = await request(server)
      .patch(`/api/v1/admin/ad-campaigns/${created.body.id}`)
      .set('Authorization', `Bearer ${tokenPlatform}`)
      .send({ status: 'INACTIVE' })
      .expect(200);
    expect(updated.body.status).toBe('INACTIVE');

    const adminList = await request(server)
      .get('/api/v1/admin/ad-campaigns')
      .set('Authorization', `Bearer ${tokenPlatform}`)
      .expect(200);
    expect(adminList.body.some((c: { id: string }) => c.id === campaignAId)).toBe(true);
  });
});
