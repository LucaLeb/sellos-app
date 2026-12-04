import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireTenantRoles } from '../../common/decorators/require-tenant-roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantMemberGuard } from '../../common/guards/tenant-member.guard';
import type {
  AuthenticatedTenantContext,
  AuthenticatedUser,
} from '../../common/types/auth-context.types';
import { ScanQrDto, ScanQrResponseDto } from '../qr/dto/qr.dto';
import { QrService } from '../qr/qr.service';

@ApiTags('Merchants')
@ApiBearerAuth('bearer')
@Controller('tenants/:tenantId/qr')
@UseGuards(JwtAuthGuard, TenantMemberGuard)
@RequireTenantRoles('OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE')
export class MerchantQrController {
  constructor(private readonly qrService: QrService) {}

  @Post('scan')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Validar QR o código manual de consumidor: firma, vencimiento y uso único',
  })
  @ApiOkResponse({ type: ScanQrResponseDto })
  scan(
    @CurrentTenant() context: AuthenticatedTenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ScanQrDto,
  ): Promise<ScanQrResponseDto> {
    return this.qrService.scan({
      ...(dto.token ? { token: dto.token } : {}),
      ...(dto.manualCode ? { manualCode: dto.manualCode } : {}),
      tenantId: context.tenant.id,
      actorUserId: user.id,
      ...(dto.branchId ? { branchId: dto.branchId } : {}),
    });
  }
}
