import { validateEnv } from './env.schema';

function makeValidBaseEnv(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    NODE_ENV: 'development',
    API_PORT: '3000',
    CORS_ORIGIN: 'http://localhost:5173',
    DATABASE_URL: 'mysql://testuser:testpass@localhost:3306/sellos_app',
    JWT_ACCESS_SECRET: 'dev_access_secret_value_for_unit_tests_only_123456',
    JWT_REFRESH_SECRET: 'dev_refresh_secret_value_for_unit_tests_only_654321',
    JWT_ACCESS_TTL: '15m',
    JWT_REFRESH_TTL: '30d',
    OTP_PROVIDER: 'mock',
    OTP_TTL_SECONDS: '300',
    OTP_MAX_ATTEMPTS: '5',
    QR_SIGNING_SECRET: 'dev_qr_signing_secret_value_for_unit_tests_789012',
    QR_TTL_SECONDS: '60',
    ...overrides,
  };
}

describe('env.schema validateEnv', () => {
  it('validates a complete development env and applies defaults', () => {
    const env = validateEnv({
      NODE_ENV: 'development',
      CORS_ORIGIN: 'http://localhost:5173',
      DATABASE_URL: 'mysql://testuser:testpass@localhost:3306/sellos_app',
      JWT_ACCESS_SECRET: 'access_secret_1',
      JWT_REFRESH_SECRET: 'refresh_secret_2',
      QR_SIGNING_SECRET: 'qr_secret_3',
    });

    expect(env.NODE_ENV).toBe('development');
    expect(env.API_PORT).toBe(3000);
    expect(env.OTP_PROVIDER).toBe('mock');
    expect(env.THROTTLE_TTL_MS).toBe(60_000);
    expect(env.THROTTLE_LIMIT).toBe(100);
  });

  it('strips CRLF and surrounding whitespace from env values', () => {
    const env = validateEnv(
      makeValidBaseEnv({
        NODE_ENV: '  test\r\n',
        API_PORT: ' 3001\r ',
        CORS_ORIGIN: ' http://localhost:5173 \r',
        OTP_PROVIDER: 'mock\r',
      }),
    );

    expect(env.NODE_ENV).toBe('test');
    expect(env.API_PORT).toBe(3001);
    expect(env.CORS_ORIGIN).toBe('http://localhost:5173');
    expect(env.OTP_PROVIDER).toBe('mock');
  });

  it.each([
    'NODE_ENV',
    'CORS_ORIGIN',
    'DATABASE_URL',
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
    'QR_SIGNING_SECRET',
  ] as const)('fails fast when required variable %s is missing', (key) => {
    const raw = makeValidBaseEnv();
    delete raw[key];

    expect(() => validateEnv(raw)).toThrow(key);
  });

  it('fails fast on invalid NODE_ENV, API_PORT, and DATABASE_URL', () => {
    expect(() =>
      validateEnv(
        makeValidBaseEnv({
          NODE_ENV: 'staging',
          API_PORT: 'notaport',
          DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
        }),
      ),
    ).toThrow(/NODE_ENV[\s\S]*API_PORT[\s\S]*DATABASE_URL/);
  });

  it('rejects OTP_PROVIDER=mock in production', () => {
    expect(() =>
      validateEnv(
        makeValidBaseEnv({
          NODE_ENV: 'production',
          OTP_PROVIDER: 'mock',
        }),
      ),
    ).toThrow(/OTP_PROVIDER/);
  });

  it.each(['disabled', 'noop', 'webhook', 'twilio', 'console'] as const)(
    'accepts non-mock OTP_PROVIDER=%s in production with strong secrets',
    (provider) => {
      const env = validateEnv(
        makeValidBaseEnv({
          NODE_ENV: 'production',
          OTP_PROVIDER: provider,
        }),
      );

      expect(env.OTP_PROVIDER).toBe(provider);
    },
  );

  it('rejects wildcard CORS_ORIGIN in production', () => {
    expect(() =>
      validateEnv(
        makeValidBaseEnv({
          NODE_ENV: 'production',
          OTP_PROVIDER: 'disabled',
          CORS_ORIGIN: '*',
        }),
      ),
    ).toThrow(/CORS_ORIGIN/);
  });

  it('rejects identical JWT_ACCESS_SECRET and JWT_REFRESH_SECRET', () => {
    const sharedSecret = 'identical_secret_value_that_should_fail_validation';
    expect(() =>
      validateEnv(
        makeValidBaseEnv({
          JWT_ACCESS_SECRET: sharedSecret,
          JWT_REFRESH_SECRET: sharedSecret,
        }),
      ),
    ).toThrow(/JWT_REFRESH_SECRET/);
  });

  it('rejects short or placeholder secrets in production without leaking secret values', () => {
    const shortSecret = 'short_secret_value_leak_canary';
    const placeholderSecret =
      'cambiar_secreto_access_token_minimo_64_caracteres_canary';

    let caughtError: Error | undefined;
    try {
      validateEnv(
        makeValidBaseEnv({
          NODE_ENV: 'production',
          OTP_PROVIDER: 'disabled',
          JWT_ACCESS_SECRET: placeholderSecret,
          JWT_REFRESH_SECRET: shortSecret,
        }),
      );
    } catch (error) {
      caughtError = error as Error;
    }

    expect(caughtError).toBeDefined();
    expect(caughtError?.message).toContain('JWT_ACCESS_SECRET');
    expect(caughtError?.message).toContain('JWT_REFRESH_SECRET');
    expect(caughtError?.message).not.toContain(shortSecret);
    expect(caughtError?.message).not.toContain(placeholderSecret);
  });
});
