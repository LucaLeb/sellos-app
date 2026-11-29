import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantCategoryDto } from './dto/merchant-category.dto';
import { MerchantsService } from './merchants.service';

@ApiTags('Merchants')
@ApiBearerAuth('bearer')
@Controller('tenant-categories')
@UseGuards(JwtAuthGuard)
export class TenantCategoriesController {
  constructor(private readonly merchantsService: MerchantsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar categorías de comercios disponibles' })
  @ApiOkResponse({ type: [TenantCategoryDto] })
  list(): Promise<TenantCategoryDto[]> {
    return this.merchantsService.listCategories();
  }
}
