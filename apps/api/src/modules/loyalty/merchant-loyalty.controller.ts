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
  CreateLoyaltyProgramDto,
  CreateLoyaltyTierDto,
  CreateRewardDto,
  EarnLoyaltyDto,
  LoyaltyEarnResponseDto,
  LoyaltyProgramDto,
  LoyaltyRedeemResponseDto,
  LoyaltyTierDto,
  LoyaltyTransactionDto,
  RedeemLoyaltyDto,
  RewardDto,
  UpdateLoyaltyProgramDto,
  UpdateLoyaltyTierDto,
  UpdateRewardDto,
} from './dto/loyalty.dto';
import {
  LoyaltyService,
  type MerchantCustomerAccount,
  type MerchantCustomerLoyalty,
} from './loyalty.service';

@ApiTags('Loyalty')
@ApiBearerAuth('bearer')
@Controller('tenants/:tenantId/loyalty')
@UseGuards(JwtAuthGuard, TenantMemberGuard)
export class MerchantLoyaltyController {
  constructor(private readonly loyaltyService: LoyaltyService) {}

  @Get('programs')
  @ApiOperation({ summary: 'Listar programas de fidelización del comercio' })
  @ApiOkResponse({ type: [LoyaltyProgramDto] })
  listPrograms(
    @CurrentTenant() context: AuthenticatedTenantContext,
  ): Promise<LoyaltyProgramDto[]> {
    return this.loyaltyService.listPrograms(context.tenant.id);
  }

  @Post('programs')
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Crear programa de sellos o puntos (OWNER/ADMIN)' })
  @ApiCreatedResponse({ type: LoyaltyProgramDto })
  createProgram(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateLoyaltyProgramDto,
  ): Promise<LoyaltyProgramDto> {
    return this.loyaltyService.createProgram(context.tenant.id, user.id, dto);
  }

  @Patch('programs/:programId')
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Actualizar programa (OWNER/ADMIN)' })
  @ApiOkResponse({ type: LoyaltyProgramDto })
  updateProgram(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('programId') programId: string,
    @Body() dto: UpdateLoyaltyProgramDto,
  ): Promise<LoyaltyProgramDto> {
    return this.loyaltyService.updateProgram(
      context.tenant.id,
      programId,
      user.id,
      dto,
    );
  }

  @Get('programs/:programId/rewards')
  @ApiOperation({ summary: 'Listar recompensas de un programa' })
  @ApiOkResponse({ type: [RewardDto] })
  listRewards(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @Param('programId') programId: string,
  ): Promise<RewardDto[]> {
    return this.loyaltyService.listRewards(context.tenant.id, programId);
  }

  @Post('programs/:programId/rewards')
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Crear recompensa (OWNER/ADMIN)' })
  @ApiCreatedResponse({ type: RewardDto })
  createReward(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('programId') programId: string,
    @Body() dto: CreateRewardDto,
  ): Promise<RewardDto> {
    return this.loyaltyService.createReward(
      context.tenant.id,
      programId,
      user.id,
      dto,
    );
  }

  @Patch('programs/:programId/rewards/:rewardId')
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Actualizar recompensa (OWNER/ADMIN)' })
  @ApiOkResponse({ type: RewardDto })
  updateReward(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('programId') programId: string,
    @Param('rewardId') rewardId: string,
    @Body() dto: UpdateRewardDto,
  ): Promise<RewardDto> {
    return this.loyaltyService.updateReward(
      context.tenant.id,
      programId,
      rewardId,
      user.id,
      dto,
    );
  }

  @Get('programs/:programId/tiers')
  @ApiOperation({ summary: 'Listar niveles de un programa' })
  @ApiOkResponse({ type: [LoyaltyTierDto] })
  listTiers(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @Param('programId') programId: string,
  ): Promise<LoyaltyTierDto[]> {
    return this.loyaltyService.listTiers(context.tenant.id, programId);
  }

  @Post('programs/:programId/tiers')
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Crear nivel de fidelización (OWNER/ADMIN)' })
  @ApiCreatedResponse({ type: LoyaltyTierDto })
  createTier(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('programId') programId: string,
    @Body() dto: CreateLoyaltyTierDto,
  ): Promise<LoyaltyTierDto> {
    return this.loyaltyService.createTier(
      context.tenant.id,
      programId,
      user.id,
      dto,
    );
  }

  @Patch('programs/:programId/tiers/:tierId')
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Actualizar nivel (OWNER/ADMIN)' })
  @ApiOkResponse({ type: LoyaltyTierDto })
  updateTier(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('programId') programId: string,
    @Param('tierId') tierId: string,
    @Body() dto: UpdateLoyaltyTierDto,
  ): Promise<LoyaltyTierDto> {
    return this.loyaltyService.updateTier(
      context.tenant.id,
      programId,
      tierId,
      user.id,
      dto,
    );
  }

  @Post('earn')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Acreditar sello o puntos a un consumidor (idempotente)',
  })
  @ApiOkResponse({ type: LoyaltyEarnResponseDto })
  earn(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: EarnLoyaltyDto,
  ): Promise<LoyaltyEarnResponseDto> {
    return this.loyaltyService.earn(context.tenant.id, user.id, dto);
  }

  @Post('redeem')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Canjear una recompensa (idempotente)' })
  @ApiOkResponse({ type: LoyaltyRedeemResponseDto })
  redeem(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RedeemLoyaltyDto,
  ): Promise<LoyaltyRedeemResponseDto> {
    return this.loyaltyService.redeem(context.tenant.id, user.id, dto);
  }

  @Get('customers')
  @RequireTenantRoles('OWNER', 'ADMIN', 'MANAGER')
  @ApiOperation({ summary: 'Listar consumidores vinculados con saldos' })
  listCustomers(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @Query('programId') programId?: string,
  ): Promise<MerchantCustomerAccount[]> {
    return this.loyaltyService.listCustomers(context.tenant.id, programId);
  }

  @Get('customers/:userId')
  @ApiOperation({ summary: 'Obtener saldos y recompensas de un consumidor' })
  getCustomer(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @Param('userId') userId: string,
  ): Promise<MerchantCustomerLoyalty> {
    return this.loyaltyService.getCustomerLoyalty(context.tenant.id, userId);
  }

  @Get('transactions')
  @RequireTenantRoles('OWNER', 'ADMIN', 'MANAGER')
  @ApiOperation({ summary: 'Historial de movimientos de fidelización' })
  @ApiOkResponse({ type: [LoyaltyTransactionDto] })
  listTransactions(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @Query('programId') programId?: string,
    @Query('userId') userId?: string,
  ): Promise<LoyaltyTransactionDto[]> {
    return this.loyaltyService.listTransactions(context.tenant.id, {
      programId,
      userId,
    });
  }
}
