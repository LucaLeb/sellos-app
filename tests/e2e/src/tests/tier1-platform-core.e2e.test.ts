import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  killProcessTree,
  startApiProcess,
  type ApiProcessHandle,
} from '../harness/api-process.js';
import {
  launchBrowser,
  resolveBrowserExecutable,
} from '../harness/browser.js';
import {
  cleanupTestFixtures,
  closeDbPool,
  createRunTracker,
  getDatabaseTables,
  getRowField,
  getTableColumnMap,
  nextTestPhone,
  nextTestSlug,
  pingDatabase,
  queryOtpChallengeById,
  seedAuditLog,
  seedConsent,
  seedOtpChallenge,
  seedTenant,
  seedTenantMember,
  seedUser,
  seedUserSession,
  type RunTracker,
} from '../harness/db.js';
import {
  assertNoSecretLeak,
  buildApiEnv,
  getConfiguredCorsOrigin,
  REPO_ROOT,
} from '../harness/env.js';
import { httpRequest } from '../harness/http.js';
import { allocatePort } from '../harness/ports.js';
import {
  inspectWebDist,
  startWebPreview,
  type WebProcessHandle,
} from '../harness/web-process.js';

async function runCommandAsync(
  command: string,
  args: string[],
  cwd = REPO_ROOT,
  timeoutMs = 120000,
  env?: Record<string, string>,
): Promise<{ status: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      shell: true,
      windowsHide: true,
      ...(env ? { env } : {}),
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;
    child.stdout?.on('data', (chunk: Buffer | string) => {
      stdout += chunk.toString();
    });
    child.stderr?.on('data', (chunk: Buffer | string) => {
      stderr += chunk.toString();
    });
    const timer = setTimeout(() => {
      timedOut = true;
      void killProcessTree(child).finally(() => {
        if (!settled) {
          settled = true;
          reject(
            new Error(
              `Command "${command} ${args.join(' ')}" timed out after ${timeoutMs}ms`,
            ),
          );
        }
      });
    }, timeoutMs);
    child.once('error', (err) => {
      clearTimeout(timer);
      if (timedOut || settled) return;
      settled = true;
      reject(err);
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      if (timedOut || settled) return;
      settled = true;
      resolve({ status: code, stdout, stderr });
    });
  });
}

async function runRepoNpm(args: string[], timeoutMs = 2_400_000) {
  return runCommandAsync('npm', args, REPO_ROOT, timeoutMs);
}

