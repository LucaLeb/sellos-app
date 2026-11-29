import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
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
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePlatformAdmin } from '../../common/decorators/require-platform-admin.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PlatformAdminGuard } from '../../common/guards/platform-admin.guard';
import type { AuthenticatedUser } from '../../common/types/auth-context.types';
import { BillingService } from './billing.service';
import {
  CreatePlanDto,
  ListSubscriptionsQueryDto,
  PlanDto,
  SubscriptionDto,
  TenantSubscriptionListResponseDto,
  UpdatePlanDto,
  UpsertSubscriptionDto,
} from './dto/billing.dto';

@ApiTags('Billing Admin')
@ApiBearerAuth('bearer')
@Controller('admin')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
@RequirePlatformAdmin()
export class AdminBillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('plans')
  @ApiOperation({ summary: 'Listar planes de suscripción' })
  @ApiOkResponse({ type: [PlanDto] })
  listPlans(): Promise<PlanDto[]> {
    return this.billingService.listPlans();
  }

  @Post('plans')
  @ApiOperation({ summary: 'Crear plan (superadmin)' })
  @ApiCreatedResponse({ type: PlanDto })
  createPlan(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePlanDto,
  ): Promise<PlanDto> {
    return this.billingService.createPlan(user.id, dto);
  }

  @Patch('plans/:planId')
  @ApiOperation({ summary: 'Actualizar plan (superadmin)' })
  @ApiOkResponse({ type: PlanDto })
  updatePlan(
    @CurrentUser() user: AuthenticatedUser,
    @Param('planId') planId: string,
    @Body() dto: UpdatePlanDto,
  ): Promise<PlanDto> {
    return this.billingService.updatePlan(user.id, planId, dto);
  }

  @Get('subscriptions')
  @ApiOperation({ summary: 'Listar comercios y sus suscripciones' })
  @ApiOkResponse({ type: TenantSubscriptionListResponseDto })
  listSubscriptions(
    @Query() query: ListSubscriptionsQueryDto,
  ): Promise<TenantSubscriptionListResponseDto> {
    return this.billingService.listSubscriptions(query);
  }

  @Put('tenants/:tenantId/subscription')
  @ApiOperation({ summary: 'Asignar plan o cambiar estado de suscripción' })
  @ApiOkResponse({ type: SubscriptionDto })
  upsertSubscription(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tenantId') tenantId: string,
    @Body() dto: UpsertSubscriptionDto,
  ): Promise<SubscriptionDto> {
    return this.billingService.upsertSubscription(user.id, tenantId, dto);
  }
}
