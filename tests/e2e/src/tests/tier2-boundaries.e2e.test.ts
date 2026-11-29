import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  startApiProcess,
  type ApiProcessHandle,
} from '../harness/api-process.js';
import { launchBrowser } from '../harness/browser.js';
import {
  cleanupTestFixtures,
  closeDbPool,
  createRunTracker,
  expireOtpChallengesForPhone,
  getRowField,
  nextTestPhone,
  nextTestSlug,
  queryAuditLogsByActorOrTenant,
  queryOtpChallengesByPhone,
  queryRecentAuditLogs,
  seedTenant,
  seedTenantMember,
  seedUser,
  seedUserSession,
  updateTenantMemberStatus,
  updateTenantStatus,
  updateUserStatus,
  type RunTracker,
} from '../harness/db.js';
import { assertNoSecretLeak, REPO_ROOT } from '../harness/env.js';
import { httpRequest } from '../harness/http.js';
import { allocatePort } from '../harness/ports.js';
import {
  inspectWebDist,
  startWebPreview,
  type WebProcessHandle,
} from '../harness/web-process.js';

// On Windows, the first cold start after a fresh build can take ~10-15s because the
// antivirus scans the rebuilt dist/ and Prisma client. Give crash-relaunch checks
// generous headroom so the suite is not flaky; the assertion still requires a
// non-zero exit (fail-fast), it only tolerates slow process boot on CI/dev boxes.
const CRASH_EXIT_TIMEOUT_MS = 45000;
const CRASH_STARTUP_TIMEOUT_MS = 45000;

async function startProductionApiWithNonMockOtp(
  extraOverrides: Record<string, string | undefined> = {},
): Promise<ApiProcessHandle> {
  const candidates = process.env['E2E_PROD_OTP_PROVIDER']
    ? [process.env['E2E_PROD_OTP_PROVIDER']]
    : ['disabled', 'noop', 'webhook', 'twilio', 'console'];

  const strongSecret = () => crypto.randomBytes(48).toString('hex');
  const errors: string[] = [];

  for (const provider of candidates) {
    try {
      const handle = await startApiProcess({
        startupTimeoutMs: CRASH_STARTUP_TIMEOUT_MS,
        envOverrides: {
          NODE_ENV: 'production',
          OTP_PROVIDER: provider,
          JWT_ACCESS_SECRET: strongSecret(),
          JWT_REFRESH_SECRET: strongSecret(),
          QR_SIGNING_SECRET: strongSecret(),
          ...extraOverrides,
        },
      });
      return handle;
    } catch (err) {
      errors.push(`[OTP_PROVIDER=${provider}] ${(err as Error).message}`);
    }
  }

  throw new Error(
    `Could not start @loyalty/api in NODE_ENV=production with any non-mock OTP_PROVIDER candidate (${candidates.join(', ')}):\n${errors.join('\n')}`,
  );
}

describe('Tier 2 - Shared Package Boundaries', () => {
  it('T2-AB1 (#2): normalizePhoneInput handles empty strings, whitespace-only, and punctuation', async () => {
    const utilsUrl = pathToFileURL(
      path.join(
        REPO_ROOT,
        'packages',
        'shared-utils',
        'dist',
        'esm',
        'index.js',
      ),
    ).href;
    const valUrl = pathToFileURL(
      path.join(REPO_ROOT, 'packages', 'validation', 'dist', 'esm', 'index.js'),
    ).href;

    const { normalizePhoneInput } = (await import(utilsUrl)) as {
      normalizePhoneInput: (s: string) => string;
    };
    const { isValidE164Phone } = (await import(valUrl)) as {
      isValidE164Phone: (s: string) => boolean;
    };

    expect(normalizePhoneInput('')).toBe('');
    expect(normalizePhoneInput('   \t  ')).toBe('');
    expect(normalizePhoneInput('(+54) 9-297-555-0001')).toBe('+5492975550001');
    expect(isValidE164Phone('')).toBe(false);
    expect(isValidE164Phone('   ')).toBe(false);
  });

  it('T2-AB2 (#2): isValidE164Phone enforces exact E.164 digit bounds (8..15 digits, non-zero country code)', async () => {
    const valUrl = pathToFileURL(
      path.join(REPO_ROOT, 'packages', 'validation', 'dist', 'esm', 'index.js'),
    ).href;
    const { isValidE164Phone } = (await import(valUrl)) as {
      isValidE164Phone: (s: string) => boolean;
    };

    expect(isValidE164Phone('+1234567')).toBe(false); // 7 digits
    expect(isValidE164Phone('+12345678')).toBe(true); // 8 digits (min)
    expect(isValidE164Phone('+123456789012345')).toBe(true); // 15 digits (max)
    expect(isValidE164Phone('+1234567890123456')).toBe(false); // 16 digits
    expect(isValidE164Phone('+0123456789')).toBe(false); // leading zero
    expect(isValidE164Phone('5492974123456')).toBe(false); // missing +
  });
});

