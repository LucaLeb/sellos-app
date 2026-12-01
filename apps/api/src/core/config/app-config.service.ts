import { Inject, Injectable } from '@nestjs/common';
import { parseCorsOrigins } from '../security/cors.config';
import type { NodeEnv, OtpProviderType, ValidatedEnv } from './env.schema';
import { parseDurationToMs, parseDurationToSeconds } from './ttl.util';

export const VALIDATED_ENV = Symbol('VALIDATED_ENV');

@Injectable()
export class AppConfigService {
  constructor(
    @Inject(VALIDATED_ENV) private readonly env: ValidatedEnv,
  ) {}

  get nodeEnv(): NodeEnv {
    return this.env.NODE_ENV;
  }

  get isDevelopment(): boolean {
    return this.env.NODE_ENV === 'development';
  }

  get isProduction(): boolean {
    return this.env.NODE_ENV === 'production';
  }

  get isTest(): boolean {
    return this.env.NODE_ENV === 'test';
  }

  get apiPort(): number {
    return this.env.API_PORT;
  }

  get corsOrigins(): string[] {
    return parseCorsOrigins(this.env.CORS_ORIGIN, this.env.NODE_ENV);
  }

  get databaseUrl(): string {
    return this.env.DATABASE_URL;
  }

  get jwtAccessSecret(): string {
    return this.env.JWT_ACCESS_SECRET;
  }

  get jwtRefreshSecret(): string {
    return this.env.JWT_REFRESH_SECRET;
  }

  get jwtAccessTtl(): string {
    return this.env.JWT_ACCESS_TTL;
  }

  get jwtAccessTtlSeconds(): number {
    return parseDurationToSeconds(this.env.JWT_ACCESS_TTL);
  }

  get jwtRefreshTtl(): string {
    return this.env.JWT_REFRESH_TTL;
  }

  get jwtRefreshTtlMs(): number {
    return parseDurationToMs(this.env.JWT_REFRESH_TTL);
  }

  get otpProvider(): OtpProviderType {
    return this.env.OTP_PROVIDER;
  }

  get otpTtlSeconds(): number {
    return this.env.OTP_TTL_SECONDS;
  }

  get otpMaxAttempts(): number {
    return this.env.OTP_MAX_ATTEMPTS;
  }

  get googleClientId(): string | undefined {
    return this.env.GOOGLE_CLIENT_ID;
  }

  get qrSigningSecret(): string {
    return this.env.QR_SIGNING_SECRET;
  }

  get qrTtlSeconds(): number {
    return this.env.QR_TTL_SECONDS;
  }

  get throttleTtlMs(): number {
    return this.env.THROTTLE_TTL_MS;
  }

  get throttleLimit(): number {
    return this.env.THROTTLE_LIMIT;
  }
}
