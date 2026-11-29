import { Module } from '@nestjs/common';
import { TenantMemberGuard } from '../../common/guards/tenant-member.guard';
import { AuthModule } from '../auth/auth.module';
import { BillingModule } from '../billing/billing.module';
import { QrModule } from '../qr/qr.module';
import { MerchantQrController } from './merchant-qr.controller';
import { MerchantRegistrationController } from './merchant-registration.controller';
import { MerchantTenantController } from './merchant-tenant.controller';
import { MerchantsService } from './merchants.service';
import { TenantCategoriesController } from './tenant-categories.controller';

@Module({
  imports: [AuthModule, BillingModule, QrModule],
  controllers: [
    TenantCategoriesController,
    MerchantRegistrationController,
    MerchantTenantController,
    MerchantQrController,
  ],
  providers: [MerchantsService, TenantMemberGuard],
  exports: [MerchantsService],
})
export class MerchantsModule {}
