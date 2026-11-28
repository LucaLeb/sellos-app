import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  startApiProcess,
  type ApiProcessHandle,
} from '../harness/api-process.js';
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

interface OtpRequestResponse {
  challengeId: string;
  expiresAt: string;
  expiresInSeconds: number;
}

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

function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) {
    throw new Error('Invalid JWT format');
  }
  const jsonStr = Buffer.from(parts[1], 'base64url').toString('utf8');
  return JSON.parse(jsonStr) as Record<string, unknown>;
}

describe('Tier 1 - Area E: Hybrid Auth (OTP, Argon2id, Sessions & Throttling)', () => {
  const tracker: RunTracker = createRunTracker('t1e');
  let apiProc: ApiProcessHandle | null = null;

  beforeAll(async () => {
    apiProc = await startApiProcess({
      envOverrides: {
        NODE_ENV: 'test',
        OTP_PROVIDER: 'mock',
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

  it('T1-E1 (#20, #21): POST /auth/otp/request normalizes E.164 phone, stores hashed challenge, and never leaks plaintext OTP in HTTP body', async () => {
    if (!apiProc) throw new Error('API process not running');
    const normalizedPhone = nextTestPhone(tracker);
    // Format as raw phone with spaces and hyphens
    const rawPhone = `${normalizedPhone.slice(0, 4)} ${normalizedPhone.slice(4, 7)}-${normalizedPhone.slice(7)}`;

    const cursor = apiProc.getLogCursor();
    const res = await httpRequest<OtpRequestResponse>(
      `${apiProc.baseUrl}/api/v1/auth/otp/request`,
      {
        method: 'POST',
        body: { phone: rawPhone, purpose: 'AUTH' },
      },
    );

    expect([200, 201]).toContain(res.status);
    expect(res.json).not.toBeNull();
    expect(typeof res.json!.challengeId).toBe('string');
    expect(typeof res.json!.expiresAt).toBe('string');
    expect(typeof res.json!.expiresInSeconds).toBe('number');

    const capturedCode = apiProc.extractOtpCodeForPhone(
      normalizedPhone,
      cursor,
    );
    expect(res.text).not.toContain(capturedCode);

    const challenges = await queryOtpChallengesByPhone(normalizedPhone);
    expect(challenges.length).toBeGreaterThanOrEqual(1);
    const latest = challenges[0]!;
    expect(getRowField<string>(latest, 'phone')).toBe(normalizedPhone);
    const codeHash = getRowField<string>(latest, 'code_hash', 'codeHash');
    expect(typeof codeHash).toBe('string');
    expect(codeHash).not.toBe(capturedCode);
  });

  it('T1-E2 (#21): POST /auth/otp/verify creates new consumer user, persists Ley 25.326 consents, session, and audit log', async () => {
    if (!apiProc) throw new Error('API process not running');
    const phone = nextTestPhone(tracker);
    const cursor = apiProc.getLogCursor();

    const reqRes = await httpRequest<OtpRequestResponse>(
      `${apiProc.baseUrl}/api/v1/auth/otp/request`,
      {
        method: 'POST',
        body: { phone, purpose: 'AUTH' },
      },
    );
    expect([200, 201]).toContain(reqRes.status);

    const code = apiProc.extractOtpCodeForPhone(phone, cursor);
    const verifyRes = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/otp/verify`,
      {
        method: 'POST',
        body: {
          phone,
          code,
          purpose: 'AUTH',
          fullName: 'Consumidor Prueba E2',
          consents: [
            { scope: 'TERMS', version: '1.0', granted: true },
            { scope: 'PRIVACY', version: '1.0', granted: true },
            { scope: 'MARKETING', version: '1.0', granted: false },
          ],
        },
      },
    );

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.json).not.toBeNull();
    expect(typeof verifyRes.json!.accessToken).toBe('string');
    expect(typeof verifyRes.json!.refreshToken).toBe('string');
    expect(typeof verifyRes.json!.expiresIn).toBe('string');
    expect(verifyRes.json!.user.phone).toBe(phone);
    expect(verifyRes.json!.user.isPlatformAdmin).toBe(false);
    tracker.userIds.add(verifyRes.json!.user.id);

    const users = await queryUsersByPhone(phone);
    expect(users.length).toBe(1);

    const consents = await queryConsentsByUserId(verifyRes.json!.user.id);
    expect(consents.length).toBeGreaterThanOrEqual(3);

    const sessions = await querySessionsByUserId(verifyRes.json!.user.id);
    expect(sessions.length).toBe(1);

    const challenges = await queryOtpChallengesByPhone(phone);
    expect(
      getRowField(challenges[0]!, 'consumed_at', 'consumedAt'),
    ).not.toBeNull();

    const audits = await queryAuditLogsByActorOrTenant({
      actorUserIds: [verifyRes.json!.user.id],
    });
    expect(audits.length).toBeGreaterThanOrEqual(1);
    assertNoSecretLeak(verifyRes.text, 'T1-E2 otp/verify');
  });

  it('T1-E3 (#21): verifying OTP for an existing consumer reuses central users row without creating duplicates', async () => {
    if (!apiProc) throw new Error('API process not running');
    const phone = nextTestPhone(tracker);

    const c1 = apiProc.getLogCursor();
    await httpRequest(`${apiProc.baseUrl}/api/v1/auth/otp/request`, {
      method: 'POST',
      body: { phone, purpose: 'AUTH' },
    });
    const code1 = apiProc.extractOtpCodeForPhone(phone, c1);
    const v1 = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/otp/verify`,
      {
        method: 'POST',
        body: { phone, code: code1, purpose: 'AUTH' },
      },
    );
    expect(v1.status).toBe(200);
    const firstUserId = v1.json!.user.id;
    tracker.userIds.add(firstUserId);

    const c2 = apiProc.getLogCursor();
    await httpRequest(`${apiProc.baseUrl}/api/v1/auth/otp/request`, {
      method: 'POST',
      body: { phone, purpose: 'AUTH' },
    });
    const code2 = apiProc.extractOtpCodeForPhone(phone, c2);
    const v2 = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/otp/verify`,
      {
        method: 'POST',
        body: { phone, code: code2, purpose: 'AUTH' },
      },
    );
    expect(v2.status).toBe(200);
    expect(v2.json!.user.id).toBe(firstUserId);

    const users = await queryUsersByPhone(phone);
    expect(users.length).toBe(1);
  });

  it('T1-E4 (#22): staff/admin login via email + Argon2id password returns tokens and memberships without passwordHash', async () => {
    if (!apiProc) throw new Error('API process not running');
    const password = 'StaffSecretPassword!99';
    const email = `owner-${tracker.runId}@test.local`;
    const user = await seedUser(tracker, {
      email,
      password,
      isPlatformAdmin: false,
    });
    const tenant = await seedTenant(tracker);
    await seedTenantMember(tracker, {
      tenantId: tenant.id,
      userId: user.id,
      role: 'OWNER',
    });

    const res = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      {
        method: 'POST',
        body: { identifier: email, password },
      },
    );

    expect(res.status).toBe(200);
    expect(res.json!.user.id).toBe(user.id);
    expect(res.json!.user.memberships.length).toBe(1);
    expect(res.json!.user.memberships[0]?.role).toBe('OWNER');
    expect(res.text).not.toContain('passwordHash');
    expect(res.text).not.toContain('$argon2id$');
  });

  it('T1-E5 (#22): staff/admin login via raw phone + Argon2id password succeeds', async () => {
    if (!apiProc) throw new Error('API process not running');
    const password = 'EmployeePassword!42';
    const phone = nextTestPhone(tracker);
    const rawPhone = `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}`;
    const user = await seedUser(tracker, {
      phone,
      email: null,
      password,
    });

    const res = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      {
        method: 'POST',
        body: { identifier: rawPhone, password },
      },
    );

    expect(res.status).toBe(200);
    expect(res.json!.user.id).toBe(user.id);
    expect(typeof res.json!.accessToken).toBe('string');
  });

  it('T1-E6 (#23): accessToken JWT has short TTL and authorizes GET /api/v1/auth/me', async () => {
    if (!apiProc) throw new Error('API process not running');
    const password = 'JwtCheckPassword!1';
    const email = `jwt-${tracker.runId}@test.local`;
    const user = await seedUser(tracker, { email, password });

    const loginRes = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      {
        method: 'POST',
        body: { identifier: email, password },
      },
    );
    expect(loginRes.status).toBe(200);

    const payload = decodeJwtPayload(loginRes.json!.accessToken);
    expect(payload['sub']).toBe(user.id);
    expect(typeof payload['exp']).toBe('number');
    expect(typeof payload['iat']).toBe('number');
    const ttlSeconds = Number(payload['exp']) - Number(payload['iat']);
    expect(ttlSeconds).toBeGreaterThan(0);
    expect(ttlSeconds).toBeLessThanOrEqual(3600);

    const meRes = await httpRequest<{ user: { id: string } }>(
      `${apiProc.baseUrl}/api/v1/auth/me`,
      {
        headers: { Authorization: `Bearer ${loginRes.json!.accessToken}` },
      },
    );
    expect(meRes.status).toBe(200);
    expect(meRes.json!.user.id).toBe(user.id);
  });

  it('T1-E7 (#23): POST /auth/refresh performs atomic rotation in same tokenFamilyId with hashed tokenHash', async () => {
    if (!apiProc) throw new Error('API process not running');
    const password = 'RotatePassword!77';
    const email = `rotate-${tracker.runId}@test.local`;
    const user = await seedUser(tracker, { email, password });

    const loginRes = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      {
        method: 'POST',
        body: { identifier: email, password },
      },
    );
    expect(loginRes.status).toBe(200);
    const rt1 = loginRes.json!.refreshToken;

    const refreshRes = await httpRequest<{
      accessToken: string;
      refreshToken: string;
      expiresIn: string;
    }>(`${apiProc.baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      body: { refreshToken: rt1 },
    });

    expect(refreshRes.status).toBe(200);
    const rt2 = refreshRes.json!.refreshToken;
    expect(typeof rt2).toBe('string');
    expect(rt2).not.toBe(rt1);

    const sessions = await querySessionsByUserId(user.id);
    expect(sessions.length).toBe(2);

    const oldSession = sessions.find(
      (s) => getRowField(s, 'replaced_by_session_id', 'replacedBySessionId') !== null,
    );
    const newSession = sessions.find(
      (s) => getRowField(s, 'replaced_by_session_id', 'replacedBySessionId') === null,
    );

    expect(oldSession).toBeDefined();
    expect(newSession).toBeDefined();
    expect(getRowField(oldSession!, 'revoked_at', 'revokedAt')).not.toBeNull();
    expect(
      getRowField(oldSession!, 'replaced_by_session_id', 'replacedBySessionId'),
    ).toBe(getRowField(newSession!, 'id'));
    expect(
      getRowField(oldSession!, 'token_family_id', 'tokenFamilyId'),
    ).toBe(getRowField(newSession!, 'token_family_id', 'tokenFamilyId'));
    expect(getRowField(newSession!, 'token_hash', 'tokenHash')).not.toBe(rt2);
  });

  it('T1-E8 (#24): POST /auth/logout with refreshToken revokes only that session while keeping 2nd session active', async () => {
    if (!apiProc) throw new Error('API process not running');
    const password = 'LogoutSingle!88';
    const email = `logout1-${tracker.runId}@test.local`;
    await seedUser(tracker, { email, password });

    const s1 = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: email, password } },
    );
    const s2 = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: email, password } },
    );
    expect(s1.status).toBe(200);
    expect(s2.status).toBe(200);

    const logoutRes = await httpRequest<{ revoked: boolean }>(
      `${apiProc.baseUrl}/api/v1/auth/logout`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${s1.json!.accessToken}` },
        body: { refreshToken: s1.json!.refreshToken },
      },
    );
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.json?.revoked).toBe(true);

    const r1 = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      body: { refreshToken: s1.json!.refreshToken },
    });
    expect(r1.status).toBe(401);

    const r2 = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      body: { refreshToken: s2.json!.refreshToken },
    });
    expect(r2.status).toBe(200);
  });

  it('T1-E9 (#24): POST /auth/logout with allSessions=true revokes every session and logs audit event', async () => {
    if (!apiProc) throw new Error('API process not running');
    const password = 'LogoutAll!99';
    const email = `logout-all-${tracker.runId}@test.local`;
    const user = await seedUser(tracker, { email, password });

    const s1 = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: email, password } },
    );
    const s2 = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      { method: 'POST', body: { identifier: email, password } },
    );

    const logoutAllRes = await httpRequest<{ revoked: boolean }>(
      `${apiProc.baseUrl}/api/v1/auth/logout`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${s1.json!.accessToken}` },
        body: { allSessions: true },
      },
    );
    expect(logoutAllRes.status).toBe(200);
    expect(logoutAllRes.json?.revoked).toBe(true);

    const r1 = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      body: { refreshToken: s1.json!.refreshToken },
    });
    const r2 = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      body: { refreshToken: s2.json!.refreshToken },
    });
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);

    const audits = await queryAuditLogsByActorOrTenant({
      actorUserIds: [user.id],
    });
    expect(audits.length).toBeGreaterThanOrEqual(1);
  });

  it('T1-E10 (#25): endpoint-specific @Throttle returns 429 on rapid bursts to /auth/otp/request and /auth/login', async () => {
    // Dedicated isolated API process so throttle buckets do not affect sibling tests
    const isolatedApi = await startApiProcess({
      envOverrides: {
        NODE_ENV: 'test',
        OTP_PROVIDER: 'mock',
      },
    });

    try {
      const phone = nextTestPhone(tracker);
      let otpHit429 = false;
      for (let i = 0; i < 25; i++) {
        const res = await httpRequest(
          `${isolatedApi.baseUrl}/api/v1/auth/otp/request`,
          {
            method: 'POST',
            body: { phone, purpose: 'AUTH' },
          },
        );
        if (res.status === 429) {
          otpHit429 = true;
          break;
        }
      }
      expect(otpHit429).toBe(true);

      let loginHit429 = false;
      for (let i = 0; i < 25; i++) {
        const res = await httpRequest(
          `${isolatedApi.baseUrl}/api/v1/auth/login`,
          {
            method: 'POST',
            body: {
              identifier: `nonexistent-${i}@test.local`,
              password: 'WrongPassword123!',
            },
          },
        );
        if (res.status === 429) {
          loginHit429 = true;
          break;
        }
      }
      expect(loginHit429).toBe(true);
    } finally {
      await isolatedApi.stop();
    }
  });
});

