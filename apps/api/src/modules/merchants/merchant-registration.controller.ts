import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../../common/types/auth-context.types';
import {
  MerchantRegistrationResponseDto,
  RegisterTenantDto,
} from './dto/merchant-profile.dto';
import { MerchantsService } from './merchants.service';

@ApiTags('Merchants')
@ApiBearerAuth('bearer')
@Controller('tenants')
@UseGuards(JwtAuthGuard)
export class MerchantRegistrationController {
  constructor(private readonly merchantsService: MerchantsService) {}

  @Post()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Solicitar alta de un comercio (queda PENDING hasta aprobación)',
  })
  @ApiCreatedResponse({ type: MerchantRegistrationResponseDto })
  register(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RegisterTenantDto,
  ): Promise<MerchantRegistrationResponseDto> {
    return this.merchantsService.registerTenant(user.id, dto);
  }
}
