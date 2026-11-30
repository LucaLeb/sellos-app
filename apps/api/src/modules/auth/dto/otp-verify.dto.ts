import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ConsentScope, OtpPurpose } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class ConsentItemDto {
  @ApiProperty({ enum: ConsentScope })
  @IsEnum(ConsentScope)
  scope!: ConsentScope;

  @ApiProperty({ example: '2026-11-01' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  version!: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  granted!: boolean;
}

export class OtpVerifyDto {
  @ApiProperty({ example: '+5491112345678' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  phone!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(16)
  code!: string;

  @ApiPropertyOptional({ enum: OtpPurpose, default: OtpPurpose.AUTH })
  @IsOptional()
  @IsEnum(OtpPurpose)
  purpose?: OtpPurpose;

  @ApiPropertyOptional({ example: 'Juan Pérez' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  fullName?: string;

  @ApiPropertyOptional({ type: [ConsentItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConsentItemDto)
  consents?: ConsentItemDto[];
}

export class AuthMembershipDto {
  @ApiProperty()
  tenantId!: string;

  @ApiProperty()
  tenantSlug!: string;

  @ApiPropertyOptional()
  tenantName?: string;

  @ApiProperty()
  tenantStatus!: string;

  @ApiProperty()
  role!: string;

  @ApiProperty()
  status!: string;
}

export class AuthUserDto {
  @ApiProperty()
  id!: string;

  @ApiPropertyOptional({ nullable: true })
  phone!: string | null;

  @ApiPropertyOptional({ nullable: true })
  email!: string | null;

  @ApiPropertyOptional({ nullable: true })
  fullName!: string | null;

  @ApiProperty()
  isPlatformAdmin!: boolean;

  @ApiProperty({ type: [AuthMembershipDto] })
  memberships!: AuthMembershipDto[];
}

export class AuthTokenResponseDto {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({ example: '15m' })
  expiresIn!: string;

  @ApiProperty({ type: AuthUserDto })
  user!: AuthUserDto;
}
