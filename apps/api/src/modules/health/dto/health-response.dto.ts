import { ApiProperty } from '@nestjs/swagger';

export class LiveHealthResponseDto {
  @ApiProperty({ example: 'ok' })
  status!: 'ok';

  @ApiProperty({ example: '2026-11-26T15:00:00.000Z' })
  timestamp!: string;
}

export class ReadyHealthOkDto {
  @ApiProperty({ example: 'ok' })
  status!: 'ok';

  @ApiProperty({ example: 'up' })
  database!: 'up';

  @ApiProperty({ example: '2026-11-26T15:00:00.000Z' })
  timestamp!: string;
}

export class ReadyHealthErrorDto {
  @ApiProperty({ example: 'error' })
  status!: 'error';

  @ApiProperty({ example: 'down' })
  database!: 'down';

  @ApiProperty({ example: '2026-11-26T15:00:00.000Z' })
  timestamp!: string;
}
