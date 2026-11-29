import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  LoyaltyProgramStatus,
  LoyaltyProgramType,
  RewardStatus,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateLoyaltyProgramDto {
  @ApiProperty({ example: 'Tarjeta de 5 sellos' })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({ enum: LoyaltyProgramType })
  @IsEnum(LoyaltyProgramType)
  type!: LoyaltyProgramType;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  stampsRequired?: number;

  @ApiPropertyOptional({ example: 0.1, description: 'Puntos por unidad de moneda' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  pointsPerUnit?: number;

  @ApiPropertyOptional({ example: 0, description: 'Compra mínima opcional' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  minPurchaseAmount?: number;
}

export class UpdateLoyaltyProgramDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @ApiPropertyOptional({ enum: LoyaltyProgramStatus })
  @IsOptional()
  @IsEnum(LoyaltyProgramStatus)
  status?: LoyaltyProgramStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  stampsRequired?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  pointsPerUnit?: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  minPurchaseAmount?: number | null;
}

export class CreateRewardDto {
  @ApiProperty({ example: 'Café gratis' })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  costStamps?: number;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  costPoints?: number;

  @ApiPropertyOptional({ example: 20, description: 'null = stock ilimitado' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000000)
  stock?: number;
}

export class UpdateRewardDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  costStamps?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  costPoints?: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000000)
  stock?: number | null;

  @ApiPropertyOptional({ enum: RewardStatus })
  @IsOptional()
  @IsEnum(RewardStatus)
  status?: RewardStatus;
}

export class EarnLoyaltyDto {
  @ApiProperty()
  @IsUUID()
  programId!: string;

  @ApiProperty()
  @IsUUID()
  userId!: string;

  @ApiProperty()
  @IsUUID()
  branchId!: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  quantity?: number;

  @ApiPropertyOptional({ example: 12500.5 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  purchaseAmount?: number;

  @ApiProperty({ example: 'uuid-de-idempotencia' })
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

export class CreateLoyaltyTierDto {
  @ApiProperty({ example: 'Oro' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ example: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minPoints?: number;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minStamps?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  benefits?: string;

  @ApiPropertyOptional({ example: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateLoyaltyTierDto extends PartialType(CreateLoyaltyTierDto) {}

export class LoyaltyTierDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tenantId!: string;

  @ApiProperty()
  programId!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  minPoints!: number;

  @ApiProperty()
  minStamps!: number;

  @ApiPropertyOptional({ nullable: true })
  benefits!: string | null;

  @ApiProperty()
  sortOrder!: number;
}

export class RedeemLoyaltyDto {
  @ApiProperty()
  @IsUUID()
  programId!: string;

  @ApiProperty()
  @IsUUID()
  userId!: string;

  @ApiProperty()
  @IsUUID()
  rewardId!: string;

  @ApiProperty()
  @IsUUID()
  branchId!: string;

  @ApiProperty({ example: 'uuid-de-idempotencia' })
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

export class LoyaltyProgramDto {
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

  @ApiProperty()
  status!: string;

  @ApiPropertyOptional({ nullable: true })
  stampsRequired!: number | null;

  @ApiPropertyOptional({ nullable: true })
  pointsPerUnit!: number | null;

  @ApiPropertyOptional({ nullable: true })
  minPurchaseAmount!: number | null;

  @ApiProperty()
  createdAt!: string;
}

export class RewardDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tenantId!: string;

  @ApiProperty()
  programId!: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  description!: string | null;

  @ApiPropertyOptional({ nullable: true })
  costStamps!: number | null;

  @ApiPropertyOptional({ nullable: true })
  costPoints!: number | null;

  @ApiPropertyOptional({ nullable: true })
  stock!: number | null;

  @ApiProperty()
  status!: string;
}

export class LoyaltyAccountDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tenantId!: string;

  @ApiProperty()
  programId!: string;

  @ApiProperty()
  userId!: string;

  @ApiProperty()
  stampsBalance!: number;

  @ApiProperty()
  pointsBalance!: number;

  @ApiProperty()
  lifetimeStamps!: number;

  @ApiProperty()
  lifetimePoints!: number;

  @ApiProperty()
  updatedAt!: string;
}

export class LoyaltyTransactionDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tenantId!: string;

  @ApiProperty()
  programId!: string;

  @ApiProperty()
  userId!: string;

  @ApiPropertyOptional({ nullable: true })
  branchId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  actorUserId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  rewardId!: string | null;

  @ApiProperty()
  type!: string;

  @ApiProperty()
  source!: string;

  @ApiProperty()
  stampsDelta!: number;

  @ApiProperty()
  pointsDelta!: number;

  @ApiPropertyOptional({ nullable: true })
  purchaseAmount!: number | null;

  @ApiProperty()
  stampsBalanceAfter!: number;

  @ApiProperty()
  pointsBalanceAfter!: number;

  @ApiPropertyOptional({ nullable: true })
  reason!: string | null;

  @ApiProperty()
  createdAt!: string;

  @ApiPropertyOptional()
  programName?: string;

  @ApiPropertyOptional({ nullable: true })
  rewardName?: string | null;

  @ApiPropertyOptional({ nullable: true })
  branchName?: string | null;

  @ApiPropertyOptional({ nullable: true })
  customerName?: string | null;
}

export class LoyaltyEarnResponseDto {
  @ApiProperty({ type: LoyaltyProgramDto })
  program!: LoyaltyProgramDto;

  @ApiProperty({ type: LoyaltyAccountDto })
  account!: LoyaltyAccountDto;

  @ApiProperty({ type: LoyaltyTransactionDto })
  transaction!: LoyaltyTransactionDto;

  @ApiProperty()
  rewardAvailable!: boolean;
}

export class LoyaltyRedeemResponseDto {
  @ApiProperty({ type: LoyaltyProgramDto })
  program!: LoyaltyProgramDto;

  @ApiProperty({ type: RewardDto })
  reward!: RewardDto;

  @ApiProperty({ type: LoyaltyAccountDto })
  account!: LoyaltyAccountDto;

  @ApiProperty({ type: LoyaltyTransactionDto })
  transaction!: LoyaltyTransactionDto;
}
