import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { RequireTenantRoles } from '../../common/decorators/require-tenant-roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantMemberGuard } from '../../common/guards/tenant-member.guard';
import type { AuthenticatedTenantContext } from '../../common/types/auth-context.types';
import { AdsService } from './ads.service';
import { AdCampaignDto } from './dto/ad-campaign.dto';

@ApiTags('Ads')
@ApiBearerAuth('bearer')
@Controller('tenants/:tenantId/ad-campaigns')
@UseGuards(JwtAuthGuard, TenantMemberGuard)
export class MerchantAdsController {
  constructor(private readonly adsService: AdsService) {}

  @Get()
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Ver campañas publicitarias y métricas del comercio' })
  @ApiOkResponse({ type: [AdCampaignDto] })
  list(
    @CurrentTenant() context: AuthenticatedTenantContext,
  ): Promise<AdCampaignDto[]> {
    return this.adsService.listForTenant(context.tenant.id);
  }
}