describe('Tier 2 - Area B: Web & PWA Boundaries (@loyalty/web)', () => {
  let webProc: WebProcessHandle | null = null;
  let apiProc: ApiProcessHandle | null = null;
  let browser: Browser | null = null;

  beforeAll(async () => {
    const apiPort = await allocatePort('127.0.0.1');
    const apiTarget = `http://127.0.0.1:${apiPort}`;
    webProc = await startWebPreview(undefined, 45000, apiTarget);
    apiProc = await startApiProcess({
      port: apiPort,
      envOverrides: {
        NODE_ENV: 'test',
        OTP_PROVIDER: 'mock',
        CORS_ORIGIN: webProc.baseUrl,
      },
    });
    browser = await launchBrowser();
  }, 120000);

  afterAll(async () => {
    if (browser) await browser.close();
    if (webProc) await webProc.stop();
    if (apiProc) await apiProc.stop();
  });

  it('T2-AB3 (#4): unknown route /ruta-inexistente renders gracefully inside app shell without uncaught errors', async () => {
    if (!webProc || !browser) throw new Error('Web harness not initialized');
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const res = await page.goto(`${webProc.baseUrl}/ruta-inexistente`, {
      waitUntil: 'networkidle',
    });
    expect(res?.status()).toBe(200);
    const bodyLen = await page.evaluate(
      () => document.body.innerText.trim().length,
    );
    expect(bodyLen).toBeGreaterThan(0);
    expect(pageErrors).toEqual([]);
    await context.close();
  });

  it('T2-AB4 (#3): ultra-narrow 320x568 viewport across all 8 routes has zero horizontal overflow', async () => {
    if (!webProc || !browser) throw new Error('Web harness not initialized');
    const routes = [
      '/',
      '/explorar',
      '/tarjetas',
      '/mi-qr',
      '/perfil',
      '/ingresar',
      '/comercio',
      '/superadmin',
    ];
    const context = await browser.newContext({
      viewport: { width: 320, height: 568 },
    });
    const page = await context.newPage();

    for (const route of routes) {
      await page.goto(`${webProc.baseUrl}${route}`, {
        waitUntil: 'networkidle',
      });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }
    await context.close();
  });

  it('T2-AB5 (#5): manifest.webmanifest has valid start_url/icons and sw.js parses as valid JS', async () => {
    if (!webProc) throw new Error('Web harness not initialized');
    const manifestRes = await httpRequest<{
      start_url?: string;
      icons?: Array<{ src: string; sizes?: string; type?: string }>;
    }>(`${webProc.baseUrl}/manifest.webmanifest`);
    expect(manifestRes.status).toBe(200);
    expect(manifestRes.json?.start_url).toBeTruthy();
    expect(manifestRes.json?.icons?.length).toBeGreaterThanOrEqual(2);

    const swRes = await httpRequest(`${webProc.baseUrl}/sw.js`);
    expect(swRes.status).toBe(200);
    expect(() => new Function(swRes.text)).not.toThrow();
  });

  it('T2-AB6 (#1): built apps/web/dist/** client bundle contains zero .env secrets', () => {
    const dist = inspectWebDist();
    for (const filePath of dist.assetFiles) {
      if (/\.(js|css|html|json|webmanifest|svg|txt)$/i.test(filePath)) {
        const content = fs.readFileSync(filePath, 'utf8');
        assertNoSecretLeak(content, `web dist asset ${path.basename(filePath)}`);
      }
    }
  });
});

