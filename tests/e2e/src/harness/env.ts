import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const TESTS_E2E_ROOT = path.resolve(__dirname, '..', '..');
export const REPO_ROOT = path.resolve(TESTS_E2E_ROOT, '..', '..');
export const ENV_FILE_PATH = path.join(REPO_ROOT, '.env');

const SENSITIVE_ENV_KEYS = [
  'DB_PASSWORD',
  'DB_ROOT_PASSWORD',
  'DATABASE_URL',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
  'QR_SIGNING_SECRET',
] as const;

export function loadRootEnv(): Record<string, string> {
  if (!fs.existsSync(ENV_FILE_PATH)) {
    throw new Error(`Missing .env file at ${ENV_FILE_PATH}`);
  }
  const raw = fs.readFileSync(ENV_FILE_PATH, 'utf8');
  const parsed = dotenv.parse(raw);
  return parsed;
}

export function buildApiEnv(
  overrides: Record<string, string | undefined> = {},
): Record<string, string> {
  const rootEnv = loadRootEnv();
  const merged: Record<string, string> = {};

  for (const [k, v] of Object.entries(process.env)) {
    if (typeof v === 'string') {
      merged[k] = v;
    }
  }
  for (const [k, v] of Object.entries(rootEnv)) {
    merged[k] = v;
  }
  for (const [k, v] of Object.entries(overrides)) {
    if (v === undefined) {
      delete merged[k];
    } else {
      merged[k] = v;
    }
  }
  return merged;
}

export function getSensitiveEnvValues(): Array<{ key: string; value: string }> {
  const rootEnv = loadRootEnv();
  const out: Array<{ key: string; value: string }> = [];
  const seenValues = new Set<string>();

  const addSecret = (key: string, value: string | undefined) => {
    if (
      typeof value === 'string' &&
      value.trim().length >= 6 &&
      !seenValues.has(value)
    ) {
      seenValues.add(value);
      out.push({ key, value });
    }
  };

  for (const key of SENSITIVE_ENV_KEYS) {
    addSecret(key, rootEnv[key]);
  }

  const databaseUrl = rootEnv['DATABASE_URL'];
  if (typeof databaseUrl === 'string' && databaseUrl.trim().length > 0) {
    try {
      const parsedUrl = new URL(databaseUrl);
      if (parsedUrl.password) {
        addSecret('DATABASE_URL(password)', parsedUrl.password);
        try {
          addSecret(
            'DATABASE_URL(decodedPassword)',
            decodeURIComponent(parsedUrl.password),
          );
        } catch {
          // Ignore malformed percent-encoding
        }
      }
    } catch {
      // Ignore unparseable URL
    }
  }

  const dbPass = rootEnv['DB_PASSWORD'];
  if (typeof dbPass === 'string' && dbPass.trim().length >= 6) {
    addSecret('DB_PASSWORD(encoded)', encodeURIComponent(dbPass));
  }

  return out;
}

export function assertNoSecretLeak(text: string, contextLabel: string): void {
  const secrets = getSensitiveEnvValues();
  for (const { key, value } of secrets) {
    if (text.includes(value)) {
      throw new Error(
        `Secret leakage detected in ${contextLabel}: value of ${key} appeared in output`,
      );
    }
  }
}

export function getConfiguredCorsOrigin(): string {
  const rootEnv = loadRootEnv();
  return rootEnv['CORS_ORIGIN'] || 'http://localhost:5173';
}