function listFilesRecursive(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

describe('Tier 1 - Area A: Monorepo, Shared Packages & Step 4 Omission', () => {
  afterAll(async () => {
    await closeDbPool();
  });

  it('T1-A1 (#1): omits all Dockerfiles, docker-compose, and Nginx configs', () => {
    const allFiles = listFilesRecursive(REPO_ROOT).map((f) =>
      path.relative(REPO_ROOT, f).replace(/\\/g, '/'),
    );

    const forbiddenDockerNginx = allFiles.filter((rel) => {
      const base = path.basename(rel).toLowerCase();
      if (base.startsWith('dockerfile') || base.startsWith('docker-compose')) {
        return true;
      }
      if (rel.startsWith('infrastructure/docker/') && base !== '.gitkeep') {
        return true;
      }
      if (rel.startsWith('infrastructure/nginx/') && base !== '.gitkeep') {
        return true;
      }
      if (base.endsWith('.nginx.conf') || base === 'nginx.conf') {
        return true;
      }
      return false;
    });

    expect(forbiddenDockerNginx).toEqual([]);
  });

  it('T1-A2 (#1): keeps .env gitignored without secret tracking and confirms MySQL 8 + Chrome readiness', async () => {
    const checkIgnore = execSync('git check-ignore -v .env', {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    }).trim();
    expect(checkIgnore).toContain('.gitignore');
    expect(checkIgnore).toContain('.env');

    const trackedDotEnv = execSync('git ls-files .env .env.*', {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    })
      .trim()
      .split(/\r?\n/)
      .filter(Boolean);
    expect(trackedDotEnv.filter((f) => f !== '.env.example')).toEqual([]);

    const statusEnv = execSync('git status --porcelain .env .env.*', {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    })
      .trim()
      .split(/\r?\n/)
      .filter(Boolean);
    expect(statusEnv.some((line) => line.trim().endsWith('.env'))).toBe(false);

    const examplePath = path.join(REPO_ROOT, '.env.example');
    expect(fs.existsSync(examplePath)).toBe(true);
    assertNoSecretLeak(fs.readFileSync(examplePath, 'utf8'), '.env.example');

    // Preflight native Windows 10 MySQL 8 sellos_app + local Chrome availability
    const dbReachable = await pingDatabase();
    expect(dbReachable).toBe(true);

    const browserExe = resolveBrowserExecutable();
    expect(fs.existsSync(browserExe)).toBe(true);
  });

  it('T1-A3 (#2): builds and typechecks root workspaces with ESM/CJS dist outputs in packages/*', async () => {
    const buildRes = await runRepoNpm(['run', 'build']);
    expect(buildRes.status).toBe(0);

    const typecheckRes = await runRepoNpm(['run', 'typecheck']);
    expect(typecheckRes.status).toBe(0);

    for (const pkg of ['shared-types', 'shared-utils', 'validation']) {
      const pkgDir = path.join(REPO_ROOT, 'packages', pkg);
      expect(fs.existsSync(path.join(pkgDir, 'dist', 'esm', 'index.js'))).toBe(
        true,
      );
      expect(
        fs.existsSync(path.join(pkgDir, 'dist', 'esm', 'index.d.ts')),
      ).toBe(true);
      expect(fs.existsSync(path.join(pkgDir, 'dist', 'cjs', 'index.js'))).toBe(
        true,
      );
      expect(
        fs.existsSync(path.join(pkgDir, 'dist', 'cjs', 'index.d.ts')),
      ).toBe(true);
    }
  }, 2_400_000);

  it('T1-A4 (#2): resolves @loyalty/shared-types, @loyalty/shared-utils, and @loyalty/validation in both ESM and CJS', async () => {
    const require = createRequire(import.meta.url);

    for (const pkg of ['shared-types', 'shared-utils', 'validation']) {
      const pkgDir = path.join(REPO_ROOT, 'packages', pkg);
      const esmUrl = pathToFileURL(
        path.join(pkgDir, 'dist', 'esm', 'index.js'),
      ).href;
      const cjsPath = path.join(pkgDir, 'dist', 'cjs', 'index.js');

      const esmMod = (await import(esmUrl)) as Record<string, unknown>;
      const cjsMod = require(cjsPath) as Record<string, unknown>;

      if (pkg === 'shared-types') {
        expect(esmMod['TENANT_ROLES']).toEqual([
          'OWNER',
          'ADMIN',
          'MANAGER',
          'EMPLOYEE',
        ]);
        expect(cjsMod['TENANT_ROLES']).toEqual([
          'OWNER',
          'ADMIN',
          'MANAGER',
          'EMPLOYEE',
        ]);
        expect(Array.isArray(esmMod['SUBSCRIPTION_STATUSES'])).toBe(true);
        expect(esmMod['LOYALTY_PROGRAM_TYPES']).toEqual(['STAMPS', 'POINTS']);
      } else if (pkg === 'shared-utils') {
        expect(typeof esmMod['normalizePhoneInput']).toBe('function');
        expect(typeof cjsMod['normalizePhoneInput']).toBe('function');
      } else if (pkg === 'validation') {
        expect(esmMod['PHONE_E164_REGEX']).toBeInstanceOf(RegExp);
        expect(typeof esmMod['isValidE164Phone']).toBe('function');
        expect(typeof cjsMod['isValidE164Phone']).toBe('function');
      }
    }
  });

  it('T1-A5 (#2): normalizePhoneInput strips spaces, dashes, and parentheses cleanly', async () => {
    const modUrl = pathToFileURL(
      path.join(REPO_ROOT, 'packages', 'shared-utils', 'dist', 'esm', 'index.js'),
    ).href;
    const { normalizePhoneInput } = (await import(modUrl)) as {
      normalizePhoneInput: (raw: string) => string;
    };

    expect(normalizePhoneInput(' +54 9 (297) 412-3456 ')).toBe(
      '+5492974123456',
    );
  });

  it('T1-A6 (#2): isValidE164Phone accepts valid Argentine and international E.164 phone numbers', async () => {
    const modUrl = pathToFileURL(
      path.join(REPO_ROOT, 'packages', 'validation', 'dist', 'esm', 'index.js'),
    ).href;
    const { isValidE164Phone } = (await import(modUrl)) as {
      isValidE164Phone: (p: string) => boolean;
    };

    expect(isValidE164Phone('+5492974123456')).toBe(true);
    expect(isValidE164Phone('+14155552671')).toBe(true);
  });
});

describe('Tier 1 - Area B: Frontend Web & PWA (@loyalty/web)', () => {
  it('T1-B1 (#3, #6): @loyalty/web build, typecheck, and Vitest unit suite succeed and emit dist/index.html', async () => {
    const buildRes = await runRepoNpm([
      'run',
      'build',
      '--workspace=@loyalty/web',
    ]);
    expect(buildRes.status).toBe(0);

    const typecheckRes = await runRepoNpm([
      'run',
      'typecheck',
      '--workspace=@loyalty/web',
    ]);
    expect(typecheckRes.status).toBe(0);

    const testRes = await runRepoNpm(['run', 'test', '--workspace=@loyalty/web']);
    expect(testRes.status).toBe(0);

    const distInfo = inspectWebDist();
    expect(fs.existsSync(distInfo.indexHtmlPath)).toBe(true);
  }, 2_400_000);

  describe('Runtime checks (built @loyalty/web)', () => {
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

    it('T1-B2 (#3): renders mobile-first at 375x812 and desktop 1280x800 without horizontal overflow or JS errors', async () => {
    if (!webProc || !browser) throw new Error('Web harness not initialized');

    for (const viewport of [
      { width: 375, height: 812 },
      { width: 1280, height: 800 },
    ]) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      const pageErrors: string[] = [];
      const consoleErrors: string[] = [];

      page.on('pageerror', (err) => pageErrors.push(err.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });

      const response = await page.goto(`${webProc.baseUrl}/`, {
        waitUntil: 'networkidle',
      });
      expect(response?.status()).toBe(200);

      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        bodyTextLen: document.body.innerText.trim().length,
      }));

      expect(metrics.bodyTextLen).toBeGreaterThan(0);
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);

      await context.close();
    }
  });

  it('T1-B3 (#4): Consumer PWA navigation routes (/, /explorar, /tarjetas, /mi-qr, /perfil) render cleanly', async () => {
    if (!webProc || !browser) throw new Error('Web harness not initialized');

    const routes = ['/', '/explorar', '/tarjetas', '/mi-qr', '/perfil'];
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const routeTexts: Record<string, string> = {};
    for (const route of routes) {
      const res = await page.goto(`${webProc.baseUrl}${route}`, {
        waitUntil: 'networkidle',
      });
      expect(res?.status()).toBe(200);
      const text = await page.evaluate(() => document.body.innerText.trim());
      expect(text.length).toBeGreaterThan(0);
      routeTexts[route] = text;
    }

    expect(pageErrors).toEqual([]);
    // Verify routes are actually differentiated (not a static placeholder across all routes)
    const uniqueTexts = new Set(Object.values(routeTexts));
    expect(uniqueTexts.size).toBeGreaterThanOrEqual(3);
    await context.close();
  });

  it('T1-B4 (#4): Consumer auth route /ingresar renders email/password and registration controls', async () => {
    if (!webProc || !browser) throw new Error('Web harness not initialized');

    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const res = await page.goto(`${webProc.baseUrl}/ingresar`, {
      waitUntil: 'networkidle',
    });
    expect(res?.status()).toBe(200);

    const authControls = await page.evaluate(() => ({
      emailInputs: document.querySelectorAll('input[type="email"]').length,
      passwordInputs: document.querySelectorAll('input[type="password"]').length,
      hasRegisterTab: Array.from(document.querySelectorAll('button')).some(
        (button) => button.textContent?.trim() === 'Crear cuenta',
      ),
    }));
    expect(authControls.emailInputs).toBeGreaterThan(0);
    expect(authControls.passwordInputs).toBeGreaterThan(0);
    expect(authControls.hasRegisterTab).toBe(true);
    expect(pageErrors).toEqual([]);
    await context.close();
  });

  it('T1-B5 (#4): Merchant Admin shell /comercio renders distinct merchant experience', async () => {
    if (!webProc || !browser) throw new Error('Web harness not initialized');

    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(`${webProc.baseUrl}/`, { waitUntil: 'networkidle' });
    const homeText = await page.evaluate(() => document.body.innerText.trim());

    const res = await page.goto(`${webProc.baseUrl}/comercio`, {
      waitUntil: 'networkidle',
    });
    expect(res?.status()).toBe(200);
    const merchantText = await page.evaluate(() =>
      document.body.innerText.trim(),
    );

    expect(merchantText.length).toBeGreaterThan(0);
    expect(merchantText).not.toBe(homeText);
    expect(pageErrors).toEqual([]);
    await context.close();
  });

  it('T1-B6 (#4): Superadmin shell /superadmin renders distinct platform admin experience', async () => {
    if (!webProc || !browser) throw new Error('Web harness not initialized');

    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(`${webProc.baseUrl}/comercio`, { waitUntil: 'networkidle' });
    const merchantText = await page.evaluate(() =>
      document.body.innerText.trim(),
    );

    const res = await page.goto(`${webProc.baseUrl}/superadmin`, {
      waitUntil: 'networkidle',
    });
    expect(res?.status()).toBe(200);
    const adminText = await page.evaluate(() =>
      document.body.innerText.trim(),
    );

    expect(adminText.length).toBeGreaterThan(0);
    expect(adminText).not.toBe(merchantText);
    expect(pageErrors).toEqual([]);
    await context.close();
  });

  it('T1-B7 (#5): serves valid /manifest.webmanifest and resolves all referenced PWA icons (incl. 192 & 512)', async () => {
    if (!webProc) throw new Error('Web harness not initialized');

    const manifestRes = await httpRequest<{
      name?: string;
      short_name?: string;
      start_url?: string;
      display?: string;
      icons?: Array<{ src: string; sizes?: string; type?: string }>;
    }>(`${webProc.baseUrl}/manifest.webmanifest`);

    expect(manifestRes.status).toBe(200);
    expect(manifestRes.json).not.toBeNull();
    const manifest = manifestRes.json!;
    expect(typeof manifest.name).toBe('string');
    expect(manifest.name!.length).toBeGreaterThan(0);
    expect(typeof manifest.short_name).toBe('string');
    expect(typeof manifest.start_url).toBe('string');
    expect(typeof manifest.display).toBe('string');
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons!.length).toBeGreaterThanOrEqual(2);

    const sizes = manifest.icons!.map((i) => i.sizes ?? '').join(' ');
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');

    for (const icon of manifest.icons!) {
      const iconUrl = new URL(icon.src, webProc.baseUrl).href;
      const iconRes = await httpRequest(iconUrl);
      expect(iconRes.status).toBe(200);
      expect(iconRes.text.length).toBeGreaterThan(0);
    }
  });

  it('T1-B8 (#5): serves /sw.js with JavaScript content-type and includes manifest + viewport meta in HTML', async () => {
    if (!webProc) throw new Error('Web harness not initialized');

    const htmlRes = await httpRequest(`${webProc.baseUrl}/`);
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.text).toMatch(/<link[^>]+rel=["']manifest["']/i);
    expect(htmlRes.text).toMatch(/<meta[^>]+name=["']viewport["']/i);

    const swRes = await httpRequest(`${webProc.baseUrl}/sw.js`);
    expect(swRes.status).toBe(200);
    const contentType = swRes.headers.get('content-type') ?? '';
    expect(contentType.toLowerCase()).toContain('javascript');
    expect(swRes.text.trim().length).toBeGreaterThan(0);
    });
  });
});

