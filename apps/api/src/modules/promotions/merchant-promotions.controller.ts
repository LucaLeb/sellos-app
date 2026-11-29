import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireTenantRoles } from '../../common/decorators/require-tenant-roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantMemberGuard } from '../../common/guards/tenant-member.guard';
import type {
  AuthenticatedTenantContext,
  AuthenticatedUser,
} from '../../common/types/auth-context.types';
import {
  CreatePromotionDto,
  PromotionDto,
  PromotionRedeemResponseDto,
  PromotionRedemptionDto,
  RedeemPromotionDto,
  UpdatePromotionDto,
} from './dto/promotion.dto';
import { PromotionsService } from './promotions.service';

@ApiTags('Promotions')
@ApiBearerAuth('bearer')
@Controller('tenants/:tenantId/promotions')
@UseGuards(JwtAuthGuard, TenantMemberGuard)
export class MerchantPromotionsController {
  constructor(private readonly promotionsService: PromotionsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar promociones y cupones del comercio' })
  @ApiOkResponse({ type: [PromotionDto] })
  list(
    @CurrentTenant() context: AuthenticatedTenantContext,
  ): Promise<PromotionDto[]> {
    return this.promotionsService.list(context.tenant.id);
  }

  @Post()
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Crear promoción o cupón (OWNER/ADMIN)' })
  @ApiCreatedResponse({ type: PromotionDto })
  create(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePromotionDto,
  ): Promise<PromotionDto> {
    return this.promotionsService.create(context.tenant.id, user.id, dto);
  }

  @Patch(':promotionId')
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Actualizar promoción (OWNER/ADMIN)' })
  @ApiOkResponse({ type: PromotionDto })
  update(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('promotionId') promotionId: string,
    @Body() dto: UpdatePromotionDto,
  ): Promise<PromotionDto> {
    return this.promotionsService.update(
      context.tenant.id,
      promotionId,
      user.id,
      dto,
    );
  }

  @Post('redeem')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Canjear promoción/cupón (idempotente)' })
  @ApiOkResponse({ type: PromotionRedeemResponseDto })
  redeem(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RedeemPromotionDto,
  ): Promise<PromotionRedeemResponseDto> {
    return this.promotionsService.redeem(context.tenant.id, user.id, dto);
  }

  @Get('redemptions')
  @RequireTenantRoles('OWNER', 'ADMIN', 'MANAGER')
  @ApiOperation({ summary: 'Historial de canjes de promociones' })
  @ApiOkResponse({ type: [PromotionRedemptionDto] })
  listRedemptions(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @Query('promotionId') promotionId?: string,
  ): Promise<PromotionRedemptionDto[]> {
    return this.promotionsService.listRedemptions(context.tenant.id, promotionId);
  }
}
