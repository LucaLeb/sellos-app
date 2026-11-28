import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

export function parseCorsOrigins(
  rawCorsOrigin: string,
  nodeEnv: string,
): string[] {
  const cleaned = rawCorsOrigin.replace(/\r/g, '').trim();
  const origins = cleaned
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  if (origins.length === 0) {
    throw new Error('CORS_ORIGIN must contain at least one origin');
  }

  if (nodeEnv === 'production' && origins.includes('*')) {
    throw new Error("CORS_ORIGIN cannot contain '*' in production");
  }

  for (const origin of origins) {
    if (origin === '*') {
      continue;
    }

    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`CORS_ORIGIN contains an invalid URL: ${origin}`);
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error(
        `CORS_ORIGIN entry must use http or https protocol: ${origin}`,
      );
    }

    if (parsed.origin !== origin) {
      throw new Error(
        `CORS_ORIGIN entry must be a bare origin without path or trailing slash: ${origin}`,
      );
    }
  }

  return Array.from(new Set(origins));
}

export function buildCorsOptions(
  allowedOrigins: readonly string[],
): CorsOptions {
  return {
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }

      if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
  };
}
