import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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
  queryOtpChallengesByPhone,
  querySessionsByUserId,
  queryUsersByPhone,
  seedTenant,
  seedTenantMember,
  seedUser,
  type RunTracker,
} from '../harness/db.js';
import { assertNoSecretLeak } from '../harness/env.js';
import { httpRequest } from '../harness/http.js';
import { allocatePort } from '../harness/ports.js';
import {
  inspectWebDist,
  startWebPreview,
  type WebProcessHandle,
} from '../harness/web-process.js';

interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  user: {
    id: string;
    phone: string | null;
    email: string | null;
    fullName: string | null;
    isPlatformAdmin: boolean;
    memberships: Array<{
      tenantId: string;
      tenantSlug: string;
      role: string;
      status: string;
    }>;
  };
}

// Windows cold starts after a fresh build can take ~10-15s (antivirus scanning
// rebuilt dist/ and Prisma client). Allow headroom while still requiring a
// non-zero exit for crash checks.
const CRASH_EXIT_TIMEOUT_MS = 45000;
const PROD_STARTUP_TIMEOUT_MS = 45000;

async function startProdApiNonMock(): Promise<ApiProcessHandle> {
  const candidates = process.env['E2E_PROD_OTP_PROVIDER']
    ? [process.env['E2E_PROD_OTP_PROVIDER']]
    : ['disabled', 'noop', 'webhook', 'twilio', 'console'];

  const strongSecret = () => crypto.randomBytes(48).toString('hex');
  const errors: string[] = [];

  for (const provider of candidates) {
    try {
      return await startApiProcess({
        startupTimeoutMs: PROD_STARTUP_TIMEOUT_MS,
        envOverrides: {
          NODE_ENV: 'production',
          OTP_PROVIDER: provider,
          JWT_ACCESS_SECRET: strongSecret(),
          JWT_REFRESH_SECRET: strongSecret(),
          QR_SIGNING_SECRET: strongSecret(),
        },
      });
    } catch (err) {
      errors.push(`[OTP_PROVIDER=${provider}] ${(err as Error).message}`);
    }
  }
  throw new Error(
    `Failed to boot NODE_ENV=production with any non-mock OTP_PROVIDER (${candidates.join(', ')}):\n${errors.join('\n')}`,
  );
}

