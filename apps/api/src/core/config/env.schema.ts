import { z } from 'zod';
import { parseCorsOrigins } from '../security/cors.config';
import {
  DEFAULT_THROTTLE_LIMIT,
  DEFAULT_THROTTLE_TTL_MS,
} from '../security/security.constants';

export const NODE_ENV_VALUES = ['development', 'test', 'production'] as const;
export type NodeEnv = (typeof NODE_ENV_VALUES)[number];

export const OTP_PROVIDER_VALUES = [
  'mock',
  'disabled',
  'noop',
  'webhook',
  'twilio',
  'console',
] as const;
export type OtpProviderType = (typeof OTP_PROVIDER_VALUES)[number];

const PRODUCTION_MIN_SECRET_LENGTH = 32;
const DURATION_REGEX = /^\d+[smhd]$/;
const INTEGER_STRING_REGEX = /^\d+$/;

function cleanString(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  return value.replace(/\r/g, '').trim();
}

function optionalCleanString(value: unknown): unknown {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/\r/g, '').trim();
    return cleaned.length === 0 ? undefined : cleaned;
  }
  return value;
}

function intEnvField(options: {
  min: number;
  max: number;
  defaultValue?: number;
}) {
  const base = z.preprocess(
    (value) => (value === undefined ? undefined : cleanString(value)),
    z
      .union([
        z.number().int(),
        z
          .string()
          .regex(INTEGER_STRING_REGEX, 'Must be a positive integer')
          .transform((raw) => Number.parseInt(raw, 10)),
      ])
      .refine(
        (num) => Number.isInteger(num) && num >= options.min && num <= options.max,
        {
          message: `Must be an integer between ${options.min} and ${options.max}`,
        },
      ),
  );

  return options.defaultValue !== undefined
    ? base.default(options.defaultValue)
    : base;
}

function isMysqlDatabaseUrl(rawUrl: string): boolean {
  if (!rawUrl.startsWith('mysql://')) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'mysql:' &&
      parsed.hostname.length > 0 &&
      parsed.pathname.replace(/^\//, '').length > 0
    );
  } catch {
    return false;
  }
}

export const envSchema = z
  .object({
    NODE_ENV: z.preprocess(cleanString, z.enum(NODE_ENV_VALUES)),
    API_PORT: intEnvField({ min: 1, max: 65535, defaultValue: 3000 }),
    CORS_ORIGIN: z.preprocess(
      cleanString,
      z.string().min(1, 'CORS_ORIGIN is required'),
    ),
    DATABASE_URL: z.preprocess(
      cleanString,
      z
        .string()
        .min(1, 'DATABASE_URL is required')
        .refine(isMysqlDatabaseUrl, {
          message:
            'DATABASE_URL must be a valid mysql:// URL with host and database name',
        }),
    ),
    JWT_ACCESS_SECRET: z.preprocess(
      cleanString,
      z.string().min(1, 'JWT_ACCESS_SECRET is required'),
    ),
    JWT_REFRESH_SECRET: z.preprocess(
      cleanString,
      z.string().min(1, 'JWT_REFRESH_SECRET is required'),
    ),
    JWT_ACCESS_TTL: z
      .preprocess(
        cleanString,
        z
          .string()
          .regex(DURATION_REGEX, 'Must be a duration string like 15m or 1h'),
      )
      .default('15m'),
    JWT_REFRESH_TTL: z
      .preprocess(
        cleanString,
        z
          .string()
          .regex(DURATION_REGEX, 'Must be a duration string like 30d or 12h'),
      )
      .default('30d'),
    OTP_PROVIDER: z
      .preprocess(cleanString, z.enum(OTP_PROVIDER_VALUES))
      .default('mock'),
    OTP_TTL_SECONDS: intEnvField({ min: 30, max: 3600, defaultValue: 300 }),
    OTP_MAX_ATTEMPTS: intEnvField({ min: 1, max: 20, defaultValue: 5 }),
    GOOGLE_CLIENT_ID: z.preprocess(
      optionalCleanString,
      z.string().max(255).optional(),
    ),
    QR_SIGNING_SECRET: z.preprocess(
      cleanString,
      z.string().min(1, 'QR_SIGNING_SECRET is required'),
    ),
    QR_TTL_SECONDS: intEnvField({ min: 10, max: 600, defaultValue: 60 }),
    THROTTLE_TTL_MS: intEnvField({
      min: 1000,
      max: 86_400_000,
      defaultValue: DEFAULT_THROTTLE_TTL_MS,
    }),
    THROTTLE_LIMIT: intEnvField({
      min: 1,
      max: 100_000,
      defaultValue: DEFAULT_THROTTLE_LIMIT,
    }),
    WEB_PORT: z.preprocess(optionalCleanString, z.string().optional()),
    DB_HOST: z.preprocess(optionalCleanString, z.string().optional()),
    DB_PORT: z.preprocess(optionalCleanString, z.string().optional()),
    DB_NAME: z.preprocess(optionalCleanString, z.string().optional()),
    DB_USER: z.preprocess(optionalCleanString, z.string().optional()),
    DB_PASSWORD: z.preprocess(optionalCleanString, z.string().optional()),
    DB_ROOT_PASSWORD: z.preprocess(optionalCleanString, z.string().optional()),
  })
  .superRefine((data, ctx) => {
    if (
      data.OTP_PROVIDER === 'mock' &&
      data.NODE_ENV !== 'development' &&
      data.NODE_ENV !== 'test'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['OTP_PROVIDER'],
        message:
          "OTP_PROVIDER 'mock' is forbidden outside development and test environments",
      });
    }

    if (data.JWT_REFRESH_SECRET === data.JWT_ACCESS_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_REFRESH_SECRET'],
        message: 'JWT_REFRESH_SECRET must be distinct from JWT_ACCESS_SECRET',
      });
    }

    try {
      parseCorsOrigins(data.CORS_ORIGIN, data.NODE_ENV);
    } catch (error) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CORS_ORIGIN'],
        message:
          error instanceof Error
            ? error.message
            : 'CORS_ORIGIN configuration is invalid',
      });
    }

    if (data.NODE_ENV === 'production') {
      const secretKeys = [
        'JWT_ACCESS_SECRET',
        'JWT_REFRESH_SECRET',
        'QR_SIGNING_SECRET',
      ] as const;

      for (const key of secretKeys) {
        const secretValue = data[key];
        if (secretValue.length < PRODUCTION_MIN_SECRET_LENGTH) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: `${key} must be at least ${PRODUCTION_MIN_SECRET_LENGTH} characters in production`,
          });
        }
        if (secretValue.toLowerCase().startsWith('cambiar_')) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: `${key} cannot use a placeholder value in production`,
          });
        }
      }
    }
  });

export type ValidatedEnv = z.infer<typeof envSchema>;

export function validateEnv(rawEnv: Record<string, unknown>): ValidatedEnv {
  const result = envSchema.safeParse(rawEnv);
  if (result.success) {
    return result.data;
  }

  const formattedIssues = result.error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : 'ENV';
      return `- ${path}: ${issue.message}`;
    })
    .join('\n');

  throw new Error(`Invalid environment configuration:\n${formattedIssues}`);
}