describe('Tier 2 - Area C: Backend Startup, Middleware, Swagger & Health Boundaries', () => {
  let devApi: ApiProcessHandle | null = null;

  beforeAll(async () => {
    devApi = await startApiProcess({
      envOverrides: {
        NODE_ENV: 'development',
        OTP_PROVIDER: 'mock',
        CORS_ORIGIN: 'http://localhost:5173',
      },
    });
  });

  afterAll(async () => {
    if (devApi) await devApi.stop();
  });

  it('T2-C1 (#7): API fails fast (exits non-zero) when DATABASE_URL is missing or empty', async () => {
    for (const badVal of [undefined, ''] as const) {
      const proc = await startApiProcess({
        expectCrash: true,
        envOverrides: {
          NODE_ENV: 'development',
          DATABASE_URL: badVal,
        },
      });
      const exit = await proc.waitForExit(CRASH_EXIT_TIMEOUT_MS);
      expect(exit.code).not.toBe(0);
    }
  }, 120000);

  it('T2-C2 (#7): API fails fast when JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, or QR_SIGNING_SECRET is missing or empty', async () => {
    for (const missingKey of [
      'JWT_ACCESS_SECRET',
      'JWT_REFRESH_SECRET',
      'QR_SIGNING_SECRET',
    ] as const) {
      for (const badVal of [undefined, ''] as const) {
        const proc = await startApiProcess({
          expectCrash: true,
          envOverrides: {
            NODE_ENV: 'development',
            [missingKey]: badVal,
          },
        });
        const exit = await proc.waitForExit(CRASH_EXIT_TIMEOUT_MS);
        expect(exit.code).not.toBe(0);
      }
    }
  }, 300000);

  it('T2-C3 (#7): API fails fast on invalid NODE_ENV=staging or API_PORT=notaport', async () => {
    const badEnv = await startApiProcess({
      expectCrash: true,
      envOverrides: { NODE_ENV: 'staging' },
    });
    const exit1 = await badEnv.waitForExit(CRASH_EXIT_TIMEOUT_MS);
    expect(exit1.code).not.toBe(0);

    const badPort = await startApiProcess({
      expectCrash: true,
      envOverrides: { NODE_ENV: 'development', API_PORT: 'notaport' },
    });
    const exit2 = await badPort.waitForExit(CRASH_EXIT_TIMEOUT_MS);
    expect(exit2.code).not.toBe(0);
  }, 120000);

  it('T2-C4 (#20, #7): API strictly refuses to start when NODE_ENV=production and OTP_PROVIDER=mock', async () => {
    const strongSecret = () => crypto.randomBytes(48).toString('hex');
    const proc = await startApiProcess({
      expectCrash: true,
      envOverrides: {
        NODE_ENV: 'production',
        OTP_PROVIDER: 'mock',
        JWT_ACCESS_SECRET: strongSecret(),
        JWT_REFRESH_SECRET: strongSecret(),
        QR_SIGNING_SECRET: strongSecret(),
      },
    });
    const exit = await proc.waitForExit(CRASH_EXIT_TIMEOUT_MS);
    expect(exit.code).not.toBe(0);
  }, 120000);

  it('T2-C5 (#9): Swagger /api/docs and /api/docs-json return 404 when NODE_ENV=production', async () => {
    const prodApi = await startProductionApiWithNonMockOtp();
    try {
      const docs = await httpRequest(`${prodApi.baseUrl}/api/docs`);
      const docsJson = await httpRequest(`${prodApi.baseUrl}/api/docs-json`);
      expect(docs.status).toBe(404);
      expect(docsJson.status).toBe(404);
    } finally {
      await prodApi.stop();
    }
  }, 180000);

  it('T2-C6 (#8): disallowed Origin https://evil-attacker.example is never echoed or wildcarded in CORS headers', async () => {
    if (!devApi) throw new Error('Dev API not running');
    const evilOrigin = 'https://evil-attacker.example';
    const res = await httpRequest(`${devApi.baseUrl}/api/v1/health/live`, {
      headers: { Origin: evilOrigin },
    });
    const acao = res.headers.get('access-control-allow-origin');
    expect(acao).not.toBe(evilOrigin);
    expect(acao).not.toBe('*');

    const preflight = await httpRequest(
      `${devApi.baseUrl}/api/v1/auth/login`,
      {
        method: 'OPTIONS',
        headers: {
          Origin: evilOrigin,
          'Access-Control-Request-Method': 'POST',
        },
      },
    );
    const preflightAcao = preflight.headers.get('access-control-allow-origin');
    expect(preflightAcao).not.toBe(evilOrigin);
    expect(preflightAcao).not.toBe('*');
  });

  it('T2-C7 (#8): malformed JSON body and invalid DTO types on POST /api/v1/auth/login return 400', async () => {
    if (!devApi) throw new Error('Dev API not running');
    const badJson = await httpRequest(`${devApi.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      rawBody: '{"identifier": "a@b.com", "password": ',
    });
    expect(badJson.status).toBe(400);

    const missingFields = await httpRequest(
      `${devApi.baseUrl}/api/v1/auth/login`,
      {
        method: 'POST',
        body: { identifier: 12345 },
      },
    );
    expect(missingFields.status).toBe(400);
  });

  it('T2-C8 (#10): when MySQL is unreachable, /health/live stays 200 and /health/ready returns 503 with zero secret leakage', async () => {
    const unusedDbPort = await allocatePort('127.0.0.1');
    const dbDownApi = await startApiProcess({
      envOverrides: {
        NODE_ENV: 'development',
        OTP_PROVIDER: 'mock',
        DB_HOST: '127.0.0.1',
        DB_PORT: String(unusedDbPort),
        DATABASE_URL: `mysql://baduser:BadSecretPass999@127.0.0.1:${unusedDbPort}/sellos_app`,
      },
    });
    try {
      const live = await httpRequest<{ status?: string }>(
        `${dbDownApi.baseUrl}/api/v1/health/live`,
      );
      expect(live.status).toBe(200);
      expect(live.json?.status).toBe('ok');

      const ready = await httpRequest<{ status?: string; database?: string }>(
        `${dbDownApi.baseUrl}/api/v1/health/ready`,
      );
      expect(ready.status).toBe(503);
      expect(ready.json?.status).toBe('error');
      expect(ready.json?.database).toBe('down');
      expect(ready.text).not.toContain('BadSecretPass999');
      expect(ready.text).not.toContain('mysql://');
      assertNoSecretLeak(ready.text, 'T2-C8 /health/ready 503');
    } finally {
      await dbDownApi.stop();
    }
  });
});

