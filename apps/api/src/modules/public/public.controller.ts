import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  AdTrackResponseDto,
  ListPublicMerchantsQueryDto,
  ListPublicPromotionsQueryDto,
  PublicCategoryDto,
  PublicMerchantDetailDto,
  PublicMerchantListResponseDto,
  PublicPromotionListResponseDto,
} from './dto/public.dto';
import { PublicService } from './public.service';

@ApiTags('Public')
@Controller('public')
export class PublicController {
  constructor(private readonly publicService: PublicService) {}

  @Get('categories')
  @ApiOperation({ summary: 'Listar categorías públicas del directorio' })
  @ApiOkResponse({ type: [PublicCategoryDto] })
  listCategories(): Promise<PublicCategoryDto[]> {
    return this.publicService.listCategories();
  }

  @Get('merchants')
  @ApiOperation({ summary: 'Buscar comercios publicados y activos' })
  @ApiOkResponse({ type: PublicMerchantListResponseDto })
  listMerchants(
    @Query() query: ListPublicMerchantsQueryDto,
  ): Promise<PublicMerchantListResponseDto> {
    return this.publicService.listMerchants(query);
  }

  @Get('merchants/:slug')
  @ApiOperation({ summary: 'Ver ficha pública de un comercio' })
  @ApiOkResponse({ type: PublicMerchantDetailDto })
  getMerchant(@Param('slug') slug: string): Promise<PublicMerchantDetailDto> {
    return this.publicService.getMerchantBySlug(slug);
  }

  @Get('promotions')
  @ApiOperation({ summary: 'Listar promociones públicas activas' })
  @ApiOkResponse({ type: PublicPromotionListResponseDto })
  listPromotions(
    @Query() query: ListPublicPromotionsQueryDto,
  ): Promise<PublicPromotionListResponseDto> {
    return this.publicService.listPublicPromotions(query);
  }

  @Post('ads/:campaignId/click')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: 'Registrar clic en un espacio publicitario' })
  @ApiOkResponse({ type: AdTrackResponseDto })
  trackClick(@Param('campaignId') campaignId: string): Promise<{ tracked: boolean }> {
    return this.publicService.trackClick(campaignId);
  }
}
