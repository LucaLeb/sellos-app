import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class IssueQrResponseDto {
  @ApiProperty({ description: 'Contenido firmado del QR personal' })
  token!: string;

  @ApiProperty()
  expiresAt!: string;

  @ApiProperty({ example: 60 })
  expiresInSeconds!: number;
}

export class ScanQrDto {
  @ApiProperty({ description: 'Contenido del QR presentado por el consumidor' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  token!: string;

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
