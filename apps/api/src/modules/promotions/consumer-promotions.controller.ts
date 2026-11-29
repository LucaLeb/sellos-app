import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ConsumerPromotionDto } from './dto/promotion.dto';
import { PromotionsService } from './promotions.service';

@ApiTags('Consumer Promotions')
@ApiBearerAuth('bearer')
@Controller('consumer/promotions')
@UseGuards(JwtAuthGuard)
export class ConsumerPromotionsController {
  constructor(private readonly promotionsService: PromotionsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar promociones activas publicadas por comercios' })
  @ApiOkResponse({ type: [ConsumerPromotionDto] })
  list(): Promise<ConsumerPromotionDto[]> {
    return this.promotionsService.listConsumerPromotions();
  }
}
