import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseEnv } from 'node:util';
import {
  Body,
  Controller,
  type INestApplication,
  type ModuleMetadata,
  Post,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsInt, IsNotEmpty, IsString, Min } from 'class-validator';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { AppConfigService } from '../src/core/config/app-config.service';
import { PrismaService } from '../src/core/prisma/prisma.service';

class TestValidationDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsInt()
  @Min(1)
  count!: number;
}

@Controller('test-validation')
class TestValidationController {
  @Post()
  echo(@Body() dto: TestValidationDto) {
    return { ok: true, dto };
  }
}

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
    CORS_ORIGIN: 'http://localhost:5173,https://app.example.com',
    DATABASE_URL: 'mysql://testuser:testpass@127.0.0.1:3306/sellos_app',
    JWT_ACCESS_SECRET:
      'test_access_secret_at_least_64_characters_long_for_e2e_verification_01',
    JWT_REFRESH_SECRET:
      'test_refresh_secret_at_least_64_characters_long_for_e2e_verification_02',
    JWT_ACCESS_TTL: '15m',
    JWT_REFRESH_TTL: '30d',
    OTP_PROVIDER: 'mock',
    OTP_TTL_SECONDS: '300',
    OTP_MAX_ATTEMPTS: '5',
    QR_SIGNING_SECRET:
      'test_qr_signing_secret_at_least_64_characters_long_for_e2e_verify_03',
    QR_TTL_SECONDS: '60',
    THROTTLE_TTL_MS: '60000',
    THROTTLE_LIMIT: '100',
    ...overrides,
  };
}

async function createConfiguredTestApp(
  envOverrides: Record<string, string>,
  extraMetadata: ModuleMetadata = {},
): Promise<{ app: INestApplication; restoreEnv: () => void }> {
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
      imports: [AppModule, ...(extraMetadata.imports ?? [])],
      controllers: [...(extraMetadata.controllers ?? [])],
      providers: [...(extraMetadata.providers ?? [])],
    }).compile();

    const app = moduleRef.createNestApplication();
    const config = app.get(AppConfigService);
    configureApp(app, config);
    app.enableShutdownHooks();
    await app.init();

    return { app, restoreEnv };
  } catch (error) {
    restoreEnv();
    throw error;
  }
}

