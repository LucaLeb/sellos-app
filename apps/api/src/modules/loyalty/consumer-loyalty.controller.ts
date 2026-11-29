import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../../common/types/auth-context.types';
import { LoyaltyTransactionDto } from './dto/loyalty.dto';
import {
  LoyaltyService,
  type ConsumerLoyaltyAccount,
} from './loyalty.service';

@ApiTags('Consumer Loyalty')
@ApiBearerAuth('bearer')
@Controller('consumer/loyalty')
@UseGuards(JwtAuthGuard)
export class ConsumerLoyaltyController {
  constructor(private readonly loyaltyService: LoyaltyService) {}

  @Get('accounts')
  @ApiOperation({ summary: 'Obtener tarjetas y saldos de fidelización propios' })
  listAccounts(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ConsumerLoyaltyAccount[]> {
    return this.loyaltyService.listMyAccounts(user.id);
  }

  @Get('transactions')
  @ApiOperation({ summary: 'Obtener historial de movimientos propios' })
  @ApiOkResponse({ type: [LoyaltyTransactionDto] })
  listTransactions(
    @CurrentUser() user: AuthenticatedUser,
    @Query('programId') programId?: string,
  ): Promise<LoyaltyTransactionDto[]> {
    return this.loyaltyService.listMyTransactions(user.id, programId);
  }
}
