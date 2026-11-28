import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePlatformAdmin } from '../../common/decorators/require-platform-admin.decorator';
import { RequireTenantRoles } from '../../common/decorators/require-tenant-roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PlatformAdminGuard } from '../../common/guards/platform-admin.guard';
import { TenantMemberGuard } from '../../common/guards/tenant-member.guard';
import type {
  AuthenticatedTenantContext,
  AuthenticatedUser,
} from '../../common/types/auth-context.types';
import {
  PlatformAdminCheckResponseDto,
  TenantAdminCheckResponseDto,
  TenantContextResponseDto,
} from './dto/tenant-context-response.dto';

@ApiTags('Tenants')
@ApiBearerAuth('bearer')
@Controller()
export class TenantsController {
  @Get('tenants/:tenantId/context')
  @UseGuards(JwtAuthGuard, TenantMemberGuard)
  @RequireTenantRoles('OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE')
  @ApiOperation({
    summary: 'Resolver contexto del comercio validado por membresía en DB',
  })
  @ApiOkResponse({ type: TenantContextResponseDto })
  getTenantContext(
    @CurrentTenant() tenantContext: AuthenticatedTenantContext,
  ): TenantContextResponseDto {
    return {
      tenant: tenantContext.tenant,
      membership: tenantContext.membership,
    };
  }

  @Get('tenants/:tenantId/admin-check')
  @UseGuards(JwtAuthGuard, TenantMemberGuard)
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({
    summary: 'Verificar privilegios administrativos (OWNER/ADMIN) sobre comercio',
  })
  @ApiOkResponse({ type: TenantAdminCheckResponseDto })
  checkTenantAdmin(
    @CurrentTenant() tenantContext: AuthenticatedTenantContext,
  ): TenantAdminCheckResponseDto {
    return {
      authorized: true,
      tenant: tenantContext.tenant,
      membership: tenantContext.membership,
    };
  }

  @Get('admin/platform-check')
  @UseGuards(JwtAuthGuard, PlatformAdminGuard)
  @RequirePlatformAdmin()
  @ApiOperation({
    summary: 'Verificar privilegios globales de superadministrador',
  })
  @ApiOkResponse({ type: PlatformAdminCheckResponseDto })
  checkPlatformAdmin(
    @CurrentUser() user: AuthenticatedUser,
  ): PlatformAdminCheckResponseDto {
    return {
      authorized: true,
      isPlatformAdmin: true,
      userId: user.id,
    };
  }
}
