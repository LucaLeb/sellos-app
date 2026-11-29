import { Module } from '@nestjs/common';
import { PlatformAdminGuard } from '../../common/guards/platform-admin.guard';
import { TenantMemberGuard } from '../../common/guards/tenant-member.guard';
import { AuthModule } from '../auth/auth.module';
import { AdminBillingController } from './admin-billing.controller';
import { BillingService } from './billing.service';
import { MerchantBillingController } from './merchant-billing.controller';

@Module({
  imports: [AuthModule],
  controllers: [AdminBillingController, MerchantBillingController],
  providers: [BillingService, PlatformAdminGuard, TenantMemberGuard],
  exports: [BillingService],
})
export class BillingModule {}
