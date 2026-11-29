import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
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
  BranchDto,
  CreateBranchDto,
  UpdateBranchDto,
} from './dto/branch.dto';
import {
  MerchantProfileResponseDto,
  UpdateMerchantProfileDto,
} from './dto/merchant-profile.dto';
import {
  CreateTenantMemberDto,
  TenantMemberDto,
  UpdateTenantMemberDto,
} from './dto/tenant-member.dto';
import { MerchantsService } from './merchants.service';

@ApiTags('Merchants')
@ApiBearerAuth('bearer')
@Controller('tenants/:tenantId')
@UseGuards(JwtAuthGuard, TenantMemberGuard)
export class MerchantTenantController {
  constructor(private readonly merchantsService: MerchantsService) {}

  @Get('profile')
  @ApiOperation({ summary: 'Obtener el perfil comercial del comercio' })
  @ApiOkResponse({ type: MerchantProfileResponseDto })
  getProfile(
    @CurrentTenant() context: AuthenticatedTenantContext,
  ): Promise<MerchantProfileResponseDto> {
    return this.merchantsService.getProfile(context.tenant.id);
  }

  @Put('profile')
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Actualizar perfil comercial (OWNER/ADMIN)' })
  @ApiOkResponse({ type: MerchantProfileResponseDto })
  updateProfile(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateMerchantProfileDto,
  ): Promise<MerchantProfileResponseDto> {
    return this.merchantsService.updateProfile(
      context.tenant.id,
      user.id,
      dto,
    );
  }

  @Get('branches')
  @ApiOperation({ summary: 'Listar sucursales y horarios del comercio' })
  @ApiOkResponse({ type: [BranchDto] })
  listBranches(
    @CurrentTenant() context: AuthenticatedTenantContext,
  ): Promise<BranchDto[]> {
    return this.merchantsService.listBranches(context.tenant.id);
  }

  @Post('branches')
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Crear sucursal (OWNER/ADMIN)' })
  @ApiCreatedResponse({ type: BranchDto })
  createBranch(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateBranchDto,
  ): Promise<BranchDto> {
    return this.merchantsService.createBranch(
      context.tenant.id,
      user.id,
      dto,
    );
  }

  @Patch('branches/:branchId')
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Actualizar sucursal y horarios (OWNER/ADMIN)' })
  @ApiOkResponse({ type: BranchDto })
  updateBranch(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('branchId') branchId: string,
    @Body() dto: UpdateBranchDto,
  ): Promise<BranchDto> {
    return this.merchantsService.updateBranch(
      context.tenant.id,
      branchId,
      user.id,
      dto,
    );
  }

  @Delete('branches/:branchId')
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Desactivar sucursal (baja lógica, OWNER/ADMIN)' })
  @ApiOkResponse({ type: BranchDto })
  deactivateBranch(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('branchId') branchId: string,
  ): Promise<BranchDto> {
    return this.merchantsService.deactivateBranch(
      context.tenant.id,
      branchId,
      user.id,
    );
  }

  @Get('members')
  @RequireTenantRoles('OWNER', 'ADMIN', 'MANAGER')
  @ApiOperation({ summary: 'Listar miembros del comercio (OWNER/ADMIN/MANAGER)' })
  @ApiOkResponse({ type: [TenantMemberDto] })
  listMembers(
    @CurrentTenant() context: AuthenticatedTenantContext,
  ): Promise<TenantMemberDto[]> {
    return this.merchantsService.listMembers(context.tenant.id);
  }

  @Post('members')
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Agregar miembro del comercio (OWNER/ADMIN)' })
  @ApiCreatedResponse({ type: TenantMemberDto })
  createMember(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTenantMemberDto,
  ): Promise<TenantMemberDto> {
    return this.merchantsService.createMember(
      context.tenant.id,
      context.membership.role,
      user.id,
      dto,
    );
  }

  @Patch('members/:memberId')
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Actualizar rol o estado de un miembro (OWNER/ADMIN)' })
  @ApiOkResponse({ type: TenantMemberDto })
  updateMember(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateTenantMemberDto,
  ): Promise<TenantMemberDto> {
    return this.merchantsService.updateMember(
      context.tenant.id,
      context.membership.role,
      user.id,
      memberId,
      dto,
    );
  }

  @Delete('members/:memberId')
  @RequireTenantRoles('OWNER', 'ADMIN')
  @ApiOperation({ summary: 'Suspender miembro del comercio (OWNER/ADMIN)' })
  @ApiOkResponse({ type: TenantMemberDto })
  deactivateMember(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('memberId') memberId: string,
  ): Promise<TenantMemberDto> {
    return this.merchantsService.deactivateMember(
      context.tenant.id,
      context.membership.role,
      user.id,
      memberId,
    );
  }
}
