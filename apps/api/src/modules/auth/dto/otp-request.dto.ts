import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OtpPurpose } from '@prisma/client';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class OtpRequestDto {
  @ApiProperty({ example: '+5491112345678' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  phone!: string;

  @ApiPropertyOptional({ enum: OtpPurpose, default: OtpPurpose.AUTH })
  @IsOptional()
  @IsEnum(OtpPurpose)
  purpose?: OtpPurpose;
}

export class OtpRequestResponseDto {
  @ApiProperty()
  challengeId!: string;

  @ApiProperty()
  expiresAt!: string;

  @ApiProperty({ example: 300 })
  expiresInSeconds!: number;
}
