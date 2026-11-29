import { Module } from '@nestjs/common';
import { AppConfigModule } from './core/config/config.module';
import { PrismaModule } from './core/prisma/prisma.module';
import { SecurityModule } from './core/security/security.module';
import { AuthModule } from './modules/auth/auth.module';
import { ConsumerModule } from './modules/consumer/consumer.module';
import { HealthModule } from './modules/health/health.module';
import { MerchantsModule } from './modules/merchants/merchants.module';
import { PlatformTenantsModule } from './modules/platform-tenants/platform-tenants.module';
import { TenantsModule } from './modules/tenants/tenants.module';

@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    SecurityModule,
    HealthModule,
    AuthModule,
    ConsumerModule,
    TenantsModule,
    MerchantsModule,
    PlatformTenantsModule,
  ],
})
export class AppModule {}