describe('Tier 1 - Area F: Multi-Tenant & Platform Admin Authorization', () => {
  const tracker: RunTracker = createRunTracker('t1f');
  let apiProc: ApiProcessHandle | null = null;

  beforeAll(async () => {
    apiProc = await startApiProcess({
      envOverrides: {
        NODE_ENV: 'test',
        OTP_PROVIDER: 'mock',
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

  async function loginEmail(email: string, password: string): Promise<string> {
    if (!apiProc) throw new Error('API process not running');
    const res = await httpRequest<AuthResponse>(
      `${apiProc.baseUrl}/api/v1/auth/login`,
      {
        method: 'POST',
        body: { identifier: email, password },
      },
    );
    expect(res.status).toBe(200);
    return res.json!.accessToken;
  }

  it('T1-F1 (#26): GET /api/v1/auth/me returns central user and all tenant memberships', async () => {
    if (!apiProc) throw new Error('API process not running');
    const pwd = 'MultiRole!123';
    const email = `multi-${tracker.runId}@test.local`;
    const user = await seedUser(tracker, { email, password: pwd });
    const tA = await seedTenant(tracker, { name: 'Comercio Alfa' });
    const tB = await seedTenant(tracker, { name: 'Comercio Beta' });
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

    const token = await loginEmail(email, pwd);
    const meRes = await httpRequest<{
      user: { id: string };
      memberships: Array<{
        tenantId: string;
        tenantSlug: string;
        tenantName: string;
        role: string;
        status: string;
      }>;
    }>(`${apiProc.baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(meRes.status).toBe(200);
    expect(meRes.json!.user.id).toBe(user.id);
    expect(meRes.json!.memberships.length).toBe(2);
    const byId = new Map(
      meRes.json!.memberships.map((m) => [m.tenantId, m]),
    );
    expect(byId.get(tA.id)?.role).toBe('OWNER');
    expect(byId.get(tA.id)?.tenantSlug).toBe(tA.slug);
    expect(byId.get(tB.id)?.role).toBe('EMPLOYEE');
    expect(byId.get(tB.id)?.tenantSlug).toBe(tB.slug);
  });

  it('T1-F2 (#26): GET /tenants/:tenantId/context allows active EMPLOYEE of that tenant', async () => {
    if (!apiProc) throw new Error('API process not running');
    const pwd = 'EmpPassword!1';
    const email = `emp-ctx-${tracker.runId}@test.local`;
    const emp = await seedUser(tracker, { email, password: pwd });
    const tenant = await seedTenant(tracker);
    await seedTenantMember(tracker, {
      tenantId: tenant.id,
      userId: emp.id,
      role: 'EMPLOYEE',
    });

    const token = await loginEmail(email, pwd);
    const res = await httpRequest(
      `${apiProc.baseUrl}/api/v1/tenants/${tenant.id}/context`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(res.status).toBe(200);
  });

  it('T1-F3 (#26): GET /tenants/:tenantId/context allows OWNER, ADMIN, and MANAGER', async () => {
    if (!apiProc) throw new Error('API process not running');
    const tenant = await seedTenant(tracker);
    const pwd = 'RolePassword!1';

    for (const role of ['OWNER', 'ADMIN', 'MANAGER'] as const) {
      const email = `ctx-${role.toLowerCase()}-${tracker.runId}@test.local`;
      const u = await seedUser(tracker, { email, password: pwd });
      await seedTenantMember(tracker, {
        tenantId: tenant.id,
        userId: u.id,
        role,
      });
      const token = await loginEmail(email, pwd);
      const res = await httpRequest(
        `${apiProc.baseUrl}/api/v1/tenants/${tenant.id}/context`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      expect(res.status).toBe(200);
    }
  });

  it('T1-F4 (#26): GET /tenants/:tenantId/admin-check allows OWNER and ADMIN', async () => {
    if (!apiProc) throw new Error('API process not running');
    const tenant = await seedTenant(tracker);
    const pwd = 'AdminCheck!1';

    for (const role of ['OWNER', 'ADMIN'] as const) {
      const email = `adm-${role.toLowerCase()}-${tracker.runId}@test.local`;
      const u = await seedUser(tracker, { email, password: pwd });
      await seedTenantMember(tracker, {
        tenantId: tenant.id,
        userId: u.id,
        role,
      });
      const token = await loginEmail(email, pwd);
      const res = await httpRequest(
        `${apiProc.baseUrl}/api/v1/tenants/${tenant.id}/admin-check`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      expect(res.status).toBe(200);
    }
  });

  it('T1-F5 (#26): GET /tenants/:tenantId/admin-check denies MANAGER and EMPLOYEE with 403', async () => {
    if (!apiProc) throw new Error('API process not running');
    const tenant = await seedTenant(tracker);
    const pwd = 'DenyAdmin!1';

    for (const role of ['MANAGER', 'EMPLOYEE'] as const) {
      const email = `deny-${role.toLowerCase()}-${tracker.runId}@test.local`;
      const u = await seedUser(tracker, { email, password: pwd });
      await seedTenantMember(tracker, {
        tenantId: tenant.id,
        userId: u.id,
        role,
      });
      const token = await loginEmail(email, pwd);
      const res = await httpRequest(
        `${apiProc.baseUrl}/api/v1/tenants/${tenant.id}/admin-check`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      expect(res.status).toBe(403);
    }
  });

  it('T1-F6 (#26): GET /admin/platform-check allows active isPlatformAdmin user', async () => {
    if (!apiProc) throw new Error('API process not running');
    const pwd = 'SuperAdmin!999';
    const email = `super-${tracker.runId}@test.local`;
    await seedUser(tracker, {
      email,
      password: pwd,
      isPlatformAdmin: true,
      status: 'ACTIVE',
    });

    const token = await loginEmail(email, pwd);
    const res = await httpRequest(
      `${apiProc.baseUrl}/api/v1/admin/platform-check`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(res.status).toBe(200);
  });

  it('T1-F7 (#27): OWNER of Tenant A cannot access Tenant B /context or /admin-check (strict 403)', async () => {
    if (!apiProc) throw new Error('API process not running');
    const pwd = 'Isolation!999';
    const email = `owner-iso-${tracker.runId}@test.local`;
    const ownerA = await seedUser(tracker, { email, password: pwd });
    const tenantA = await seedTenant(tracker, { name: 'Tenant A' });
    const tenantB = await seedTenant(tracker, { name: 'Tenant B' });
    await seedTenantMember(tracker, {
      tenantId: tenantA.id,
      userId: ownerA.id,
      role: 'OWNER',
    });

    const token = await loginEmail(email, pwd);

    const ctxB = await httpRequest(
      `${apiProc.baseUrl}/api/v1/tenants/${tenantB.id}/context`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(ctxB.status).toBe(403);

    const admB = await httpRequest(
      `${apiProc.baseUrl}/api/v1/tenants/${tenantB.id}/admin-check`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(admB.status).toBe(403);
  });
});
