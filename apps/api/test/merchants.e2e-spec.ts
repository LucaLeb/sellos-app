import { randomUUID } from 'node:crypto';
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
      'test_access_secret_at_least_64_characters_long_for_merchants_e2e_01',
    JWT_REFRESH_SECRET:
      'test_refresh_secret_at_least_64_characters_long_for_merchants_e2e_02',
    JWT_ACCESS_TTL: '15m',
    JWT_REFRESH_TTL: '30d',
    OTP_PROVIDER: 'mock',
    OTP_TTL_SECONDS: '300',
    OTP_MAX_ATTEMPTS: '5',
    QR_SIGNING_SECRET:
      'test_qr_signing_secret_at_least_64_characters_long_for_merchants_e2e_03',
    QR_TTL_SECONDS: '60',
    THROTTLE_TTL_MS: '60000',
    THROTTLE_LIMIT: '1000',
  };
}

async function createMerchantsTestApp(): Promise<{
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

    const prisma = app.get(PrismaService);
    return { app, prisma, restoreEnv };
  } catch (error) {
    restoreEnv();
    throw error;
  }
}

describe('Etapa 2 - Comercios (perfil, sucursales, equipo y superadmin)', () => {
  const suffix = randomUUID().slice(0, 8);
  const tracked = {
    userIds: new Set<string>(),
    tenantIds: new Set<string>(),
    categoryIds: new Set<string>(),
  };

  let setup: Awaited<ReturnType<typeof createMerchantsTestApp>>;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let prisma: PrismaService;
  let jwtService: JwtService;
  let jwtSecret: string;

  let tenantAId: string;
  let tenantBId: string;
  let ownerAId: string;
  let adminAId: string;
  let managerAId: string;
  let employeeAId: string;
  let ownerBId: string;
  let platformAdminId: string;
  let consumerId: string;
  let tokenOwnerA: string;
  let tokenAdminA: string;
  let tokenManagerA: string;
  let tokenEmployeeA: string;
  let tokenOwnerB: string;
  let tokenPlatform: string;
  let tokenConsumer: string;
  let categoryId: string;

  async function mintToken(userId: string, isPlatformAdmin = false): Promise<string> {
    return jwtService.signAsync(
      {
        sub: userId,
        sid: randomUUID(),
        jti: randomUUID(),
        isPlatformAdmin,
      },
      { secret: jwtSecret, expiresIn: 900 },
    );
  }

  async function seedUser(fullName: string): Promise<string> {
    const user = await prisma.user.create({
      data: {
        email: `merchants-${fullName}-${suffix}-${randomUUID().slice(0, 6)}@test.local`,
        fullName,
        status: UserStatus.ACTIVE,
      },
      select: { id: true },
    });
    tracked.userIds.add(user.id);
    return user.id;
  }

  async function seedTenant(
    name: string,
    status: TenantStatus = TenantStatus.ACTIVE,
  ): Promise<string> {
    const tenant = await prisma.tenant.create({
      data: {
        name,
        slug: `merchants-${suffix}-${randomUUID().slice(0, 8)}`,
        status,
      },
      select: { id: true },
    });
    tracked.tenantIds.add(tenant.id);
    return tenant.id;
  }

  async function addMembership(
    tenantId: string,
    userId: string,
    role: TenantRole,
    status: TenantMemberStatus = TenantMemberStatus.ACTIVE,
  ): Promise<void> {
    await prisma.tenantMember.create({
      data: { tenantId, userId, role, status },
    });
  }

  beforeAll(async () => {
    setup = await createMerchantsTestApp();
    server = setup.app.getHttpServer();
    prisma = setup.prisma;
    jwtService = setup.app.get(JwtService);
    jwtSecret = setup.app.get(AppConfigService).jwtAccessSecret;

    const category = await prisma.tenantCategory.findFirst({
      orderBy: { sortOrder: 'asc' },
      select: { id: true },
    });
    if (!category) {
      throw new Error('Seed categories missing; run prisma migrate deploy');
    }
    categoryId = category.id;
    tracked.categoryIds.add(category.id);

    tenantAId = await seedTenant('Comercio A');
    tenantBId = await seedTenant('Comercio B');

    ownerAId = await seedUser('owner-a');
    adminAId = await seedUser('admin-a');
    managerAId = await seedUser('manager-a');
    employeeAId = await seedUser('employee-a');
    ownerBId = await seedUser('owner-b');
    platformAdminId = await seedUser('platform-admin');
    consumerId = await seedUser('consumer');

    await prisma.user.update({
      where: { id: platformAdminId },
      data: { isPlatformAdmin: true },
    });

    await addMembership(tenantAId, ownerAId, TenantRole.OWNER);
    await addMembership(tenantAId, adminAId, TenantRole.ADMIN);
    await addMembership(tenantAId, managerAId, TenantRole.MANAGER);
    await addMembership(tenantAId, employeeAId, TenantRole.EMPLOYEE);
    await addMembership(tenantBId, ownerBId, TenantRole.OWNER);

    tokenOwnerA = await mintToken(ownerAId);
    tokenAdminA = await mintToken(adminAId);
    tokenManagerA = await mintToken(managerAId);
    tokenEmployeeA = await mintToken(employeeAId);
    tokenOwnerB = await mintToken(ownerBId);
    tokenPlatform = await mintToken(platformAdminId, true);
    tokenConsumer = await mintToken(consumerId);
  });

  afterAll(async () => {
    try {
      const tenantIds = [...tracked.tenantIds];
      const userIds = [...tracked.userIds];
      if (tenantIds.length > 0 || userIds.length > 0) {
        await prisma.auditLog.deleteMany({
          where: {
            OR: [
              ...(tenantIds.length > 0
                ? [{ tenantId: { in: tenantIds } }]
                : []),
              ...(userIds.length > 0
                ? [{ actorUserId: { in: userIds } }]
                : []),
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

  it('lista categorías solo con autenticación', async () => {
    await request(server).get('/api/v1/tenant-categories').expect(401);

    const res = await request(server)
      .get('/api/v1/tenant-categories')
      .set('Authorization', `Bearer ${tokenConsumer}`)
      .expect(200);

    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThanOrEqual(5);
    expect(res.body[0]).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        slug: expect.any(String),
        name: expect.any(String),
      }),
    );
  });

  it('permite leer perfil a cualquier miembro activo y editar solo a OWNER/ADMIN', async () => {
    const employeeRead = await request(server)
      .get(`/api/v1/tenants/${tenantAId}/profile`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .expect(200);
    expect(employeeRead.body.tenant.id).toBe(tenantAId);
    expect(employeeRead.body.profile).toBeNull();

    await request(server)
      .put(`/api/v1/tenants/${tenantAId}/profile`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .send({ description: 'No autorizado' })
      .expect(403);

    await request(server)
      .put(`/api/v1/tenants/${tenantAId}/profile`)
      .set('Authorization', `Bearer ${tokenManagerA}`)
      .send({ description: 'No autorizado' })
      .expect(403);

    const updated = await request(server)
      .put(`/api/v1/tenants/${tenantAId}/profile`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({
        name: 'Comercio A Renombrado',
        categoryId,
        description: 'Cafetería de especialidad',
        publicPhone: '+5492974000000',
        website: 'https://comercio-a.test',
        city: 'Caleta Olivia',
        province: 'Santa Cruz',
      })
      .expect(200);

    expect(updated.body.tenant.name).toBe('Comercio A Renombrado');
    expect(updated.body.profile.description).toBe('Cafetería de especialidad');
    expect(updated.body.category.id).toBe(categoryId);

    await request(server)
      .put(`/api/v1/tenants/${tenantAId}/profile`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ categoryId: randomUUID() })
      .expect(400);

    await request(server)
      .put(`/api/v1/tenants/${tenantAId}/profile`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ website: 'no-es-url' })
      .expect(400);

    await request(server)
      .get(`/api/v1/tenants/${tenantBId}/profile`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .expect(403);
  });

  it('gestiona sucursales con horarios, sucursal principal única y baja lógica, respetando el tenant', async () => {
    const branchA = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/branches`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({
        name: 'Sucursal Centro',
        addressLine: 'Av. San Martín 123',
        city: 'Caleta Olivia',
        province: 'Santa Cruz',
        isPrimary: true,
        businessHours: [
          { dayOfWeek: 1, opensAtMinutes: 540, closesAtMinutes: 1080, isClosed: false },
          { dayOfWeek: 2, opensAtMinutes: 0, closesAtMinutes: 0, isClosed: true },
        ],
      })
      .expect(201);

    expect(branchA.body.isPrimary).toBe(true);
    expect(branchA.body.businessHours).toHaveLength(2);

    const branchB = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/branches`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({
        name: 'Sucursal Norte',
        addressLine: 'Ruta 3 Km 5',
        isPrimary: true,
      })
      .expect(201);

    const list = await request(server)
      .get(`/api/v1/tenants/${tenantAId}/branches`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .expect(200);

    const centro = list.body.find((b: { id: string }) => b.id === branchA.body.id);
    expect(centro.isPrimary).toBe(false);
    expect(branchB.body.isPrimary).toBe(true);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/branches`)
      .set('Authorization', `Bearer ${tokenManagerA}`)
      .send({ name: 'No permitido', addressLine: 'X' })
      .expect(403);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/branches`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({
        name: 'Horario inválido',
        addressLine: 'X',
        businessHours: [
          { dayOfWeek: 1, opensAtMinutes: 1080, closesAtMinutes: 540, isClosed: false },
        ],
      })
      .expect(400);

    const updated = await request(server)
      .patch(`/api/v1/tenants/${tenantAId}/branches/${branchA.body.id}`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Sucursal Centro Renombrada', status: BranchStatus.ACTIVE })
      .expect(200);
    expect(updated.body.name).toBe('Sucursal Centro Renombrada');

    await request(server)
      .patch(`/api/v1/tenants/${tenantAId}/branches/${branchA.body.id}`)
      .set('Authorization', `Bearer ${tokenOwnerB}`)
      .send({ name: 'Ataque' })
      .expect(403);

    await request(server)
      .patch(`/api/v1/tenants/${tenantBId}/branches/${branchA.body.id}`)
      .set('Authorization', `Bearer ${tokenOwnerB}`)
      .send({ name: 'Ataque' })
      .expect(404);

    const deactivated = await request(server)
      .delete(`/api/v1/tenants/${tenantAId}/branches/${branchA.body.id}`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .expect(200);
    expect(deactivated.body.status).toBe(BranchStatus.INACTIVE);
  });

  it('administra miembros con jerarquía de roles, suspensión y bloqueo de auto-modificación', async () => {
    await request(server)
      .get(`/api/v1/tenants/${tenantAId}/members`)
      .set('Authorization', `Bearer ${tokenEmployeeA}`)
      .expect(403);

    await request(server)
      .get(`/api/v1/tenants/${tenantAId}/members`)
      .set('Authorization', `Bearer ${tokenManagerA}`)
      .expect(200);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/members`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({
        email: `admin-escalation-${suffix}@test.local`,
        role: 'ADMIN',
        password: 'EmployeePass!123',
      })
      .expect(403);

    const createdEmp = await request(server)
      .post(`/api/v1/tenants/${tenantAId}/members`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({
        email: `nuevo-empleado-${suffix}@test.local`,
        fullName: 'Nuevo Empleado',
        role: 'EMPLOYEE',
        password: 'EmployeePass!123',
      })
      .expect(201);

    const createdEmpId = createdEmp.body.id as string;
    const createdEmpUserId = createdEmp.body.userId as string;
    tracked.userIds.add(createdEmpUserId);
    expect(createdEmp.body.user.passwordHash).toBeUndefined();
    expect(createdEmp.body.role).toBe('EMPLOYEE');

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/members`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({
        email: `nuevo-empleado-${suffix}@test.local`,
        role: 'EMPLOYEE',
        password: 'EmployeePass!123',
      })
      .expect(409);

    await request(server)
      .post(`/api/v1/tenants/${tenantAId}/members`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({
        email: `sin-password-${suffix}@test.local`,
        role: 'EMPLOYEE',
      })
      .expect(400);

    await request(server)
      .patch(`/api/v1/tenants/${tenantAId}/members/${createdEmpId}`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({ role: 'ADMIN' })
      .expect(403);

    await request(server)
      .patch(`/api/v1/tenants/${tenantAId}/members/${createdEmpId}`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({ role: 'MANAGER' })
      .expect(200);

    await request(server)
      .patch(`/api/v1/tenants/${tenantAId}/members/${createdEmpId}`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({ status: TenantMemberStatus.SUSPENDED })
      .expect(200);

    const suspendedToken = await mintToken(createdEmpUserId);
    await request(server)
      .get(`/api/v1/tenants/${tenantAId}/profile`)
      .set('Authorization', `Bearer ${suspendedToken}`)
      .expect(403);

    const ownerMembership = await prisma.tenantMember.findFirstOrThrow({
      where: { tenantId: tenantAId, userId: ownerAId },
      select: { id: true },
    });
    await request(server)
      .patch(`/api/v1/tenants/${tenantAId}/members/${ownerMembership.id}`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ role: 'ADMIN' })
      .expect(400);

    await request(server)
      .patch(`/api/v1/tenants/${tenantAId}/members/${ownerMembership.id}`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .send({ status: TenantMemberStatus.SUSPENDED })
      .expect(403);
  });

  it('permite el alta autoservicio PENDING y exige aprobación de plataforma', async () => {
    const before = await request(server)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tokenConsumer}`)
      .expect(200);
    expect(before.body.memberships).toEqual([]);

    const registration = await request(server)
      .post('/api/v1/tenants')
      .set('Authorization', `Bearer ${tokenConsumer}`)
      .send({
        name: `Comercio Autoservicio ${suffix}`,
        description: 'Alta pendiente de aprobación',
        categoryId,
      })
      .expect(201);

    const newTenantId = registration.body.tenant.id as string;
    const newMembershipId = registration.body.membershipId as string;
    tracked.tenantIds.add(newTenantId);
    expect(registration.body.tenant.status).toBe(TenantStatus.PENDING);
    expect(registration.body.role).toBe('OWNER');
    expect(newMembershipId).toBeTruthy();

    const meAfter = await request(server)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tokenConsumer}`)
      .expect(200);
    expect(meAfter.body.memberships[0]).toEqual(
      expect.objectContaining({
        tenantId: newTenantId,
        tenantStatus: TenantStatus.PENDING,
        role: 'OWNER',
        status: 'ACTIVE',
      }),
    );

    await request(server)
      .get(`/api/v1/tenants/${newTenantId}/profile`)
      .set('Authorization', `Bearer ${tokenConsumer}`)
      .expect(403);

    const listed = await request(server)
      .get('/api/v1/admin/tenants')
      .query({ search: `Comercio Autoservicio ${suffix}` })
      .set('Authorization', `Bearer ${tokenPlatform}`)
      .expect(200);
    expect(
      listed.body.items.some(
        (item: { id: string; status: string }) =>
          item.id === newTenantId && item.status === TenantStatus.PENDING,
      ),
    ).toBe(true);

    await request(server)
      .patch(`/api/v1/admin/tenants/${newTenantId}/status`)
      .set('Authorization', `Bearer ${tokenPlatform}`)
      .send({ status: TenantStatus.ACTIVE })
      .expect(200);

    await request(server)
      .get(`/api/v1/tenants/${newTenantId}/profile`)
      .set('Authorization', `Bearer ${tokenConsumer}`)
      .expect(200);

    const afterApprove = await request(server)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tokenConsumer}`)
      .expect(200);
    expect(afterApprove.body.memberships[0].tenantStatus).toBe(
      TenantStatus.ACTIVE,
    );
  });

  it('restringe la superadministración a platform admins y audita altas y cambios de estado', async () => {
    await request(server)
      .get('/api/v1/admin/tenants')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .expect(403);

    await request(server)
      .post('/api/v1/admin/tenants')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'No permitido' })
      .expect(403);

    const ownerEmail = `platform-owner-${suffix}@test.local`;
    const created = await request(server)
      .post('/api/v1/admin/tenants')
      .set('Authorization', `Bearer ${tokenPlatform}`)
      .send({
        name: `Comercio Plataforma ${suffix}`,
        status: TenantStatus.ACTIVE,
        categoryId,
        ownerEmail,
        ownerFullName: 'Owner de Plataforma',
        ownerPassword: 'PlatformOwner!123',
      })
      .expect(201);

    const createdTenantId = created.body.id as string;
    tracked.tenantIds.add(createdTenantId);
    expect(created.body.counts.members).toBe(1);
    expect(created.body.category.id).toBe(categoryId);

    const createdOwner = await prisma.user.findUniqueOrThrow({
      where: { email: ownerEmail },
      select: { id: true },
    });
    tracked.userIds.add(createdOwner.id);
    const createdOwnerToken = await mintToken(createdOwner.id);
    await request(server)
      .get(`/api/v1/tenants/${createdTenantId}/profile`)
      .set('Authorization', `Bearer ${createdOwnerToken}`)
      .expect(200);

    const suspended = await request(server)
      .patch(`/api/v1/admin/tenants/${tenantAId}/status`)
      .set('Authorization', `Bearer ${tokenPlatform}`)
      .send({ status: TenantStatus.SUSPENDED, reason: 'E2E suspension' })
      .expect(200);
    expect(suspended.body.status).toBe(TenantStatus.SUSPENDED);

    await request(server)
      .get(`/api/v1/tenants/${tenantAId}/profile`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .expect(403);

    await request(server)
      .patch(`/api/v1/admin/tenants/${tenantAId}/status`)
      .set('Authorization', `Bearer ${tokenPlatform}`)
      .send({ status: TenantStatus.ACTIVE })
      .expect(200);

    await request(server)
      .get(`/api/v1/tenants/${tenantAId}/profile`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .expect(200);

    const audits = await prisma.auditLog.findMany({
      where: { tenantId: { in: [tenantAId, createdTenantId] } },
      select: { action: true, metadata: true },
    });
    const actions = audits.map((a) => a.action);
    expect(actions).toContain('TENANT_CREATED');
    expect(actions).toContain('TENANT_STATUS_CHANGED');
    expect(actions).toContain('MERCHANT_PROFILE_UPDATED');

    const serialized = JSON.stringify(audits);
    expect(serialized).not.toContain('PlatformOwner!123');
    expect(serialized).not.toContain('EmployeePass!123');
  });
});
