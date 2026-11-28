import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { AppConfigService } from '../config/app-config.service';

const INITIAL_CONNECT_TIMEOUT_MS = 2000;

function extractPrismaErrorCode(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    /^[A-Z0-9_]{2,32}$/i.test(error.code)
  ) {
    return error.code;
  }
  if (error instanceof Error && error.name === 'PrismaConnectTimeoutError') {
    return 'PRISMA_CONNECT_TIMEOUT';
  }
  return 'PRISMA_CONNECT_FAILED';
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor(@Inject(AppConfigService) appConfigService: AppConfigService) {
    super({
      datasources: {
        db: {
          url: appConfigService.databaseUrl,
        },
      },
    });
  }

  async onModuleInit(): Promise<void> {
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const connectPromise = (async () => this.$connect())();
    connectPromise.catch(() => undefined);

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        const timeoutError = new Error('Initial Prisma connect timed out');
        timeoutError.name = 'PrismaConnectTimeoutError';
        reject(timeoutError);
      }, INITIAL_CONNECT_TIMEOUT_MS);
    });

    try {
      await Promise.race([connectPromise, timeoutPromise]);
    } catch (error: unknown) {
      const code = extractPrismaErrorCode(error);
      this.logger.warn(
        `Initial database connection failed (${code}); readiness probe will report down until reachable`,
      );
    } finally {
      if (timeoutHandle !== undefined) {
        clearTimeout(timeoutHandle);
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.$disconnect();
    } catch (error: unknown) {
      const code = extractPrismaErrorCode(error);
      this.logger.warn(`Prisma disconnect failed (${code})`);
    }
  }
}
