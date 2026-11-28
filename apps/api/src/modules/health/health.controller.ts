import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  LiveHealthResponseDto,
  ReadyHealthErrorDto,
  ReadyHealthOkDto,
} from './dto/health-response.dto';
import {
  DATABASE_HEALTH_CHECKER,
  type DatabaseHealthChecker,
} from './health.constants';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    @Inject(DATABASE_HEALTH_CHECKER)
    private readonly databaseHealthChecker: DatabaseHealthChecker,
  ) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe (sin dependencias externas)' })
  @ApiOkResponse({ type: LiveHealthResponseDto })
  live(): LiveHealthResponseDto {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe (verifica conectividad MySQL)' })
  @ApiOkResponse({ type: ReadyHealthOkDto })
  @ApiServiceUnavailableResponse({ type: ReadyHealthErrorDto })
  async ready(): Promise<ReadyHealthOkDto> {
    const timestamp = new Date().toISOString();
    const isDatabaseUp = await this.databaseHealthChecker.ping();

    if (!isDatabaseUp) {
      const payload: ReadyHealthErrorDto = {
        status: 'error',
        database: 'down',
        timestamp,
      };
      throw new ServiceUnavailableException(payload);
    }

    return {
      status: 'ok',
      database: 'up',
      timestamp,
    };
  }
}
