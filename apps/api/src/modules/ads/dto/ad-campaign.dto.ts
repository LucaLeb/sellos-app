import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { AdCampaignStatus, AdPlacement } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateAdCampaignDto {
  @ApiProperty()
  @IsUUID()
  tenantId!: string;

  @ApiProperty({ example: 'Destacado en Inicio' })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @ApiProperty({ enum: AdPlacement })
  @IsEnum(AdPlacement)
  placement!: AdPlacement;

  @ApiPropertyOptional({ enum: AdCampaignStatus, default: AdCampaignStatus.ACTIVE })
  @IsOptional()
  @IsEnum(AdCampaignStatus)
  status?: AdCampaignStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endsAt?: string;
}

export class UpdateAdCampaignDto extends PartialType(CreateAdCampaignDto) {}

export class AdCampaignDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tenantId!: string;

  @ApiPropertyOptional()
  tenantName?: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  placement!: string;

  @ApiProperty()
  status!: string;

  @ApiPropertyOptional({ nullable: true })
  startsAt!: string | null;

  @ApiPropertyOptional({ nullable: true })
  endsAt!: string | null;

  @ApiProperty()
  impressions!: number;

  @ApiProperty()
  clicks!: number;

  @ApiProperty()
  createdAt!: string;
}
