import { Module } from '@nestjs/common';
import { PlatformAdminGuard } from '../../common/guards/platform-admin.guard';
import { TenantMemberGuard } from '../../common/guards/tenant-member.guard';
import { AuthModule } from '../auth/auth.module';
import { TenantsController } from './tenants.controller';

@Module({
  imports: [AuthModule],
  controllers: [TenantsController],
  providers: [TenantMemberGuard, PlatformAdminGuard],
  exports: [TenantMemberGuard, PlatformAdminGuard],
})
export class TenantsModule {}
