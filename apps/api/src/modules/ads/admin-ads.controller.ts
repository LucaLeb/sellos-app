import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePlatformAdmin } from '../../common/decorators/require-platform-admin.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PlatformAdminGuard } from '../../common/guards/platform-admin.guard';
import type { AuthenticatedUser } from '../../common/types/auth-context.types';
import { AdsService } from './ads.service';
import {
  AdCampaignDto,
  CreateAdCampaignDto,
  UpdateAdCampaignDto,
} from './dto/ad-campaign.dto';

@ApiTags('Ads Admin')
@ApiBearerAuth('bearer')
@Controller('admin/ad-campaigns')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
@RequirePlatformAdmin()
export class AdminAdsController {
  constructor(private readonly adsService: AdsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar campañas publicitarias' })
  @ApiOkResponse({ type: [AdCampaignDto] })
  list(): Promise<AdCampaignDto[]> {
    return this.adsService.listAll();
  }

  @Post()
  @ApiOperation({ summary: 'Crear campaña publicitaria (superadmin)' })
  @ApiCreatedResponse({ type: AdCampaignDto })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAdCampaignDto,
  ): Promise<AdCampaignDto> {
    return this.adsService.create(user.id, dto);
  }

  @Patch(':campaignId')
  @ApiOperation({ summary: 'Actualizar campaña publicitaria (superadmin)' })
  @ApiOkResponse({ type: AdCampaignDto })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('campaignId') campaignId: string,
    @Body() dto: UpdateAdCampaignDto,
  ): Promise<AdCampaignDto> {
    return this.adsService.update(user.id, campaignId, dto);
  }
}
