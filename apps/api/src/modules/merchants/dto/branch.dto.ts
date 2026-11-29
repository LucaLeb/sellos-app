import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { BranchStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class BusinessHourInputDto {
  @ApiProperty({ minimum: 0, maximum: 6, example: 1 })
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @ApiProperty({ minimum: 0, maximum: 1439, example: 540 })
  @IsInt()
  @Min(0)
  @Max(1439)
  opensAtMinutes!: number;

  @ApiProperty({ minimum: 0, maximum: 1439, example: 1080 })
  @IsInt()
  @Min(0)
  @Max(1439)
  closesAtMinutes!: number;

  @ApiProperty({ example: false })
  @IsBoolean()
  isClosed!: boolean;
}

export class CreateBranchDto {
  @ApiProperty({ example: 'Sucursal Centro' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @ApiProperty({ example: 'Av. San Martín 123' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  addressLine!: string;

  @ApiPropertyOptional({ example: 'Caleta Olivia' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;

  @ApiPropertyOptional({ example: 'Santa Cruz' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  province?: string;

  @ApiPropertyOptional({ example: '+5492974000000' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;

  @ApiPropertyOptional({ enum: BranchStatus, default: BranchStatus.ACTIVE })
  @IsOptional()
  @IsEnum(BranchStatus)
  status?: BranchStatus;

  @ApiPropertyOptional({ type: [BusinessHourInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => BusinessHourInputDto)
  businessHours?: BusinessHourInputDto[];
}

export class UpdateBranchDto extends PartialType(CreateBranchDto) {}

export class BusinessHourDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  dayOfWeek!: number;

  @ApiProperty()
  opensAtMinutes!: number;

  @ApiProperty()
  closesAtMinutes!: number;

  @ApiProperty()
  isClosed!: boolean;
}

export class BranchDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tenantId!: string;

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

  @ApiProperty()
  status!: string;

  @ApiProperty({ type: [BusinessHourDto] })
  businessHours!: BusinessHourDto[];

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}
