import { Module } from '@nestjs/common';
import { TenantMemberGuard } from '../../common/guards/tenant-member.guard';
import { AuthModule } from '../auth/auth.module';
import { ConsumerPromotionsController } from './consumer-promotions.controller';
import { MerchantPromotionsController } from './merchant-promotions.controller';
import { PromotionsService } from './promotions.service';

@Module({
  imports: [AuthModule],
  controllers: [MerchantPromotionsController, ConsumerPromotionsController],
  providers: [PromotionsService, TenantMemberGuard],
  exports: [PromotionsService],
})
export class PromotionsModule {}
