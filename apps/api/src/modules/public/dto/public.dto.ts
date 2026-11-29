import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class ListPublicMerchantsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @ApiPropertyOptional({ description: 'Slug de categoría' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;
}

export class ListPublicPromotionsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @ApiPropertyOptional({ description: 'Slug de categoría' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;
}

export class PublicCategoryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty()
  merchantCount!: number;
}

export class PublicCategoryRefDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty()
  name!: string;
}

export class PublicPrimaryBranchDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  addressLine!: string;

  @ApiPropertyOptional({ nullable: true })
  city!: string | null;
}

export class PublicMerchantListItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;

  @ApiPropertyOptional({ nullable: true })
  description!: string | null;

  @ApiPropertyOptional({ type: PublicCategoryRefDto, nullable: true })
  category!: PublicCategoryRefDto | null;

  @ApiPropertyOptional({ nullable: true })
  city!: string | null;

  @ApiPropertyOptional({ nullable: true })
  addressLine!: string | null;

  @ApiPropertyOptional({ nullable: true })
  logoUrl!: string | null;

  @ApiPropertyOptional({ nullable: true })
  coverUrl!: string | null;

  @ApiPropertyOptional({ nullable: true })
  publicPhone!: string | null;

  @ApiProperty()
  branchCount!: number;

  @ApiPropertyOptional({ type: PublicPrimaryBranchDto, nullable: true })
  primaryBranch!: PublicPrimaryBranchDto | null;

  @ApiProperty()
  sponsored!: boolean;

  @ApiPropertyOptional({ nullable: true })
  sponsoredCampaignId!: string | null;
}

export class PublicMerchantListResponseDto {
  @ApiProperty({ type: [PublicMerchantListItemDto] })
  items!: PublicMerchantListItemDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;
}

export class PublicBusinessHourDto {
  @ApiProperty()
  dayOfWeek!: number;

  @ApiProperty()
  opensAtMinutes!: number;

  @ApiProperty()
  closesAtMinutes!: number;

  @ApiProperty()
  isClosed!: boolean;
}

export class PublicBranchDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  addressLine!: string;

  @ApiPropertyOptional({ nullable: true })
  city!: string | null;

  @ApiPropertyOptional({ nullable: true })
  province!: string | null;

  @ApiPropertyOptional({ nullable: true })
  phone!: string | null;

  @ApiProperty()
  isPrimary!: boolean;

  @ApiProperty({ type: [PublicBusinessHourDto] })
  businessHours!: PublicBusinessHourDto[];
}

export class PublicPromotionDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tenantId!: string;

  @ApiProperty()
  tenantName!: string;

  @ApiProperty()
  tenantSlug!: string;

  @ApiPropertyOptional({ type: PublicCategoryRefDto, nullable: true })
  category!: PublicCategoryRefDto | null;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  description!: string | null;

  @ApiProperty()
  type!: string;

  @ApiPropertyOptional({ nullable: true })
  code!: string | null;

  @ApiPropertyOptional({ nullable: true })
  value!: number | null;

  @ApiPropertyOptional({ nullable: true })
  startsAt!: string | null;

  @ApiPropertyOptional({ nullable: true })
  endsAt!: string | null;

  @ApiPropertyOptional({ nullable: true })
  minPurchaseAmount!: number | null;

  @ApiPropertyOptional({ nullable: true })
  conditions!: string | null;

  @ApiProperty()
  sponsored!: boolean;

  @ApiPropertyOptional({ nullable: true })
  sponsoredCampaignId!: string | null;
}

export class PublicMerchantDetailDto extends PublicMerchantListItemDto {
  @ApiPropertyOptional({ nullable: true })
  whatsapp!: string | null;

  @ApiPropertyOptional({ nullable: true })
  website!: string | null;

  @ApiPropertyOptional({ nullable: true })
  province!: string | null;

  @ApiProperty({ type: [PublicBranchDto] })
  branches!: PublicBranchDto[];

  @ApiProperty({ type: [PublicPromotionDto] })
  promotions!: PublicPromotionDto[];
}

export class PublicPromotionListResponseDto {
  @ApiProperty({ type: [PublicPromotionDto] })
  items!: PublicPromotionDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;
}

export class AdTrackResponseDto {
  @ApiProperty()
  tracked!: boolean;
}
