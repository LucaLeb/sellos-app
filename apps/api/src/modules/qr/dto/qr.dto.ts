import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class IssueQrResponseDto {
  @ApiProperty({ description: 'Contenido firmado del QR personal' })
  token!: string;

  @ApiProperty({
    description: 'Código manual agrupado para dictar cuando no hay lector',
    example: 'ABCD-EFGH',
  })
  manualCode!: string;

  @ApiProperty()
  expiresAt!: string;

  @ApiProperty({ example: 60 })
  expiresInSeconds!: number;
}

export class ScanQrDto {
  @ApiPropertyOptional({
    description: 'Contenido firmado del QR presentado por el consumidor',
  })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  token?: string;

  @ApiPropertyOptional({
    description: 'Código manual de 8 caracteres mostrado por el consumidor',
    example: 'ABCD-EFGH',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  manualCode?: string;

  @ApiPropertyOptional({ description: 'Sucursal donde se realiza el escaneo' })
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class ScanQrCustomerDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  displayName!: string;

  @ApiProperty()
  phoneVerified!: boolean;
}

export class ScanQrBranchDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;
}

export class ScanQrResponseDto {
  @ApiProperty({ type: ScanQrCustomerDto })
  customer!: ScanQrCustomerDto;

  @ApiProperty()
  tenantId!: string;

  @ApiPropertyOptional({ type: ScanQrBranchDto, nullable: true })
  branch!: ScanQrBranchDto | null;

  @ApiProperty()
  consumedAt!: string;
}
