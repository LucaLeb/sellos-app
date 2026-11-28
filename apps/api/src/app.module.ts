import { Module } from '@nestjs/common';
import { AppConfigModule } from './core/config/config.module';
import { PrismaModule } from './core/prisma/prisma.module';
import { SecurityModule } from './core/security/security.module';
import { AuthModule } from './modules/auth/auth.module';
import { HealthModule } from './modules/health/health.module';
import { TenantsModule } from './modules/tenants/tenants.module';

@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    SecurityModule,
    HealthModule,
    AuthModule,
    TenantsModule,
  ],
})
export class AppModule {}
