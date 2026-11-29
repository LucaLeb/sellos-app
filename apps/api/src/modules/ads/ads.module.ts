import { Module } from '@nestjs/common';
import { PlatformAdminGuard } from '../../common/guards/platform-admin.guard';
import { TenantMemberGuard } from '../../common/guards/tenant-member.guard';
import { AuthModule } from '../auth/auth.module';
import { AdminAdsController } from './admin-ads.controller';
import { AdsService } from './ads.service';
import { MerchantAdsController } from './merchant-ads.controller';

@Module({
  imports: [AuthModule],
  controllers: [AdminAdsController, MerchantAdsController],
  providers: [AdsService, PlatformAdminGuard, TenantMemberGuard],
  exports: [AdsService],
})
export class AdsModule {}
