import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TenantStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ListPlatformTenantsQueryDto {
  @ApiPropertyOptional({ enum: TenantStatus })
  @IsOptional()
  @IsEnum(TenantStatus)
  status?: TenantStatus;

  @ApiPropertyOptional({ description: 'Busca por nombre o slug' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

export class CreatePlatformTenantDto {
  @ApiProperty({ example: 'Café del Sur' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ example: 'cafe-del-sur' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  slug?: string;

  @ApiPropertyOptional({ enum: TenantStatus, default: TenantStatus.ACTIVE })
  @IsOptional()
  @IsEnum(TenantStatus)
  status?: TenantStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ example: 'owner@comercio.com' })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  ownerEmail?: string;

  @ApiPropertyOptional({ example: 'Carlos Owner' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  ownerFullName?: string;

  @ApiPropertyOptional({
    description:
      'Requerida si el ownerEmail no existe. Nunca se registra en auditoría.',
    minLength: 8,
    maxLength: 128,
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  ownerPassword?: string;
}

export class UpdatePlatformTenantStatusDto {
  @ApiProperty({ enum: TenantStatus })
  @IsEnum(TenantStatus)
  status!: TenantStatus;

  @ApiPropertyOptional({ example: 'Documentación incompleta' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class PlatformTenantCategoryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty()
  name!: string;
}

export class PlatformTenantCountsDto {
  @ApiProperty()
  members!: number;

  @ApiProperty()
  branches!: number;
}

export class PlatformTenantListItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty()
  status!: string;

  @ApiPropertyOptional({ type: PlatformTenantCategoryDto, nullable: true })
  category!: PlatformTenantCategoryDto | null;

  @ApiProperty({ type: PlatformTenantCountsDto })
  counts!: PlatformTenantCountsDto;

  @ApiProperty()
  createdAt!: string;
}

export class PlatformTenantListResponseDto {
  @ApiProperty({ type: [PlatformTenantListItemDto] })
  items!: PlatformTenantListItemDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;
}
