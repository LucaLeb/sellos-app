import { Body, Controller, Get, Post, Put, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../../common/types/auth-context.types';
import {
  IssueQrResponseDto,
} from '../qr/dto/qr.dto';
import { QrService } from '../qr/qr.service';
import {
  ConsumerProfileResponseDto,
  UpdateConsumerProfileDto,
} from './dto/consumer-profile.dto';
import { ConsumerService } from './consumer.service';

@ApiTags('Consumer')
@ApiBearerAuth('bearer')
@Controller('consumer')
@UseGuards(JwtAuthGuard)
export class ConsumerController {
  constructor(
    private readonly consumerService: ConsumerService,
    private readonly qrService: QrService,
  ) {}

  @Get('profile')
  @ApiOperation({ summary: 'Obtener el perfil del consumidor autenticado' })
  @ApiOkResponse({ type: ConsumerProfileResponseDto })
  getProfile(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ConsumerProfileResponseDto> {
    return this.consumerService.getProfile(user.id);
  }

  @Put('profile')
  @ApiOperation({ summary: 'Actualizar el perfil del consumidor autenticado' })
  @ApiOkResponse({ type: ConsumerProfileResponseDto })
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateConsumerProfileDto,
  ): Promise<ConsumerProfileResponseDto> {
    return this.consumerService.updateProfile(user.id, dto);
  }

  @Post('qr')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Emitir un QR personal firmado, de corta duración y un solo uso',
  })
  @ApiCreatedResponse({ type: IssueQrResponseDto })
  issueQr(@CurrentUser() user: AuthenticatedUser): Promise<IssueQrResponseDto> {
    return this.qrService.issueForUser(user.id);
  }
}