describe('Tier 2 - Area D: Database Schema & Constraint Boundaries', () => {
  const tracker: RunTracker = createRunTracker('t2d');

  afterAll(async () => {
    try {
      await cleanupTestFixtures(tracker);
    } finally {
      await closeDbPool();
    }
  });

  it('T2-D1 (#12): rejects duplicate normalized phone in users table', async () => {
    const phone = nextTestPhone(tracker);
    await seedUser(tracker, { phone, email: null });
    await expect(seedUser(tracker, { phone, email: null })).rejects.toThrow();
  });

  it('T2-D2 (#12): rejects duplicate non-null email while allowing multiple NULL emails in users table', async () => {
    const email = `dup-${tracker.runId}@test.local`;
    await seedUser(tracker, { email, phone: nextTestPhone(tracker) });
    await expect(
      seedUser(tracker, { email, phone: nextTestPhone(tracker) }),
    ).rejects.toThrow();

    const uNull1 = await seedUser(tracker, {
      email: null,
      phone: nextTestPhone(tracker),
    });
    const uNull2 = await seedUser(tracker, {
      email: null,
      phone: nextTestPhone(tracker),
    });
    expect(uNull1.id).not.toBe(uNull2.id);
  });

  it('T2-D3 (#13): rejects duplicate slug in tenants table', async () => {
    const slug = nextTestSlug(tracker, 't2d3');
    await seedTenant(tracker, { slug });
    await expect(seedTenant(tracker, { slug })).rejects.toThrow();
  });

  it('T2-D4 (#14): rejects duplicate (tenantId, userId) and invalid role enum in tenant_members', async () => {
    const user = await seedUser(tracker);
    const tenant = await seedTenant(tracker);
    await seedTenantMember(tracker, {
      tenantId: tenant.id,
      userId: user.id,
      role: 'MANAGER',
    });

    await expect(
      seedTenantMember(tracker, {
        tenantId: tenant.id,
        userId: user.id,
        role: 'OWNER',
      }),
    ).rejects.toThrow();

    const user2 = await seedUser(tracker);
    await expect(
      seedTenantMember(tracker, {
        tenantId: tenant.id,
        userId: user2.id,
        role: 'SUPER_GOD_ROLE',
      }),
    ).rejects.toThrow();
  });

  it('T2-D5 (#15): rejects duplicate tokenHash in user_sessions', async () => {
    const user = await seedUser(tracker);
    const tokenHash = `dup_hash_${tracker.runId}`;
    await seedUserSession(tracker, { userId: user.id, tokenHash });
    await expect(
      seedUserSession(tracker, { userId: user.id, tokenHash }),
    ).rejects.toThrow();
  });

  it('T2-D6 (#18): audit_logs metadata never records plaintext password, OTP code, or refreshToken', async () => {
    const apiProc = await startApiProcess({
      envOverrides: { NODE_ENV: 'test', OTP_PROVIDER: 'mock' },
    });
    try {
      const pwd = 'AuditPlaintextSecret!987';
      const email = `audit-sec-${tracker.runId}@test.local`;
      const user = await seedUser(tracker, { email, password: pwd });

      // Failed login + valid login + logout
      await httpRequest(`${apiProc.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        body: { identifier: email, password: 'WrongAuditPassword!1' },
      });
      const login = await httpRequest<{
        accessToken: string;
        refreshToken: string;
      }>(`${apiProc.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        body: { identifier: email, password: pwd },
      });
      expect(login.status).toBe(200);
      const rt = login.json!.refreshToken;

      const phone = nextTestPhone(tracker);
      const cursor = apiProc.getLogCursor();
      await httpRequest(`${apiProc.baseUrl}/api/v1/auth/otp/request`, {
        method: 'POST',
        body: { phone, purpose: 'AUTH' },
      });
      const otpCode = apiProc.extractOtpCodeForPhone(phone, cursor);
      await httpRequest(`${apiProc.baseUrl}/api/v1/auth/otp/verify`, {
        method: 'POST',
        body: { phone, code: '000000', purpose: 'AUTH' },
      });

      await httpRequest(`${apiProc.baseUrl}/api/v1/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${login.json!.accessToken}` },
        body: { refreshToken: rt },
      });

      const audits = await queryAuditLogsByActorOrTenant({
        actorUserIds: [user.id],
      });
      expect(audits.length).toBeGreaterThanOrEqual(1);

      const recentAudits = await queryRecentAuditLogs(50);
      expect(recentAudits.length).toBeGreaterThanOrEqual(1);

      const serialized = JSON.stringify([...audits, ...recentAudits]);
      expect(serialized).not.toContain(pwd);
      expect(serialized).not.toContain('WrongAuditPassword!1');
      expect(serialized).not.toContain(rt);
      expect(serialized).not.toContain(otpCode);
      assertNoSecretLeak(serialized, 'T2-D6 audit_logs');
    } finally {
      await apiProc.stop();
    }
  });
});