describe('App Core (Supertest E2E)', () => {
  it('serves /api/v1/health/live (200) and /api/v1/health/ready (200) against real MySQL sellos_app with helmet headers', async () => {
    const realDatabaseUrl = readRealDatabaseUrlFromDotEnv();
    const { app, restoreEnv } = await createConfiguredTestApp({
      NODE_ENV: 'test',
      DATABASE_URL: realDatabaseUrl,
    });

    try {
      const server = app.getHttpServer();

      const liveRes = await request(server).get('/api/v1/health/live');
      expect(liveRes.status).toBe(200);
      expect(liveRes.body.status).toBe('ok');
      expect(Number.isNaN(Date.parse(liveRes.body.timestamp))).toBe(false);
      expect(liveRes.headers['x-content-type-options']).toBe('nosniff');
      expect(
        liveRes.headers['x-frame-options'] ??
          liveRes.headers['content-security-policy'],
      ).toBeDefined();

      const readyRes = await request(server).get('/api/v1/health/ready');
      expect(readyRes.status).toBe(200);
      expect(readyRes.body.status).toBe('ok');
      expect(readyRes.body.database).toBe('up');
      expect(Number.isNaN(Date.parse(readyRes.body.timestamp))).toBe(false);

      const prisma = app.get(PrismaService);
      const rows = await prisma.$queryRaw<Array<{ TABLE_NAME: string }>>`
        SELECT TABLE_NAME
        FROM INFORMATION_SCHEMA.TABLES
        WHERE TABLE_SCHEMA = DATABASE()
        ORDER BY TABLE_NAME
      `;
      const tableNames = rows.map((row) => row.TABLE_NAME);
      expect(tableNames).toEqual(
        expect.arrayContaining([
          '_prisma_migrations',
          'audit_logs',
          'consents',
          'otp_challenges',
          'tenant_members',
          'tenants',
          'user_sessions',
          'users',
        ]),
      );
    } finally {
      await app.close();
      restoreEnv();
    }
  });

  it('returns 503 on /api/v1/health/ready without leaking credentials when MySQL is unreachable', async () => {
    const secretCanary = 'SecretLeakCheck99';
    const userCanary = 'baduserCanary';
    const { app, restoreEnv } = await createConfiguredTestApp({
      NODE_ENV: 'test',
      DATABASE_URL: `mysql://${userCanary}:${secretCanary}@127.0.0.1:39999/sellos_app`,
    });

    try {
      const server = app.getHttpServer();

      const liveRes = await request(server).get('/api/v1/health/live');
      expect(liveRes.status).toBe(200);

      const readyRes = await request(server).get('/api/v1/health/ready');
      expect(readyRes.status).toBe(503);
      expect(readyRes.body.status).toBe('error');
      expect(readyRes.body.database).toBe('down');
      expect(Number.isNaN(Date.parse(readyRes.body.timestamp))).toBe(false);

      const serialized = JSON.stringify(readyRes.body);
      expect(serialized).not.toContain(secretCanary);
      expect(serialized).not.toContain(userCanary);
      expect(serialized).not.toContain('39999');
      expect(serialized).not.toContain('mysql://');
    } finally {
      await app.close();
      restoreEnv();
    }
  });

  it('enforces restricted CORS (allows no-origin & listed origins, blocks evil origins on GET and OPTIONS)', async () => {
    const { app, restoreEnv } = await createConfiguredTestApp({
      NODE_ENV: 'test',
      CORS_ORIGIN: 'http://localhost:5173,https://app.example.com',
    });

    try {
      const server = app.getHttpServer();

      const noOriginRes = await request(server).get('/api/v1/health/live');
      expect(noOriginRes.status).toBe(200);

      const allowed1 = await request(server)
        .get('/api/v1/health/live')
        .set('Origin', 'http://localhost:5173');
      expect(allowed1.status).toBe(200);
      expect(allowed1.headers['access-control-allow-origin']).toBe(
        'http://localhost:5173',
      );

      const allowed2 = await request(server)
        .get('/api/v1/health/live')
        .set('Origin', 'https://app.example.com');
      expect(allowed2.status).toBe(200);
      expect(allowed2.headers['access-control-allow-origin']).toBe(
        'https://app.example.com',
      );

      const evilGet = await request(server)
        .get('/api/v1/health/live')
        .set('Origin', 'https://evil-attacker.example');
      expect(evilGet.headers['access-control-allow-origin']).toBeUndefined();

      const evilOptions = await request(server)
        .options('/api/v1/health/live')
        .set('Origin', 'https://evil-attacker.example')
        .set('Access-Control-Request-Method', 'GET');
      expect(
        evilOptions.headers['access-control-allow-origin'],
      ).toBeUndefined();
    } finally {
      await app.close();
      restoreEnv();
    }
  });

  it('enforces global ValidationPipe (whitelist, forbidNonWhitelisted, strict types)', async () => {
    const { app, restoreEnv } = await createConfiguredTestApp(
      { NODE_ENV: 'test' },
      { controllers: [TestValidationController] },
    );

    try {
      const server = app.getHttpServer();

      const validRes = await request(server)
        .post('/api/v1/test-validation')
        .send({ name: 'alpha', count: 2 });
      expect(validRes.status).toBe(201);
      expect(validRes.body).toEqual({
        ok: true,
        dto: { name: 'alpha', count: 2 },
      });

      const extraPropRes = await request(server)
        .post('/api/v1/test-validation')
        .send({ name: 'alpha', count: 2, unexpectedField: 'hack' });
      expect(extraPropRes.status).toBe(400);

      const wrongTypeRes = await request(server)
        .post('/api/v1/test-validation')
        .send({ name: 123, count: '2' });
      expect(wrongTypeRes.status).toBe(400);

      const malformedJsonRes = await request(server)
        .post('/api/v1/test-validation')
        .set('Content-Type', 'application/json')
        .send('{"name": "broken"');
      expect(malformedJsonRes.status).toBe(400);
    } finally {
      await app.close();
      restoreEnv();
    }
  });

  it('enforces ThrottlerGuard rate limit returning 429 when exceeded', async () => {
    const { app, restoreEnv } = await createConfiguredTestApp({
      NODE_ENV: 'test',
      THROTTLE_LIMIT: '3',
      THROTTLE_TTL_MS: '60000',
    });

    try {
      const server = app.getHttpServer();

      for (let i = 0; i < 3; i += 1) {
        const res = await request(server).get('/api/v1/health/live');
        expect(res.status).toBe(200);
      }

      const throttledRes = await request(server).get('/api/v1/health/live');
      expect(throttledRes.status).toBe(429);
    } finally {
      await app.close();
      restoreEnv();
    }
  });

  it('enables Swagger /api/docs and /api/docs-json in development and returns 404 in production', async () => {
    const devSetup = await createConfiguredTestApp({
      NODE_ENV: 'development',
      OTP_PROVIDER: 'mock',
    });

    try {
      const server = devSetup.app.getHttpServer();

      const docsRes = await request(server).get('/api/docs').redirects(1);
      expect(docsRes.status).toBe(200);
      expect(docsRes.text.toLowerCase()).toContain('swagger');

      const docsJsonRes = await request(server).get('/api/docs-json');
      expect(docsJsonRes.status).toBe(200);
      expect(typeof docsJsonRes.body.openapi).toBe('string');
      expect(docsJsonRes.body.paths['/api/v1/health/live']).toBeDefined();
      expect(docsJsonRes.body.paths['/api/v1/health/ready']).toBeDefined();
      expect(
        docsJsonRes.body.components?.securitySchemes?.bearer,
      ).toBeDefined();
    } finally {
      await devSetup.app.close();
      devSetup.restoreEnv();
    }

    const prodSetup = await createConfiguredTestApp({
      NODE_ENV: 'production',
      OTP_PROVIDER: 'disabled',
      CORS_ORIGIN: 'https://app.example.com',
    });

    try {
      const server = prodSetup.app.getHttpServer();

      const prodDocs = await request(server).get('/api/docs');
      expect(prodDocs.status).toBe(404);

      const prodDocsSlash = await request(server).get('/api/docs/');
      expect(prodDocsSlash.status).toBe(404);

      const prodDocsJson = await request(server).get('/api/docs-json');
      expect(prodDocsJson.status).toBe(404);

      const prodLive = await request(server).get('/api/v1/health/live');
      expect(prodLive.status).toBe(200);
      expect(prodLive.headers['x-content-type-options']).toBe('nosniff');
      expect(prodLive.headers['content-security-policy']).toBeDefined();
    } finally {
      await prodSetup.app.close();
      prodSetup.restoreEnv();
    }
  });
});
