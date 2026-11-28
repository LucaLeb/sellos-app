import * as path from 'node:path';
import {
  type EnvFileReader,
  loadRuntimeEnv,
  resolveEnvLoaderOptions,
} from './env.loader';

describe('resolveEnvLoaderOptions & loadRuntimeEnv', () => {
  it('skips .env files when SKIP_DOTENV is true', () => {
    expect(
      resolveEnvLoaderOptions({ NODE_ENV: 'development', SKIP_DOTENV: 'true' }),
    ).toEqual({ ignoreEnvFile: true });
  });

  it('skips .env files when NODE_ENV is production', () => {
    expect(resolveEnvLoaderOptions({ NODE_ENV: 'production' })).toEqual({
      ignoreEnvFile: true,
    });
  });

  it('skips .env files when any secret is already populated in process.env', () => {
    expect(
      resolveEnvLoaderOptions({
        NODE_ENV: 'development',
        JWT_ACCESS_SECRET: 'already-set',
      }),
    ).toEqual({ ignoreEnvFile: true });
  });

  it('loads local and monorepo root .env files when no secrets are pre-populated', () => {
    const cwd = path.resolve('C:/workspace/apps/api');
    expect(
      resolveEnvLoaderOptions({ NODE_ENV: 'development' }, cwd),
    ).toEqual({
      envFilePath: [
        path.resolve(cwd, '.env'),
        path.resolve(cwd, '..', '..', '.env'),
      ],
    });
  });

  it('loads .env from disk when unpopulated and refuses disk fallback when a secret is already set', () => {
    const fakeCwd = path.resolve('C:/workspace/apps/api');
    const expectedEnvFile = path.resolve(fakeCwd, '.env');
    const diskContent = [
      'NODE_ENV=development\r',
      'API_PORT=3000\r',
      'CORS_ORIGIN=http://localhost:5173\r',
      'DATABASE_URL="mysql://user:pass@localhost:3306/sellos_app"\r',
      'JWT_ACCESS_SECRET=access_secret_disk\r',
      'JWT_REFRESH_SECRET=refresh_secret_disk\r',
      'QR_SIGNING_SECRET=qr_secret_disk\r',
    ].join('\n');

    const fakeReader: EnvFileReader = {
      existsSync: (target) => target === expectedEnvFile,
      readFileSync: () => diskContent,
    };

    const isolatedEnv: NodeJS.ProcessEnv = {};
    const loaded = loadRuntimeEnv(isolatedEnv, fakeCwd, fakeReader);
    expect(loaded.DATABASE_URL).toBe(
      'mysql://user:pass@localhost:3306/sellos_app',
    );
    expect(isolatedEnv.DATABASE_URL).toBe(
      'mysql://user:pass@localhost:3306/sellos_app',
    );

    // Simulate T2-C1 crash test: pre-populated env with DATABASE_URL removed
    const partialEnv: NodeJS.ProcessEnv = {
      NODE_ENV: 'development',
      CORS_ORIGIN: 'http://localhost:5173',
      JWT_ACCESS_SECRET: 'access_secret_injected',
      JWT_REFRESH_SECRET: 'refresh_secret_injected',
      QR_SIGNING_SECRET: 'qr_secret_injected',
    };
    expect(() => loadRuntimeEnv(partialEnv, fakeCwd, fakeReader)).toThrow(
      /DATABASE_URL/,
    );
  });
});
