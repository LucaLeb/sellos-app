import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { RequireTenantRoles } from '../../common/decorators/require-tenant-roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantMemberGuard } from '../../common/guards/tenant-member.guard';
import type { AuthenticatedTenantContext } from '../../common/types/auth-context.types';
import { BillingService } from './billing.service';
import { SubscriptionDto } from './dto/billing.dto';

@ApiTags('Billing')
@ApiBearerAuth('bearer')
@Controller('tenants/:tenantId')
@UseGuards(JwtAuthGuard, TenantMemberGuard)
export class MerchantBillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('subscription')
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Ver plan y estado de suscripción del comercio' })
  @ApiOkResponse({ type: SubscriptionDto })
  getSubscription(
    @CurrentTenant() context: AuthenticatedTenantContext,
  ): Promise<SubscriptionDto | null> {
    return this.billingService.getTenantSubscription(context.tenant.id);
  }
}
