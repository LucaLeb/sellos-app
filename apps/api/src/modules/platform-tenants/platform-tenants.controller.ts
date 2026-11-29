import {
  Body,
  Controller,
  Get,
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
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePlatformAdmin } from '../../common/decorators/require-platform-admin.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PlatformAdminGuard } from '../../common/guards/platform-admin.guard';
import type { AuthenticatedUser } from '../../common/types/auth-context.types';
import {
  CreatePlatformTenantDto,
  ListPlatformTenantsQueryDto,
  PlatformTenantListItemDto,
  PlatformTenantListResponseDto,
  UpdatePlatformTenantStatusDto,
} from './dto/platform-tenant.dto';
import { PlatformTenantsService } from './platform-tenants.service';

@ApiTags('Platform Admin')
@ApiBearerAuth('bearer')
@Controller('admin/tenants')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
@RequirePlatformAdmin()
export class PlatformTenantsController {
  constructor(private readonly platformTenantsService: PlatformTenantsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar comercios de la plataforma (superadmin)' })
  @ApiOkResponse({ type: PlatformTenantListResponseDto })
  list(
    @Query() query: ListPlatformTenantsQueryDto,
  ): Promise<PlatformTenantListResponseDto> {
    return this.platformTenantsService.list(query);
  }

  @Post()
  @ApiOperation({ summary: 'Crear comercio desde superadministración' })
  @ApiCreatedResponse({ type: PlatformTenantListItemDto })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePlatformTenantDto,
  ): Promise<PlatformTenantListItemDto> {
    return this.platformTenantsService.create(user.id, dto);
  }

  @Patch(':tenantId/status')
  @ApiOperation({
    summary: 'Aprobar, activar o suspender un comercio (superadmin)',
  })
  @ApiOkResponse({ type: PlatformTenantListItemDto })
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tenantId') tenantId: string,
    @Body() dto: UpdatePlatformTenantStatusDto,
  ): Promise<PlatformTenantListItemDto> {
    return this.platformTenantsService.updateStatus(user.id, tenantId, dto);
  }
}