describe('Tier 2 - Area E: Auth & Session Security Boundaries', () => {
  const tracker: RunTracker = createRunTracker('t2e');
  let apiProc: ApiProcessHandle | null = null;

  beforeAll(async () => {
    apiProc = await startApiProcess({
      envOverrides: {
        NODE_ENV: 'test',
        OTP_PROVIDER: 'mock',
        OTP_MAX_ATTEMPTS: '5',
      },
    });
  });

  afterAll(async () => {
    if (apiProc) await apiProc.stop();
    try {
      await cleanupTestFixtures(tracker);
    } finally {
      await closeDbPool();
    }
  });

  it('T2-E1 (#21): POST /auth/otp/request rejects malformed phones with 400', async () => {
    if (!apiProc) throw new Error('API process not running');
    for (const badPhone of ['2974123456', '+0123456789', 'abc', '']) {
      const res = await httpRequest(
        `${apiProc.baseUrl}/api/v1/auth/otp/request`,
        { method: 'POST', body: { phone: badPhone, purpose: 'AUTH' } },
      );
      expect(res.status).toBe(400);
    }
  });

  it('T2-E2 (#21): POST /auth/otp/request rejects invalid purpose with 400', async () => {
    if (!apiProc) throw new Error('API process not running');
    const phone = nextTestPhone(tracker);
    const res = await httpRequest(
      `${apiProc.baseUrl}/api/v1/auth/otp/request`,
      { method: 'POST', body: { phone, purpose: 'ADMIN_RESET' } },
    );
    expect(res.status).toBe(400);
  });

  it('T2-E3 (#21): POST /auth/otp/verify with wrong code returns 401 and increments attempts', async () => {
    if (!apiProc) throw new Error('API process not running');
    const phone = nextTestPhone(tracker);
    const cursor = apiProc.getLogCursor();
    await httpRequest(`${apiProc.baseUrl}/api/v1/auth/otp/request`, {
      method: 'POST',
      body: { phone, purpose: 'AUTH' },
    });
    const realCode = apiProc.extractOtpCodeForPhone(phone, cursor);
    const wrongCode = realCode === '999999' ? '888888' : '999999';

    const verify = await httpRequest(
      `${apiProc.baseUrl}/api/v1/auth/otp/verify`,
      { method: 'POST', body: { phone, code: wrongCode, purpose: 'AUTH' } },
    );
    expect(verify.status).toBe(401);

    const rows = await queryOtpChallengesByPhone(phone);
    expect(Number(getRowField(rows[0]!, 'attempts'))).toBe(1);
  });

  it('T2-E4 (#21): exceeding OTP_MAX_ATTEMPTS locks challenge even if valid code is later submitted', async () => {
    // Dedicated API process with OTP_MAX_ATTEMPTS=3 to isolate from @Throttle limit
    const isoApi = await startApiProcess({
      envOverrides: {
        NODE_ENV: 'test',
        OTP_PROVIDER: 'mock',
        OTP_MAX_ATTEMPTS: '3',
      },
    });
    try {
      const phone = nextTestPhone(tracker);
      const cursor = isoApi.getLogCursor();
      await httpRequest(`${isoApi.baseUrl}/api/v1/auth/otp/request`, {
        method: 'POST',
        body: { phone, purpose: 'AUTH' },
      });
      const realCode = isoApi.extractOtpCodeForPhone(phone, cursor);
      const wrongCode = realCode === '000001' ? '000002' : '000001';

      for (let i = 0; i < 3; i++) {
        const wrongRes = await httpRequest(
          `${isoApi.baseUrl}/api/v1/auth/otp/verify`,
          { method: 'POST', body: { phone, code: wrongCode, purpose: 'AUTH' } },
        );
        expect(wrongRes.status).toBe(401);
      }

      const challenges = await queryOtpChallengesByPhone(phone);
      expect(challenges.length).toBeGreaterThanOrEqual(1);
      expect(
        Number(getRowField(challenges[0]!, 'attempts')),
      ).toBeGreaterThanOrEqual(3);
      expect(
        getRowField(challenges[0]!, 'consumed_at', 'consumedAt') ?? null,
      ).toBeNull();

      const lockedRes = await httpRequest(
        `${isoApi.baseUrl}/api/v1/auth/otp/verify`,
        { method: 'POST', body: { phone, code: realCode, purpose: 'AUTH' } },
      );
      expect([401, 429]).toContain(lockedRes.status);
    } finally {
      await isoApi.stop();
    }
  });

  it('T2-E5 (#21): POST /auth/otp/verify rejects expired OTP challenge with 401', async () => {
    if (!apiProc) throw new Error('API process not running');
    const phone = nextTestPhone(tracker);
    const cursor = apiProc.getLogCursor();
    await httpRequest(`${apiProc.baseUrl}/api/v1/auth/otp/request`, {
      method: 'POST',
      body: { phone, purpose: 'AUTH' },
    });
    const code = apiProc.extractOtpCodeForPhone(phone, cursor);

    await expireOtpChallengesForPhone(phone);

    const res = await httpRequest<{ accessToken?: string }>(
      `${apiProc.baseUrl}/api/v1/auth/otp/verify`,
      { method: 'POST', body: { phone, code, purpose: 'AUTH' } },
    );
    expect(res.status).toBe(401);
    expect(res.json?.accessToken).toBeUndefined();
  });

  it('T2-E6 (#21): replaying an already-consumed OTP code fails with 401 (single-use)', async () => {
    if (!apiProc) throw new Error('API process not running');
    const phone = nextTestPhone(tracker);
    const cursor = apiProc.getLogCursor();
    await httpRequest(`${apiProc.baseUrl}/api/v1/auth/otp/request`, {
      method: 'POST',
      body: { phone, purpose: 'AUTH' },
    });
    const code = apiProc.extractOtpCodeForPhone(phone, cursor);

    const first = await httpRequest<{ user: { id: string } }>(
      `${apiProc.baseUrl}/api/v1/auth/otp/verify`,
      { method: 'POST', body: { phone, code, purpose: 'AUTH' } },
    );
    expect(first.status).toBe(200);
    tracker.userIds.add(first.json!.user.id);

    const replay = await httpRequest(
      `${apiProc.baseUrl}/api/v1/auth/otp/verify`,
      { method: 'POST', body: { phone, code, purpose: 'AUTH' } },
    );
    expect(replay.status).toBe(401);
  });

  it('T2-E7 (#21): POST /auth/otp/verify denies SUSPENDED user with 401', async () => {
    if (!apiProc) throw new Error('API process not running');
    const phone = nextTestPhone(tracker);
    await seedUser(tracker, { phone, status: 'SUSPENDED' });

    const cursor = apiProc.getLogCursor();
    await httpRequest(`${apiProc.baseUrl}/api/v1/auth/otp/request`, {
      method: 'POST',
      body: { phone, purpose: 'AUTH' },
    });
    const code = apiProc.extractOtpCodeForPhone(phone, cursor);

    const res = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/otp/verify`, {
      method: 'POST',
      body: { phone, code, purpose: 'AUTH' },
    });
    expect(res.status).toBe(401);
  });

  it('T2-E8 (#22): POST /auth/login returns generic 401 for wrong password, unknown identifier, and OTP-only user without passwordHash', async () => {
    if (!apiProc) throw new Error('API process not running');
    const email = `staff-e8-${tracker.runId}@test.local`;
    await seedUser(tracker, { email, password: 'CorrectPassword!1' });
    const otpOnlyPhone = nextTestPhone(tracker);
    await seedUser(tracker, { phone: otpOnlyPhone, password: null });

    const r1 = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: { identifier: email, password: 'WrongPassword!1' },
    });
    const r2 = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: {
        identifier: `missing-${tracker.runId}@test.local`,
        password: 'WrongPassword!1',
      },
    });
    const r3 = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: { identifier: otpOnlyPhone, password: 'AnyPassword!1' },
    });

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
  });

  it('T2-E9 (#22): POST /auth/login denies SUSPENDED user with 401', async () => {
    if (!apiProc) throw new Error('API process not running');
    const pwd = 'SuspendedUser!123';
    const email = `susp-${tracker.runId}@test.local`;
    await seedUser(tracker, { email, password: pwd, status: 'SUSPENDED' });

    const res = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: { identifier: email, password: pwd },
    });
    expect(res.status).toBe(401);
  });

  it('T2-E10 (#23): refresh token reuse detection revokes entire tokenFamilyId (subsequent RT2 fails with 401)', async () => {
    if (!apiProc) throw new Error('API process not running');
    const pwd = 'ReuseDetect!123';
    const email = `reuse-${tracker.runId}@test.local`;
    await seedUser(tracker, { email, password: pwd });

    const login = await httpRequest<{ refreshToken: string }>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: email, password: pwd } },
    );
    const rt1 = login.json!.refreshToken;

    const rot = await httpRequest<{ refreshToken: string }>(
      `${apiProc.baseUrl}/api/v1/auth/refresh`,
      { method: 'POST', body: { refreshToken: rt1 } },
    );
    expect(rot.status).toBe(200);
    const rt2 = rot.json!.refreshToken;

    // Attacker replays rotated RT1 -> 401 & revokes entire family
    const replayRt1 = await httpRequest(
      `${apiProc.baseUrl}/api/v1/auth/refresh`,
      { method: 'POST', body: { refreshToken: rt1 } },
    );
    expect(replayRt1.status).toBe(401);

    // Legitimate user's RT2 is now revoked -> 401
    const useRt2 = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      body: { refreshToken: rt2 },
    });
    expect(useRt2.status).toBe(401);
  });

  it('T2-E11 (#23): POST /auth/refresh rejects unknown/malformed refreshToken with 401', async () => {
    if (!apiProc) throw new Error('API process not running');
    const res = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      body: { refreshToken: 'not-a-valid-opaque-refresh-token-123456' },
    });
    expect(res.status).toBe(401);
  });

  it('T2-E12 (#26): GET /auth/me rejects missing Bearer header, malformed token, and tampered JWT with 401', async () => {
    if (!apiProc) throw new Error('API process not running');
    const noAuth = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/me`);
    expect(noAuth.status).toBe(401);

    const malformed = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: 'Bearer not.a.jwt' },
    });
    expect(malformed.status).toBe(401);

    const pwd = 'TamperJwt!123';
    const email = `tamper-${tracker.runId}@test.local`;
    await seedUser(tracker, { email, password: pwd });
    const login = await httpRequest<{ accessToken: string }>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: email, password: pwd } },
    );
    const parts = login.json!.accessToken.split('.');
    const tamperedSig =
      parts[2]!.slice(0, -4) + (parts[2]!.endsWith('aaaa') ? 'bbbb' : 'aaaa');
    const tamperedToken = `${parts[0]}.${parts[1]}.${tamperedSig}`;

    const tampered = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${tamperedToken}` },
    });
    expect(tampered.status).toBe(401);
  });
});

describe('Tier 2 - Area F: Multi-Tenant & Authorization Boundaries', () => {
  const tracker: RunTracker = createRunTracker('t2f');
  let apiProc: ApiProcessHandle | null = null;

  beforeAll(async () => {
    apiProc = await startApiProcess({
      envOverrides: { NODE_ENV: 'test', OTP_PROVIDER: 'mock' },
    });
  });

  afterAll(async () => {
    if (apiProc) await apiProc.stop();
    try {
      await cleanupTestFixtures(tracker);
    } finally {
      await closeDbPool();
    }
  });

  async function loginEmail(email: string, password: string): Promise<string> {
    if (!apiProc) throw new Error('API process not running');
    const res = await httpRequest<{ accessToken: string }>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: email, password } },
    );
    expect(res.status).toBe(200);
    return res.json!.accessToken;
  }

  it('T2-F1 (#26): ignores spoofed x-tenant-id header when OWNER of Tenant A accesses Tenant B', async () => {
    if (!apiProc) throw new Error('API process not running');
    const pwd = 'SpoofTest!123';
    const email = `spoof-${tracker.runId}@test.local`;
    const user = await seedUser(tracker, { email, password: pwd });
    const tA = await seedTenant(tracker);
    const tB = await seedTenant(tracker);
    await seedTenantMember(tracker, {
      tenantId: tA.id,
      userId: user.id,
      role: 'OWNER',
    });

    const token = await loginEmail(email, pwd);
    const res = await httpRequest(
      `${apiProc.baseUrl}/api/v1/tenants/${tB.id}/context`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'x-tenant-id': tA.id,
        },
      },
    );
    expect(res.status).toBe(403);
  });

  it('T2-F2 (#26): non-member consumer calling /tenants/:tenantId/context receives 403 even with x-tenant-id header', async () => {
    if (!apiProc) throw new Error('API process not running');
    const pwd = 'NonMember!123';
    const email = `nonmember-${tracker.runId}@test.local`;
    await seedUser(tracker, { email, password: pwd });
    const tenant = await seedTenant(tracker);

    const token = await loginEmail(email, pwd);
    const res = await httpRequest(
      `${apiProc.baseUrl}/api/v1/tenants/${tenant.id}/context`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'x-tenant-id': tenant.id,
        },
      },
    );
    expect(res.status).toBe(403);
  });

  it('T2-F3 (#26): SUSPENDED tenant_members row is denied access with 403', async () => {
    if (!apiProc) throw new Error('API process not running');
    const pwd = 'SuspMember!123';
    const email = `suspmem-${tracker.runId}@test.local`;
    const user = await seedUser(tracker, { email, password: pwd });
    const tenant = await seedTenant(tracker);
    await seedTenantMember(tracker, {
      tenantId: tenant.id,
      userId: user.id,
      role: 'OWNER',
      status: 'ACTIVE',
    });

    const token = await loginEmail(email, pwd);
    await updateTenantMemberStatus(tenant.id, user.id, 'SUSPENDED');

    const res = await httpRequest(
      `${apiProc.baseUrl}/api/v1/tenants/${tenant.id}/context`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(res.status).toBe(403);
  });

  it('T2-F4 (#26): ACTIVE member of a SUSPENDED tenant is denied access with 403', async () => {
    if (!apiProc) throw new Error('API process not running');
    const pwd = 'SuspTenant!123';
    const email = `suspten-${tracker.runId}@test.local`;
    const user = await seedUser(tracker, { email, password: pwd });
    const tenant = await seedTenant(tracker, { status: 'ACTIVE' });
    await seedTenantMember(tracker, {
      tenantId: tenant.id,
      userId: user.id,
      role: 'OWNER',
      status: 'ACTIVE',
    });

    const token = await loginEmail(email, pwd);
    await updateTenantStatus(tenant.id, 'SUSPENDED');

    const res = await httpRequest(
      `${apiProc.baseUrl}/api/v1/tenants/${tenant.id}/context`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(res.status).toBe(403);
  });

  it('T2-F5 (#26): non-existent :tenantId parameter returns 403 or 404 (never 200 or 500)', async () => {
    if (!apiProc) throw new Error('API process not running');
    const pwd = 'MissingTenant!123';
    const email = `misten-${tracker.runId}@test.local`;
    await seedUser(tracker, { email, password: pwd });

    const token = await loginEmail(email, pwd);
    const fakeTenantId = crypto.randomUUID();
    const res = await httpRequest(
      `${apiProc.baseUrl}/api/v1/tenants/${fakeTenantId}/context`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect([403, 404]).toContain(res.status);
  });

  it('T2-F6 (#26): tenant OWNER with isPlatformAdmin=false is denied GET /api/v1/admin/platform-check (403)', async () => {
    if (!apiProc) throw new Error('API process not running');
    const pwd = 'OwnerNoAdmin!123';
    const email = `ownernoadmin-${tracker.runId}@test.local`;
    const user = await seedUser(tracker, {
      email,
      password: pwd,
      isPlatformAdmin: false,
    });
    const tenant = await seedTenant(tracker);
    await seedTenantMember(tracker, {
      tenantId: tenant.id,
      userId: user.id,
      role: 'OWNER',
    });

    const token = await loginEmail(email, pwd);
    const res = await httpRequest(
      `${apiProc.baseUrl}/api/v1/admin/platform-check`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(res.status).toBe(403);
  });

  it('T2-F7 (#26): SUSPENDED Superadmin with already-issued JWT is denied /admin/platform-check and /auth/me (401/403)', async () => {
    if (!apiProc) throw new Error('API process not running');
    const pwd = 'SuspSuper!123';
    const email = `suspsuper-${tracker.runId}@test.local`;
    const superUser = await seedUser(tracker, {
      email,
      password: pwd,
      isPlatformAdmin: true,
      status: 'ACTIVE',
    });

    const token = await loginEmail(email, pwd);
    await updateUserStatus(superUser.id, 'SUSPENDED');

    const admRes = await httpRequest(
      `${apiProc.baseUrl}/api/v1/admin/platform-check`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect([401, 403]).toContain(admRes.status);

    const meRes = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect([401, 403]).toContain(meRes.status);
  });
});