describe('Tier 1 - Area C: Backend API Core, Security & Health (@loyalty/api)', () => {
  it('T1-C1 (#7, #11): @loyalty/api build, typecheck, and internal unit/e2e tests pass', async () => {
    const buildRes = await runRepoNpm([
      'run',
      'build',
      '--workspace=@loyalty/api',
    ]);
    expect(buildRes.status).toBe(0);

    const typecheckRes = await runRepoNpm([
      'run',
      'typecheck',
      '--workspace=@loyalty/api',
    ]);
    expect(typecheckRes.status).toBe(0);

    const testRes = await runRepoNpm(['run', 'test', '--workspace=@loyalty/api']);
    expect(testRes.status).toBe(0);
  }, 2_400_000);

  describe('Runtime checks (built @loyalty/api)', () => {
    let apiProc: ApiProcessHandle | null = null;
    let configuredOrigin: string;

    beforeAll(async () => {
      const rawCorsOrigin = getConfiguredCorsOrigin();
      configuredOrigin =
        rawCorsOrigin
          .split(',')
          .map((o) => o.trim())
          .find((o) => o.length > 0) ?? 'http://localhost:5173';
      apiProc = await startApiProcess({
        envOverrides: {
          NODE_ENV: 'development',
          OTP_PROVIDER: 'mock',
          CORS_ORIGIN: rawCorsOrigin,
        },
      });
    });

    afterAll(async () => {
      if (apiProc) await apiProc.stop();
    });

    it('T1-C2 (#7): boots cleanly with valid development config on ephemeral API_PORT', async () => {
    if (!apiProc) throw new Error('API process not running');
    const res = await httpRequest(`${apiProc.baseUrl}/api/v1/health/live`);
    expect(res.status).toBe(200);
  });

  it('T1-C3 (#8): includes Helmet security headers on API responses', async () => {
    if (!apiProc) throw new Error('API process not running');
    const res = await httpRequest(`${apiProc.baseUrl}/api/v1/health/live`);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    const hasFrameOrCsp =
      res.headers.get('x-frame-options') !== null ||
      res.headers.get('content-security-policy') !== null;
    expect(hasFrameOrCsp).toBe(true);
  });

  it('T1-C4 (#8): restricted CORS allows configured CORS_ORIGIN', async () => {
    if (!apiProc) throw new Error('API process not running');
    const res = await httpRequest(`${apiProc.baseUrl}/api/v1/health/live`, {
      headers: { Origin: configuredOrigin },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe(
      configuredOrigin,
    );
  });

  it('T1-C5 (#8): global ValidationPipe rejects non-whitelisted DTO properties with 400', async () => {
    if (!apiProc) throw new Error('API process not running');
    const res = await httpRequest(`${apiProc.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: {
        identifier: 'staff@example.com',
        password: 'ValidPassword123!',
        evilFlag: true,
      },
    });
    expect(res.status).toBe(400);
    assertNoSecretLeak(res.text, 'T1-C5 ValidationPipe response');
  });

  it('T1-C6 (#9): Swagger UI (/api/docs) and OpenAPI JSON (/api/docs-json) are enabled in development', async () => {
    if (!apiProc) throw new Error('API process not running');
    const docsRes = await httpRequest(`${apiProc.baseUrl}/api/docs`);
    expect(docsRes.status).toBe(200);
    expect(docsRes.text.toLowerCase()).toContain('swagger');

    const jsonRes = await httpRequest<{
      openapi?: string;
      paths?: Record<string, unknown>;
    }>(`${apiProc.baseUrl}/api/docs-json`);
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.json).not.toBeNull();
    expect(typeof jsonRes.json!.openapi).toBe('string');
    const pathKeys = Object.keys(jsonRes.json!.paths ?? {});
    expect(pathKeys.some((p) => p.includes('/api/v1/'))).toBe(true);
  });

  it('T1-C7 (#10): GET /api/v1/health/live returns 200 with ok status and ISO timestamp', async () => {
    if (!apiProc) throw new Error('API process not running');
    const res = await httpRequest<{ status?: string; timestamp?: string }>(
      `${apiProc.baseUrl}/api/v1/health/live`,
    );
    expect(res.status).toBe(200);
    expect(res.json?.status).toBe('ok');
    expect(typeof res.json?.timestamp).toBe('string');
    expect(Number.isNaN(Date.parse(res.json!.timestamp!))).toBe(false);
  });

  it('T1-C8 (#10): GET /api/v1/health/ready verifies live MySQL sellos_app connectivity', async () => {
    if (!apiProc) throw new Error('API process not running');
    const res = await httpRequest<{
      status?: string;
      database?: string;
      timestamp?: string;
    }>(`${apiProc.baseUrl}/api/v1/health/ready`);
    expect(res.status).toBe(200);
    expect(res.json?.status).toBe('ok');
    expect(res.json?.database).toBe('up');
    expect(typeof res.json?.timestamp).toBe('string');
    });
  });
});

describe('Tier 1 - Area D: Database Schema & Migrations (MySQL sellos_app)', () => {
  const tracker: RunTracker = createRunTracker('t1d');

  afterAll(async () => {
    try {
      await cleanupTestFixtures(tracker);
    } finally {
      await closeDbPool();
    }
  });

  it('T1-D1 (#19): all 7 schema tables and _prisma_migrations exist in sellos_app with zero pending migrations', async () => {
    const tables = await getDatabaseTables();
    for (const expectedTable of [
      'users',
      'tenants',
      'tenant_members',
      'user_sessions',
      'otp_challenges',
      'consents',
      'audit_logs',
      '_prisma_migrations',
    ]) {
      expect(tables).toContain(expectedTable);
    }

    const apiDir = path.join(REPO_ROOT, 'apps', 'api');
    const migrateRes = await runCommandAsync(
      'npx',
      ['prisma', 'migrate', 'status'],
      apiDir,
      120000,
      buildApiEnv(),
    );
    expect(migrateRes.status).toBe(0);
  }, 120000);

  it('T1-D2 (#19): docs/architecture/migraciones-prisma.md documents safe apply and rollback in Spanish', () => {
    const docPath = path.join(
      REPO_ROOT,
      'docs',
      'architecture',
      'migraciones-prisma.md',
    );
    expect(fs.existsSync(docPath)).toBe(true);
    const content = fs.readFileSync(docPath, 'utf8');
    expect(content.length).toBeGreaterThan(200);
    expect(content).toMatch(/prisma\s+migrate/i);
    expect(content.toLowerCase()).toMatch(/revertir|rollback|respaldo|backup/);
  });

  it('T1-D3 (#12): users table supports E.164 phone, optional email/passwordHash, and enforces unique phone', async () => {
    const phone = nextTestPhone(tracker);
    const u1 = await seedUser(tracker, {
      phone,
      email: `u1-${tracker.runId}@test.local`,
      password: 'Password123!',
    });
    expect(u1.id).toBeTruthy();

    await expect(
      seedUser(tracker, { phone, email: null, password: null }),
    ).rejects.toThrow();
  });

  it('T1-D4 (#13): tenants table persists merchant and enforces unique slug', async () => {
    const slug = nextTestSlug(tracker, 't1d4');
    const t1 = await seedTenant(tracker, { slug, name: 'Comercio Uno' });
    expect(t1.slug).toBe(slug);

    await expect(
      seedTenant(tracker, { slug, name: 'Comercio Duplicado' }),
    ).rejects.toThrow();
  });

  it('T1-D5 (#14): tenant_members enforces TenantRole and unique (tenantId, userId)', async () => {
    const user = await seedUser(tracker, { password: 'Password123!' });
    const tenant = await seedTenant(tracker);

    const memberId = await seedTenantMember(tracker, {
      tenantId: tenant.id,
      userId: user.id,
      role: 'OWNER',
    });
    expect(memberId).toBeTruthy();

    await expect(
      seedTenantMember(tracker, {
        tenantId: tenant.id,
        userId: user.id,
        role: 'ADMIN',
      }),
    ).rejects.toThrow();
  });

  it('T1-D6 (#15): user_sessions tracks tokenFamilyId, nullable replacedBySessionId/revokedAt, and unique tokenHash', async () => {
    const user = await seedUser(tracker);
    const tokenHash = `hash_${tracker.runId}_1`;
    const sessionId = await seedUserSession(tracker, {
      userId: user.id,
      tokenHash,
    });
    expect(sessionId).toBeTruthy();

    await expect(
      seedUserSession(tracker, {
        userId: user.id,
        tokenHash,
      }),
    ).rejects.toThrow();
  });

  it('T1-D7 (#16): otp_challenges stores hashed codeHash, defaults attempts=0, and leaves consumedAt null', async () => {
    const phone = nextTestPhone(tracker);
    const otpId = await seedOtpChallenge(tracker, {
      phone,
      codeHash: `sha256_${tracker.runId}`,
      maxAttempts: 5,
    });

    const row = await queryOtpChallengeById(otpId);
    expect(row).not.toBeNull();
    expect(Number(getRowField(row!, 'attempts'))).toBe(0);
    expect(
      getRowField(row!, 'consumed_at', 'consumedAt') ?? null,
    ).toBeNull();
  });

  it('T1-D8 (#17): consents table stores Ley 25.326 scopes (TERMS, PRIVACY, MARKETING), version, and timestamps', async () => {
    const user = await seedUser(tracker);
    const c1 = await seedConsent(tracker, {
      userId: user.id,
      scope: 'TERMS',
      version: '1.0',
      granted: true,
    });
    const c2 = await seedConsent(tracker, {
      userId: user.id,
      scope: 'PRIVACY',
      version: '1.0',
      granted: true,
    });
    const c3 = await seedConsent(tracker, {
      userId: user.id,
      scope: 'MARKETING',
      version: '1.0',
      granted: false,
    });
    expect(c1 && c2 && c3).toBeTruthy();
  });

  it('T1-D9 (#18): audit_logs table persists actorUserId, tenantId, action, target, outcome, metadata, and createdAt', async () => {
    const user = await seedUser(tracker);
    const tenant = await seedTenant(tracker);
    const auditId = await seedAuditLog(tracker, {
      actorUserId: user.id,
      tenantId: tenant.id,
      action: 'E2E_SCHEMA_CHECK',
      targetType: 'TENANT',
      targetId: tenant.id,
      outcome: 'SUCCESS',
      metadata: { source: 't1-d9' },
    });

    const cols = await getTableColumnMap('audit_logs');
    expect(cols.size).toBeGreaterThanOrEqual(7);
    expect(auditId).toBeTruthy();
  });
});
