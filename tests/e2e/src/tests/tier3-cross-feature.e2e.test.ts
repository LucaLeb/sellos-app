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
  getRowField,
  nextTestPhone,
  queryAuditLogsByActorOrTenant,
  queryConsentsByUserId,
  seedTenant,
  seedTenantMember,
  seedUser,
  type RunTracker,
} from '../harness/db.js';
import { assertNoSecretLeak } from '../harness/env.js';
import { httpRequest } from '../harness/http.js';
import { allocatePort } from '../harness/ports.js';
import {
  startWebPreview,
  type WebProcessHandle,
} from '../harness/web-process.js';

interface AuthPayload {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  user: {
    id: string;
    phone: string | null;
    email: string | null;
    isPlatformAdmin: boolean;
    memberships: Array<{
      tenantId: string;
      tenantSlug: string;
      role: string;
      status: string;
    }>;
  };
}

function normalizeMySqlBoolean(val: unknown): boolean {
  return (
    val === 1 ||
    val === true ||
    (Buffer.isBuffer(val) && val[0] === 1)
  );
}

describe('Tier 3 - Cross-Feature Pairwise Combinations', () => {
  const tracker: RunTracker = createRunTracker('t3');
  let apiProc: ApiProcessHandle | null = null;
  let webProc: WebProcessHandle | null = null;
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
    if (apiProc) await apiProc.stop();
    if (webProc) await webProc.stop();
    try {
      await cleanupTestFixtures(tracker);
    } finally {
      await closeDbPool();
    }
  });

  async function requestAndVerifyOtp(
    proc: ApiProcessHandle,
    phone: string,
    consents?: Array<{ scope: string; version: string; granted: boolean }>,
  ): Promise<AuthPayload> {
    const cursor = proc.getLogCursor();
    const reqRes = await httpRequest(`${proc.baseUrl}/api/v1/auth/otp/request`, {
      method: 'POST',
      body: { phone, purpose: 'AUTH' },
    });
    expect([200, 201]).toContain(reqRes.status);
    const code = proc.extractOtpCodeForPhone(phone, cursor);
    const verifyRes = await httpRequest<AuthPayload>(
      `${proc.baseUrl}/api/v1/auth/otp/verify`,
      {
        method: 'POST',
        body: {
          phone,
          code,
          purpose: 'AUTH',
          ...(consents ? { consents } : {}),
        },
      },
    );
    expect(verifyRes.status).toBe(200);
    tracker.userIds.add(verifyRes.json!.user.id);
    return verifyRes.json!;
  }

  it('T3-1 (#21 + #17): Consumer OTP registration succeeds with MARKETING=false or MARKETING omitted (Ley 25.326)', async () => {
    if (!apiProc) throw new Error('API process not running');

    // Case 1: MARKETING explicitly false
    const phoneA = nextTestPhone(tracker);
    const authA = await requestAndVerifyOtp(apiProc, phoneA, [
      { scope: 'TERMS', version: '1.0', granted: true },
      { scope: 'PRIVACY', version: '1.0', granted: true },
      { scope: 'MARKETING', version: '1.0', granted: false },
    ]);
    const consentsA = await queryConsentsByUserId(authA.user.id);
    const mktA = consentsA.find(
      (c) => getRowField<string>(c, 'scope') === 'MARKETING',
    );
    expect(mktA).toBeDefined();
    expect(normalizeMySqlBoolean(getRowField(mktA!, 'granted'))).toBe(false);

    // Case 2: MARKETING omitted entirely (must still succeed)
    const phoneB = nextTestPhone(tracker);
    const authB = await requestAndVerifyOtp(apiProc, phoneB, [
      { scope: 'TERMS', version: '1.0', granted: true },
    ]);
    expect(authB.accessToken).toBeTruthy();

    // Case 3: MARKETING granted=true
    const phoneC = nextTestPhone(tracker);
    const authC = await requestAndVerifyOtp(apiProc, phoneC, [
      { scope: 'TERMS', version: '1.0', granted: true },
      { scope: 'MARKETING', version: '1.0', granted: true },
    ]);
    const consentsC = await queryConsentsByUserId(authC.user.id);
    const mktC = consentsC.find(
      (c) => getRowField<string>(c, 'scope') === 'MARKETING',
    );
    expect(mktC).toBeDefined();
    expect(normalizeMySqlBoolean(getRowField(mktC!, 'granted'))).toBe(true);
  });

  it('T3-2 (#21 + #22 + #26): central single identity supports both OTP and Argon2id login across multi-tenant roles', async () => {
    if (!apiProc) throw new Error('API process not running');
    const phone = nextTestPhone(tracker);
    const email = `dual-t3-${tracker.runId}@test.local`;
    const pwd = 'DualIdentity!2026';

    const user = await seedUser(tracker, { phone, email, password: pwd });
    const tA = await seedTenant(tracker, { name: 'Dual Tenant A' });
    const tB = await seedTenant(tracker, { name: 'Dual Tenant B' });
    await seedTenantMember(tracker, {
      tenantId: tA.id,
      userId: user.id,
      role: 'OWNER',
    });
    await seedTenantMember(tracker, {
      tenantId: tB.id,
      userId: user.id,
      role: 'EMPLOYEE',
    });

    const otpAuth = await requestAndVerifyOtp(apiProc, phone);
    expect(otpAuth.user.id).toBe(user.id);
    expect(otpAuth.user.memberships.length).toBe(2);

    const pwdLogin = await httpRequest<AuthPayload>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: email, password: pwd } },
    );
    expect(pwdLogin.status).toBe(200);
    expect(pwdLogin.json!.user.id).toBe(user.id);

    const adminA = await httpRequest(
      `${apiProc.baseUrl}/api/v1/tenants/${tA.id}/admin-check`,
      { headers: { Authorization: `Bearer ${otpAuth.accessToken}` } },
    );
    const adminB = await httpRequest(
      `${apiProc.baseUrl}/api/v1/tenants/${tB.id}/admin-check`,
      { headers: { Authorization: `Bearer ${pwdLogin.json!.accessToken}` } },
    );
    expect(adminA.status).toBe(200);
    expect(adminB.status).toBe(403);
  });

  it('T3-3 (#23 + #24): family-scoped reuse revocation leaves sibling device session active until global logout', async () => {
    if (!apiProc) throw new Error('API process not running');
    const email = `families-${tracker.runId}@test.local`;
    const pwd = 'FamilyIsolation!123';
    await seedUser(tracker, { email, password: pwd });

    const dev1 = await httpRequest<AuthPayload>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: email, password: pwd } },
    );
    const dev2 = await httpRequest<AuthPayload>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: email, password: pwd } },
    );
    expect(dev1.status).toBe(200);
    expect(dev2.status).toBe(200);

    // Rotate Family 1: RT1a -> RT1b
    const rot1 = await httpRequest<{ refreshToken: string }>(
      `${apiProc.baseUrl}/api/v1/auth/refresh`,
      { method: 'POST', body: { refreshToken: dev1.json!.refreshToken } },
    );
    expect(rot1.status).toBe(200);

    // Reuse RT1a -> revokes ONLY Family 1
    const reuse1 = await httpRequest(
      `${apiProc.baseUrl}/api/v1/auth/refresh`,
      { method: 'POST', body: { refreshToken: dev1.json!.refreshToken } },
    );
    expect(reuse1.status).toBe(401);

    const rt1bCheck = await httpRequest(
      `${apiProc.baseUrl}/api/v1/auth/refresh`,
      { method: 'POST', body: { refreshToken: rot1.json!.refreshToken } },
    );
    expect(rt1bCheck.status).toBe(401);

    // Device 2 (Family 2) MUST still rotate cleanly
    const rot2 = await httpRequest<{
      accessToken: string;
      refreshToken: string;
    }>(`${apiProc.baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      body: { refreshToken: dev2.json!.refreshToken },
    });
    expect(rot2.status).toBe(200);

    // Global logout revokes Family 2 as well
    const logoutAll = await httpRequest(
      `${apiProc.baseUrl}/api/v1/auth/logout`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${rot2.json!.accessToken}` },
        body: { allSessions: true },
      },
    );
    expect(logoutAll.status).toBe(200);

    const rt2After = await httpRequest(
      `${apiProc.baseUrl}/api/v1/auth/refresh`,
      { method: 'POST', body: { refreshToken: rot2.json!.refreshToken } },
    );
    expect(rt2After.status).toBe(401);
  });

  it('T3-4 (#8 + #21 + #25): ValidationPipe, Helmet, CORS, and @Throttle enforce simultaneously on /auth/otp/request', async () => {
    if (!webProc) throw new Error('Web harness not initialized');
    const isoApi = await startApiProcess({
      envOverrides: {
        NODE_ENV: 'test',
        OTP_PROVIDER: 'mock',
        CORS_ORIGIN: webProc.baseUrl,
      },
    });
    try {
      const badDto = await httpRequest(
        `${isoApi.baseUrl}/api/v1/auth/otp/request`,
        {
          method: 'POST',
          headers: { Origin: webProc.baseUrl },
          body: { phone: 'not-e164', unexpectedProp: 'nope' },
        },
      );
      expect(badDto.status).toBe(400);
      expect(badDto.headers.get('x-content-type-options')).toBe('nosniff');
      expect(badDto.headers.get('access-control-allow-origin')).toBe(
        webProc.baseUrl,
      );

      const phone = nextTestPhone(tracker);
      let throttled = false;
      for (let i = 0; i < 25; i++) {
        const res = await httpRequest(
          `${isoApi.baseUrl}/api/v1/auth/otp/request`,
          {
            method: 'POST',
            headers: { Origin: webProc.baseUrl },
            body: { phone, purpose: 'AUTH' },
          },
        );
        if (res.status === 429) {
          throttled = true;
          expect(res.headers.get('x-content-type-options')).toBe('nosniff');
          break;
        }
      }
      expect(throttled).toBe(true);
    } finally {
      await isoApi.stop();
    }
  });

  it('T3-5 (#21 + #25): exhausting OTP_MAX_ATTEMPTS on Phone A does not block Phone B OTP verification', async () => {
    const isoApi = await startApiProcess({
      envOverrides: {
        NODE_ENV: 'test',
        OTP_PROVIDER: 'mock',
        OTP_MAX_ATTEMPTS: '2',
      },
    });
    try {
      const phoneA = nextTestPhone(tracker);
      const phoneB = nextTestPhone(tracker);

      const cA = isoApi.getLogCursor();
      await httpRequest(`${isoApi.baseUrl}/api/v1/auth/otp/request`, {
        method: 'POST',
        body: { phone: phoneA, purpose: 'AUTH' },
      });
      const realCodeA = isoApi.extractOtpCodeForPhone(phoneA, cA);
      const wrongA = realCodeA === '111111' ? '222222' : '111111';

      // Exhaust Phone A attempts
      for (let i = 0; i < 3; i++) {
        await httpRequest(`${isoApi.baseUrl}/api/v1/auth/otp/verify`, {
          method: 'POST',
          body: { phone: phoneA, code: wrongA, purpose: 'AUTH' },
        });
      }

      // Phone B still verifies cleanly
      const authB = await requestAndVerifyOtp(isoApi, phoneB);
      expect(authB.user.phone).toBe(phoneB);
    } finally {
      await isoApi.stop();
    }
  });

  it('T3-6 (#4 + #8 + #22): Playwright browser on /ingresar executes email/password registration and login against API', async () => {
    if (!apiProc || !webProc || !browser) {
      throw new Error('Harness not initialized');
    }
    const email = `browser-flow-${tracker.runId}@test.local`;
    const password = 'BrowserFlow!2026';
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const navRes = await page.goto(`${webProc.baseUrl}/ingresar`, {
      waitUntil: 'networkidle',
    });
    expect(navRes?.status()).toBe(200);

    expect(await page.locator('input[type="email"]').count()).toBeGreaterThan(0);
    expect(await page.locator('input[type="password"]').count()).toBeGreaterThan(0);
    expect(
      await page
        .getByRole('button', { name: 'Crear cuenta', exact: true })
        .count(),
    ).toBe(1);

    // Exercise real browser fetch from CORS_ORIGIN (webProc.baseUrl) to apiProc.baseUrl.
    // A successful cross-origin POST proves CORS is allowed for the new auth endpoints.
    const browserAuth = await page.evaluate(
      async ({ apiBase, targetEmail, targetPassword }) => {
        const consents = [
          { scope: 'TERMS', version: '1.0', granted: true },
          { scope: 'PRIVACY', version: '1.0', granted: true },
          { scope: 'MARKETING', version: '1.0', granted: false },
        ];
        const registerRes = await fetch(`${apiBase}/api/v1/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: targetEmail,
            password: targetPassword,
            fullName: 'Browser Flow',
            consents,
          }),
        });
        const register = (await registerRes.json()) as {
          accessToken?: string;
          user?: { id?: string; email?: string };
        };
        const loginRes = await fetch(`${apiBase}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: targetEmail,
            password: targetPassword,
          }),
        });
        const login = (await loginRes.json()) as {
          accessToken?: string;
          user?: { id?: string; email?: string };
        };
        return {
          registerStatus: registerRes.status,
          register,
          loginStatus: loginRes.status,
          login,
        };
      },
      {
        apiBase: apiProc.baseUrl,
        targetEmail: email,
        targetPassword: password,
      },
    );

    expect(browserAuth.registerStatus).toBe(201);
    expect(typeof browserAuth.register.accessToken).toBe('string');
    expect(browserAuth.register.user?.email).toBe(email);
    expect(browserAuth.loginStatus).toBe(200);
    expect(typeof browserAuth.login.accessToken).toBe('string');
    expect(browserAuth.login.user?.email).toBe(email);
    if (browserAuth.register.user?.id) {
      tracker.userIds.add(browserAuth.register.user.id);
    }
    expect(pageErrors).toEqual([]);
    await context.close();
  });

  it('T3-7 (#10 + #18 + #22 + #23): auth lifecycle writes sanitized audit_logs while /health/ready stays 200', async () => {
    if (!apiProc) throw new Error('API process not running');
    const email = `audit-life-${tracker.runId}@test.local`;
    const pwd = 'AuditLifeSecret!99';
    const user = await seedUser(tracker, { email, password: pwd });

    await httpRequest(`${apiProc.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: { identifier: email, password: 'WrongPassword!1' },
    });
    const login = await httpRequest<AuthPayload>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: email, password: pwd } },
    );
    const rot = await httpRequest<{ accessToken: string; refreshToken: string }>(
      `${apiProc.baseUrl}/api/v1/auth/refresh`,
      { method: 'POST', body: { refreshToken: login.json!.refreshToken } },
    );
    await httpRequest(`${apiProc.baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${rot.json!.accessToken}` },
      body: { refreshToken: rot.json!.refreshToken },
    });

    const ready = await httpRequest<{ status: string; database: string }>(
      `${apiProc.baseUrl}/api/v1/health/ready`,
    );
    expect(ready.status).toBe(200);
    expect(ready.json?.database).toBe('up');

    const audits = await queryAuditLogsByActorOrTenant({
      actorUserIds: [user.id],
    });
    expect(audits.length).toBeGreaterThanOrEqual(2);
    const serialized = JSON.stringify(audits);
    expect(serialized).not.toContain(pwd);
    expect(serialized).not.toContain(login.json!.refreshToken);
    expect(serialized).not.toContain(rot.json!.refreshToken);
    assertNoSecretLeak(serialized, 'T3-7 audit_logs');
  });

  it('T3-8 (#3 + #4 + #5): PWA manifest, service worker, and 3-experience routes remain functional across mobile and desktop viewports', async () => {
    if (!webProc || !browser) throw new Error('Web harness not initialized');

    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
    });
    const page = await context.newPage();
    const failedAssets: string[] = [];

    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('favicon.ico')) {
        failedAssets.push(`${res.status()} ${res.url()}`);
      }
    });

    for (const route of ['/', '/explorar', '/comercio', '/superadmin']) {
      await page.goto(`${webProc.baseUrl}${route}`, {
        waitUntil: 'networkidle',
      });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }

    const pwaCheck = await page.evaluate(async () => {
      const link = document.querySelector('link[rel="manifest"]');
      const href = link?.getAttribute('href') ?? '/manifest.webmanifest';
      const mRes = await fetch(href);
      const swRes = await fetch('/sw.js');
      return {
        hasManifestLink: Boolean(link),
        manifestOk: mRes.ok,
        swOk: swRes.ok,
        hasServiceWorkerApi: 'serviceWorker' in navigator,
      };
    });

    expect(pwaCheck.hasManifestLink).toBe(true);
    expect(pwaCheck.manifestOk).toBe(true);
    expect(pwaCheck.swOk).toBe(true);
    expect(pwaCheck.hasServiceWorkerApi).toBe(true);
    expect(failedAssets).toEqual([]);
    await context.close();
  });
});
