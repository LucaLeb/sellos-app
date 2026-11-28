import { Module } from '@nestjs/common';
import { DatabaseHealthService } from './database-health.service';
import { HealthController } from './health.controller';
import { DATABASE_HEALTH_CHECKER } from './health.constants';

@Module({
  controllers: [HealthController],
  providers: [
    DatabaseHealthService,
    {
      provide: DATABASE_HEALTH_CHECKER,
      useExisting: DatabaseHealthService,
    },
  ],
  exports: [DATABASE_HEALTH_CHECKER],
})
export class HealthModule {}
