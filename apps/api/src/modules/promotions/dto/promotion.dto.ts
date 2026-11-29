import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { PromotionStatus, PromotionType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class CreatePromotionDto {
  @ApiProperty({ example: '2x1 en cafés' })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({ enum: PromotionType })
  @IsEnum(PromotionType)
  type!: PromotionType;

  @ApiPropertyOptional({ example: 'CAFE2X1' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'code must contain only letters, numbers, _ or -',
  })
  code?: string;

  @ApiPropertyOptional({ example: 15 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  value?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxTotalRedemptions?: number;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxPerUser?: number;

  @ApiPropertyOptional({ example: 1000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  minPurchaseAmount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  conditions?: string;

  @ApiPropertyOptional({ enum: PromotionStatus, default: PromotionStatus.ACTIVE })
  @IsOptional()
  @IsEnum(PromotionStatus)
  status?: PromotionStatus;
}

export class UpdatePromotionDto extends PartialType(CreatePromotionDto) {}

export class RedeemPromotionDto {
  @ApiPropertyOptional()
  @ValidateIf((value: RedeemPromotionDto) => !value.code)
  @IsUUID()
  promotionId?: string;

  @ApiPropertyOptional()
  @ValidateIf((value: RedeemPromotionDto) => !value.promotionId)
  @IsString()
  @MaxLength(40)
  code?: string;

  @ApiProperty()
  @IsUUID()
  userId!: string;

  @ApiProperty()
  @IsUUID()
  branchId!: string;

  @ApiPropertyOptional({ example: 2500 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  purchaseAmount?: number;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  idempotencyKey!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}

export class PromotionDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tenantId!: string;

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
  maxTotalRedemptions!: number | null;

  @ApiProperty()
  maxPerUser!: number;

  @ApiPropertyOptional({ nullable: true })
  minPurchaseAmount!: number | null;

  @ApiPropertyOptional({ nullable: true })
  conditions!: string | null;

  @ApiProperty()
  status!: string;

  @ApiPropertyOptional()
  redemptionCount?: number;
}

export class PromotionRedemptionDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tenantId!: string;

  @ApiProperty()
  promotionId!: string;

  @ApiProperty()
  userId!: string;

  @ApiPropertyOptional({ nullable: true })
  branchId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  actorUserId!: string | null;

  @ApiProperty()
  slot!: number;

  @ApiProperty()
  userSlot!: number;

  @ApiPropertyOptional({ nullable: true })
  purchaseAmount!: number | null;

  @ApiPropertyOptional({ nullable: true })
  valueApplied!: number | null;

  @ApiProperty()
  createdAt!: string;

  @ApiPropertyOptional()
  promotionName?: string;

  @ApiPropertyOptional()
  customerName?: string;

  @ApiPropertyOptional({ nullable: true })
  branchName?: string | null;
}

export class PromotionRedeemResponseDto {
  @ApiProperty({ type: PromotionDto })
  promotion!: PromotionDto;

  @ApiProperty({ type: PromotionRedemptionDto })
  redemption!: PromotionRedemptionDto;

  @ApiPropertyOptional({ nullable: true })
  remainingTotal!: number | null;

  @ApiPropertyOptional({ nullable: true })
  remainingPerUser!: number | null;
}

export class ConsumerPromotionDto extends PromotionDto {
  @ApiProperty()
  tenantName!: string;

  @ApiProperty()
  tenantSlug!: string;
}
