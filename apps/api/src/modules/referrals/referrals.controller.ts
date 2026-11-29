import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../../common/types/auth-context.types';
import {
  ApplyReferralDto,
  ReferralDto,
  ReferralOverviewDto,
} from './dto/referral.dto';
import { ReferralsService } from './referrals.service';

@ApiTags('Referrals')
@ApiBearerAuth('bearer')
@Controller('consumer/referral')
@UseGuards(JwtAuthGuard)
export class ReferralsController {
  constructor(private readonly referralsService: ReferralsService) {}

  @Get()
  @ApiOperation({ summary: 'Obtener código de invitación y referidos propios' })
  @ApiOkResponse({ type: ReferralOverviewDto })
  overview(@CurrentUser() user: AuthenticatedUser): Promise<ReferralOverviewDto> {
    return this.referralsService.getOverview(user.id);
  }

  @Post('apply')
  @ApiOperation({ summary: 'Aplicar un código de invitación' })
  @ApiCreatedResponse({ type: ReferralDto })
  apply(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ApplyReferralDto,
  ): Promise<ReferralDto> {
    return this.referralsService.apply(user.id, dto.code);
  }
}
