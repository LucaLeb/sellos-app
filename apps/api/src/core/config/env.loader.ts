import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseEnv } from 'node:util';
import { validateEnv, type ValidatedEnv } from './env.schema';

const PREPOPULATED_SECRET_KEYS = [
  'DATABASE_URL',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
  'QR_SIGNING_SECRET',
] as const;

export type EnvLoaderOptions =
  | { ignoreEnvFile: true }
  | { envFilePath: string[] };

export function resolveEnvLoaderOptions(
  env: NodeJS.ProcessEnv = process.env,
  cwd: string = process.cwd(),
): EnvLoaderOptions {
  const nodeEnv = env.NODE_ENV?.replace(/\r/g, '').trim();
  const skipDotenv = env.SKIP_DOTENV?.replace(/\r/g, '').trim();

  if (skipDotenv === 'true' || nodeEnv === 'production') {
    return { ignoreEnvFile: true };
  }

  const hasPrepopulatedSecret = PREPOPULATED_SECRET_KEYS.some(
    (key) => env[key] !== undefined,
  );
  if (hasPrepopulatedSecret) {
    return { ignoreEnvFile: true };
  }

  return {
    envFilePath: [
      path.resolve(cwd, '.env'),
      path.resolve(cwd, '..', '..', '.env'),
    ],
  };
}

export interface EnvFileReader {
  existsSync: (targetPath: string) => boolean;
  readFileSync: (targetPath: string, encoding: BufferEncoding) => string;
}

export function loadRuntimeEnv(
  env: NodeJS.ProcessEnv = process.env,
  cwd: string = process.cwd(),
  fileReader: EnvFileReader = fs,
): ValidatedEnv {
  const options = resolveEnvLoaderOptions(env, cwd);
  const merged: Record<string, unknown> = { ...env };

  if ('envFilePath' in options) {
    for (const candidatePath of options.envFilePath) {
      if (!fileReader.existsSync(candidatePath)) {
        continue;
      }

      const rawContent = fileReader.readFileSync(candidatePath, 'utf8');
      const parsed = parseEnv(rawContent);
      for (const [key, value] of Object.entries(parsed)) {
        if (merged[key] === undefined && value !== undefined) {
          merged[key] = value;
          if (env[key] === undefined) {
            env[key] = value;
          }
        }
      }
      break;
    }
  }

  return validateEnv(merged);
}
