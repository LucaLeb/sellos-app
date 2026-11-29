import { Module } from '@nestjs/common';
import { TenantMemberGuard } from '../../common/guards/tenant-member.guard';
import { AuthModule } from '../auth/auth.module';
import { ReferralsModule } from '../referrals/referrals.module';
import { ConsumerLoyaltyController } from './consumer-loyalty.controller';
import { LoyaltyService } from './loyalty.service';
import { MerchantLoyaltyController } from './merchant-loyalty.controller';

@Module({
  imports: [AuthModule, ReferralsModule],
  controllers: [ConsumerLoyaltyController, MerchantLoyaltyController],
  providers: [LoyaltyService, TenantMemberGuard],
  exports: [LoyaltyService],
})
export class LoyaltyModule {}