describe('Tier 4 - Real-World End-to-End Scenarios', () => {
  const tracker: RunTracker = createRunTracker('t4');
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
        NODE_ENV: 'development',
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

  it('T4-1 (#12, #15, #16, #17, #18, #21, #23, #24): Consumer onboarding, Ley 25.326 consents, rotation & reuse defense', async () => {
    if (!apiProc || !webProc || !browser) {
      throw new Error('Harness not initialized');
    }

    // 1. Open PWA without authentication across consumer routes -> /ingresar
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    for (const r of ['/', '/explorar', '/tarjetas', '/mi-qr', '/ingresar']) {
      const nav = await page.goto(`${webProc.baseUrl}${r}`, {
        waitUntil: 'networkidle',
      });
      expect(nav?.status()).toBe(200);
    }
    await context.close();

    // 2. Request OTP with raw phone
    const normalizedPhone = nextTestPhone(tracker);
    const rawPhone = `${normalizedPhone.slice(0, 4)} ${normalizedPhone.slice(4, 7)}-${normalizedPhone.slice(7)}`;
    const cursor = apiProc.getLogCursor();

    const otpReq = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/otp/request`, {
      method: 'POST',
      body: { phone: rawPhone, purpose: 'AUTH' },
    });
    expect([200, 201]).toContain(otpReq.status);
    const otpCode = apiProc.extractOtpCodeForPhone(normalizedPhone, cursor);

    // 3. Submit 1 wrong OTP (401), then valid OTP with TERMS + PRIVACY (true) and MARKETING (false)
    const wrongOtp = otpCode === '123456' ? '654321' : '123456';
    const wrongVerify = await httpRequest(
      `${apiProc.baseUrl}/api/v1/auth/otp/verify`,
      { method: 'POST', body: { phone: normalizedPhone, code: wrongOtp, purpose: 'AUTH' } },
    );
    expect(wrongVerify.status).toBe(401);

    const verify = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/otp/verify`,
      {
        method: 'POST',
        body: {
          phone: normalizedPhone,
          code: otpCode,
          purpose: 'AUTH',
          fullName: 'Lucia Gomez',
          consents: [
            { scope: 'TERMS', version: '1.0', granted: true },
            { scope: 'PRIVACY', version: '1.0', granted: true },
            { scope: 'MARKETING', version: '1.0', granted: false },
          ],
        },
      },
    );
    expect(verify.status).toBe(200);
    const userId = verify.json!.user.id;
    tracker.userIds.add(userId);
    const rt1 = verify.json!.refreshToken;

    // 4. Call /auth/me with accessToken
    const me = await httpRequest<{ user: { id: string; phone: string } }>(
      `${apiProc.baseUrl}/api/v1/auth/me`,
      { headers: { Authorization: `Bearer ${verify.json!.accessToken}` } },
    );
    expect(me.status).toBe(200);
    expect(me.json!.user.id).toBe(userId);
    expect(me.json!.user.phone).toBe(normalizedPhone);

    // 5. Rotate RT1 -> RT2
    const rot = await httpRequest<{ refreshToken: string }>(
      `${apiProc.baseUrl}/api/v1/auth/refresh`,
      { method: 'POST', body: { refreshToken: rt1 } },
    );
    expect(rot.status).toBe(200);
    const rt2 = rot.json!.refreshToken;

    // 6. Replay RT1 -> 401 and RT2 becomes 401
    const replay = await httpRequest(
      `${apiProc.baseUrl}/api/v1/auth/refresh`,
      { method: 'POST', body: { refreshToken: rt1 } },
    );
    expect(replay.status).toBe(401);

    const afterReuse = await httpRequest(
      `${apiProc.baseUrl}/api/v1/auth/refresh`,
      { method: 'POST', body: { refreshToken: rt2 } },
    );
    expect(afterReuse.status).toBe(401);

    // 7. Re-auth via new OTP (RT3) and logout allSessions -> RT3 revoked
    const c2 = apiProc.getLogCursor();
    await httpRequest(`${apiProc.baseUrl}/api/v1/auth/otp/request`, {
      method: 'POST',
      body: { phone: normalizedPhone, purpose: 'AUTH' },
    });
    const code2 = apiProc.extractOtpCodeForPhone(normalizedPhone, c2);
    const verify2 = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/otp/verify`,
      { method: 'POST', body: { phone: normalizedPhone, code: code2, purpose: 'AUTH' } },
    );
    expect(verify2.status).toBe(200);
    expect(verify2.json!.user.id).toBe(userId);

    const logoutAll = await httpRequest(
      `${apiProc.baseUrl}/api/v1/auth/logout`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${verify2.json!.accessToken}` },
        body: { allSessions: true },
      },
    );
    expect(logoutAll.status).toBe(200);

    const rt3Check = await httpRequest(
      `${apiProc.baseUrl}/api/v1/auth/refresh`,
      { method: 'POST', body: { refreshToken: verify2.json!.refreshToken } },
    );
    expect(rt3Check.status).toBe(401);

    // Verify DB integrity
    const users = await queryUsersByPhone(normalizedPhone);
    expect(users.length).toBe(1);
    const consents = await queryConsentsByUserId(userId);
    expect(consents.length).toBeGreaterThanOrEqual(3);
    const sessions = await querySessionsByUserId(userId);
    expect(
      sessions.every(
        (s) => getRowField(s, 'revoked_at', 'revokedAt') !== null,
      ),
    ).toBe(true);
    const challenges = await queryOtpChallengesByPhone(normalizedPhone);
    expect(
      challenges.every(
        (c) => getRowField(c, 'consumed_at', 'consumedAt') !== null,
      ),
    ).toBe(true);
    const audits = await queryAuditLogsByActorOrTenant({
      actorUserIds: [userId],
    });
    expect(audits.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(audits)).not.toContain(otpCode);
    expect(JSON.stringify(audits)).not.toContain(rt1);
  });

  it('T4-2 (#12, #13, #14, #18, #22, #24, #26, #27): Multi-tenant merchant isolation & role hierarchy', async () => {
    if (!apiProc) throw new Error('API process not running');
    const tenantA = await seedTenant(tracker, { name: 'Cafe Sur' });
    const tenantB = await seedTenant(tracker, { name: 'Panaderia Norte' });

    const pwd = 'TenantRoleHierarchy!1';
    const ownerEmail = `owner-a-${tracker.runId}@test.local`;
    const empPhone = nextTestPhone(tracker);
    const mgrEmail = `mgr-a-${tracker.runId}@test.local`;
    const ownerBEmail = `owner-b-${tracker.runId}@test.local`;

    const ownerA = await seedUser(tracker, { email: ownerEmail, password: pwd });
    const empA = await seedUser(tracker, { phone: empPhone, password: pwd });
    const mgrA = await seedUser(tracker, { email: mgrEmail, password: pwd });
    const ownerB = await seedUser(tracker, { email: ownerBEmail, password: pwd });

    await seedTenantMember(tracker, {
      tenantId: tenantA.id,
      userId: ownerA.id,
      role: 'OWNER',
    });
    await seedTenantMember(tracker, {
      tenantId: tenantA.id,
      userId: empA.id,
      role: 'EMPLOYEE',
    });
    await seedTenantMember(tracker, {
      tenantId: tenantA.id,
      userId: mgrA.id,
      role: 'MANAGER',
    });
    await seedTenantMember(tracker, {
      tenantId: tenantB.id,
      userId: ownerB.id,
      role: 'OWNER',
    });

    // 1. Owner A logs in with email; Employee A logs in with phone
    const lOwnerA = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: ownerEmail, password: pwd } },
    );
    const lEmpA = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: empPhone, password: pwd } },
    );
    const lMgrA = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: mgrEmail, password: pwd } },
    );
    expect(lOwnerA.status).toBe(200);
    expect(lEmpA.status).toBe(200);
    expect(lMgrA.status).toBe(200);

    // 2. Both Owner A and Employee A see only Tenant A in /auth/me
    const meOwnerA = await httpRequest<{
      memberships: Array<{ tenantId: string }>;
    }>(`${apiProc.baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${lOwnerA.json!.accessToken}` },
    });
    expect(meOwnerA.json!.memberships.map((m) => m.tenantId)).toEqual([
      tenantA.id,
    ]);

    // 3. Context allowed for Tenant A
    for (const token of [
      lOwnerA.json!.accessToken,
      lEmpA.json!.accessToken,
    ]) {
      const ctx = await httpRequest(
        `${apiProc.baseUrl}/api/v1/tenants/${tenantA.id}/context`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      expect(ctx.status).toBe(200);
    }

    // 4. Admin-check: OWNER=200, MANAGER=403, EMPLOYEE=403
    expect(
      (
        await httpRequest(
          `${apiProc.baseUrl}/api/v1/tenants/${tenantA.id}/admin-check`,
          { headers: { Authorization: `Bearer ${lOwnerA.json!.accessToken}` } },
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await httpRequest(
          `${apiProc.baseUrl}/api/v1/tenants/${tenantA.id}/admin-check`,
          { headers: { Authorization: `Bearer ${lMgrA.json!.accessToken}` } },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await httpRequest(
          `${apiProc.baseUrl}/api/v1/tenants/${tenantA.id}/admin-check`,
          { headers: { Authorization: `Bearer ${lEmpA.json!.accessToken}` } },
        )
      ).status,
    ).toBe(403);

    // 5. Cross-tenant isolation against Tenant B (with and without spoofed x-tenant-id)
    for (const token of [
      lOwnerA.json!.accessToken,
      lEmpA.json!.accessToken,
    ]) {
      const crossCtx = await httpRequest(
        `${apiProc.baseUrl}/api/v1/tenants/${tenantB.id}/context`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'x-tenant-id': tenantA.id,
          },
        },
      );
      expect(crossCtx.status).toBe(403);
    }

    // 6. Owner A logs out and refresh token fails
    await httpRequest(`${apiProc.baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${lOwnerA.json!.accessToken}` },
      body: { refreshToken: lOwnerA.json!.refreshToken },
    });
    const postLogout = await httpRequest(
      `${apiProc.baseUrl}/api/v1/auth/refresh`,
      { method: 'POST', body: { refreshToken: lOwnerA.json!.refreshToken } },
    );
    expect(postLogout.status).toBe(401);
  });

  it('T4-3 (#4, #12, #22, #26, #27): Superadmin governance & strict PlatformAdminGuard vs TenantMemberGuard separation', async () => {
    if (!apiProc || !webProc || !browser) {
      throw new Error('Harness not initialized');
    }
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    const superNav = await page.goto(`${webProc.baseUrl}/superadmin`, {
      waitUntil: 'networkidle',
    });
    expect(superNav?.status()).toBe(200);
    await context.close();

    const pwd = 'SuperGov!2026';
    const superEmail = `super-t4-${tracker.runId}@test.local`;
    const ownerEmail = `owner-t4-${tracker.runId}@test.local`;
    const consumerPhone = nextTestPhone(tracker);

    await seedUser(tracker, {
      email: superEmail,
      password: pwd,
      isPlatformAdmin: true,
      status: 'ACTIVE',
    });
    const owner = await seedUser(tracker, {
      email: ownerEmail,
      password: pwd,
      isPlatformAdmin: false,
    });
    const tenant = await seedTenant(tracker);
    await seedTenantMember(tracker, {
      tenantId: tenant.id,
      userId: owner.id,
      role: 'OWNER',
    });

    const superLogin = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: superEmail, password: pwd } },
    );
    const ownerLogin = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: ownerEmail, password: pwd } },
    );

    const cOtp = apiProc.getLogCursor();
    await httpRequest(`${apiProc.baseUrl}/api/v1/auth/otp/request`, {
      method: 'POST',
      body: { phone: consumerPhone, purpose: 'AUTH' },
    });
    const code = apiProc.extractOtpCodeForPhone(consumerPhone, cOtp);
    const consumerLogin = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/otp/verify`,
      { method: 'POST', body: { phone: consumerPhone, code, purpose: 'AUTH' } },
    );
    tracker.userIds.add(consumerLogin.json!.user.id);

    // Superadmin passes platform-check (200), non-admins fail (403)
    expect(
      (
        await httpRequest(`${apiProc.baseUrl}/api/v1/admin/platform-check`, {
          headers: {
            Authorization: `Bearer ${superLogin.json!.accessToken}`,
          },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await httpRequest(`${apiProc.baseUrl}/api/v1/admin/platform-check`, {
          headers: {
            Authorization: `Bearer ${ownerLogin.json!.accessToken}`,
          },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await httpRequest(`${apiProc.baseUrl}/api/v1/admin/platform-check`, {
          headers: {
            Authorization: `Bearer ${consumerLogin.json!.accessToken}`,
          },
        })
      ).status,
    ).toBe(403);

    // Superadmin does NOT implicitly bypass TenantMemberGuard when not a member of Tenant A
    const superTenantCtx = await httpRequest(
      `${apiProc.baseUrl}/api/v1/tenants/${tenant.id}/context`,
      {
        headers: { Authorization: `Bearer ${superLogin.json!.accessToken}` },
      },
    );
    expect(superTenantCtx.status).toBe(403);
  });

  it('T4-4 (#1, #7, #8, #9, #10, #20): Production hardening (mock OTP block, Swagger 404, Helmet/CORS, DB unreachable 503)', async () => {
    const strongSecret = () => crypto.randomBytes(48).toString('hex');

    // 1. NODE_ENV=production + OTP_PROVIDER=mock crashes immediately
    const mockInProd = await startApiProcess({
      expectCrash: true,
      envOverrides: {
        NODE_ENV: 'production',
        OTP_PROVIDER: 'mock',
        JWT_ACCESS_SECRET: strongSecret(),
        JWT_REFRESH_SECRET: strongSecret(),
        QR_SIGNING_SECRET: strongSecret(),
      },
    });
    const mockExit = await mockInProd.waitForExit(CRASH_EXIT_TIMEOUT_MS);
    expect(mockExit.code).not.toBe(0);

    // 2 & 3. NODE_ENV=production + non-mock provider -> Swagger 404, /live 200, Helmet, disallowed CORS blocked
    const prodApi = await startProdApiNonMock();
    try {
      const docs = await httpRequest(`${prodApi.baseUrl}/api/docs`);
      const docsJson = await httpRequest(`${prodApi.baseUrl}/api/docs-json`);
      expect(docs.status).toBe(404);
      expect(docsJson.status).toBe(404);

      const live = await httpRequest(`${prodApi.baseUrl}/api/v1/health/live`, {
        headers: { Origin: 'https://malicious.example' },
      });
      expect(live.status).toBe(200);
      expect(live.headers.get('x-content-type-options')).toBe('nosniff');
      expect(live.headers.get('access-control-allow-origin')).not.toBe(
        'https://malicious.example',
      );
      expect(live.headers.get('access-control-allow-origin')).not.toBe('*');
    } finally {
      await prodApi.stop();
    }

    // 4. Unreachable MySQL port -> /live 200, /ready 503 without secret leak
    const deadPort = await allocatePort('127.0.0.1');
    const dbDownApi = await startApiProcess({
      envOverrides: {
        NODE_ENV: 'development',
        OTP_PROVIDER: 'mock',
        DB_HOST: '127.0.0.1',
        DB_PORT: String(deadPort),
        DATABASE_URL: `mysql://u:LeakTestSecretPass@127.0.0.1:${deadPort}/sellos_app`,
      },
    });
    try {
      const live = await httpRequest(`${dbDownApi.baseUrl}/api/v1/health/live`);
      const ready = await httpRequest<{ status: string; database: string }>(
        `${dbDownApi.baseUrl}/api/v1/health/ready`,
      );
      expect(live.status).toBe(200);
      expect(ready.status).toBe(503);
      expect(ready.json?.database).toBe('down');
      expect(ready.text).not.toContain('LeakTestSecretPass');
      assertNoSecretLeak(ready.text, 'T4-4 db down ready response');
    } finally {
      await dbDownApi.stop();
    }
  }, 180000);

  it('T4-5 (#12, #14, #15, #21, #22, #23, #24, #26): Dual-role central identity across two independent device sessions', async () => {
    if (!apiProc) throw new Error('API process not running');
    const phone = nextTestPhone(tracker);
    const email = `dual-device-${tracker.runId}@test.local`;
    const pwd = 'DualDevice!2026';

    const user = await seedUser(tracker, { phone, email, password: pwd });
    const tenant = await seedTenant(tracker, { name: 'Comercio Dual Device' });
    await seedTenantMember(tracker, {
      tenantId: tenant.id,
      userId: user.id,
      role: 'ADMIN',
    });

    // Session 1: Consumer phone OTP
    const cursor = apiProc.getLogCursor();
    await httpRequest(`${apiProc.baseUrl}/api/v1/auth/otp/request`, {
      method: 'POST',
      body: { phone, purpose: 'AUTH' },
    });
    const otp = apiProc.extractOtpCodeForPhone(phone, cursor);
    const otpSession = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/otp/verify`,
      { method: 'POST', body: { phone, code: otp, purpose: 'AUTH' } },
    );
    expect(otpSession.status).toBe(200);
    expect(otpSession.json!.user.id).toBe(user.id);

    // Session 2: Merchant staff Argon2id login
    const staffSession = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: email, password: pwd } },
    );
    expect(staffSession.status).toBe(200);
    expect(staffSession.json!.user.id).toBe(user.id);

    // Both sessions share user_sessions for same userId with distinct tokenFamilyIds
    const sessions = await querySessionsByUserId(user.id);
    expect(sessions.length).toBe(2);
    const families = new Set(
      sessions.map((s) =>
        getRowField<string>(s, 'token_family_id', 'tokenFamilyId'),
      ),
    );
    expect(families.size).toBe(2);

    // Revoke ONLY Session 1 (OTP session); Session 2 (staff) keeps working & rotating
    await httpRequest(`${apiProc.baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${otpSession.json!.accessToken}` },
      body: { refreshToken: otpSession.json!.refreshToken },
    });

    const rot1 = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      body: { refreshToken: otpSession.json!.refreshToken },
    });
    expect(rot1.status).toBe(401);

    const rot2 = await httpRequest<{ accessToken: string }>(
      `${apiProc.baseUrl}/api/v1/auth/refresh`,
      { method: 'POST', body: { refreshToken: staffSession.json!.refreshToken } },
    );
    expect(rot2.status).toBe(200);

    const adminCheck = await httpRequest(
      `${apiProc.baseUrl}/api/v1/tenants/${tenant.id}/admin-check`,
      { headers: { Authorization: `Bearer ${rot2.json!.accessToken}` } },
    );
    expect(adminCheck.status).toBe(200);
  });

  it('T4-6 (#1, #3, #4, #5): Consumer unauthenticated PWA exploration, installability & bundle secret hygiene', async () => {
    if (!webProc || !browser) throw new Error('Web harness not initialized');

    // 1. Inspect dist bundle for zero leaked .env secrets
    const dist = inspectWebDist();
    for (const filePath of dist.assetFiles) {
      if (/\.(js|css|html|json|webmanifest|svg)$/i.test(filePath)) {
        assertNoSecretLeak(
          fs.readFileSync(filePath, 'utf8'),
          `T4-6 bundle ${path.basename(filePath)}`,
        );
      }
    }

    // 2. Navigate all consumer routes unauthenticated on mobile viewport without JS errors or overflow
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    for (const route of ['/', '/explorar', '/tarjetas', '/mi-qr', '/perfil', '/ingresar']) {
      const res = await page.goto(`${webProc.baseUrl}${route}`, {
        waitUntil: 'networkidle',
      });
      expect(res?.status()).toBe(200);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }

    // 3. Verify PWA manifest, icons, and SW registration capability
    const manifestRes = await httpRequest<{
      name?: string;
      icons?: Array<{ src: string }>;
    }>(`${webProc.baseUrl}/manifest.webmanifest`);
    expect(manifestRes.status).toBe(200);
    for (const icon of manifestRes.json?.icons ?? []) {
      const iconRes = await httpRequest(
        new URL(icon.src, webProc.baseUrl).href,
      );
      expect(iconRes.status).toBe(200);
    }

    const swRes = await httpRequest(`${webProc.baseUrl}/sw.js`);
    expect(swRes.status).toBe(200);
    expect(errors).toEqual([]);
    await context.close();
  });
});
