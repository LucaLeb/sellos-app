import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';
import type { DatabaseHealthChecker } from './health.constants';

const HEALTH_PING_TIMEOUT_MS = 2000;

function extractErrorCode(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    /^[A-Z0-9_]{2,32}$/i.test(error.code)
  ) {
    return error.code;
  }
  if (error instanceof Error && error.name === 'HealthCheckTimeoutError') {
    return 'DB_TIMEOUT';
  }
  return 'DB_UNREACHABLE';
}

@Injectable()
export class DatabaseHealthService implements DatabaseHealthChecker {
  private readonly logger = new Logger(DatabaseHealthService.name);

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async ping(): Promise<boolean> {
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const queryPromise = (async () => this.prisma.$queryRaw`SELECT 1`)();
    queryPromise.catch(() => undefined);

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        const timeoutError = new Error('Database readiness check timed out');
        timeoutError.name = 'HealthCheckTimeoutError';
        reject(timeoutError);
      }, HEALTH_PING_TIMEOUT_MS);
    });

    try {
      await Promise.race([queryPromise, timeoutPromise]);
      return true;
    } catch (error: unknown) {
      const code = extractErrorCode(error);
      this.logger.warn(`Database readiness check failed (${code})`);
      return false;
    } finally {
      if (timeoutHandle !== undefined) {
        clearTimeout(timeoutHandle);
      }
    }
  }
}
