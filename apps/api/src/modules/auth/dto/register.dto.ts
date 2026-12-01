import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ConsentItemDto } from './otp-verify.dto';

export class RegisterDto {
  @ApiProperty({ example: 'sofia@example.com' })
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @ApiProperty({ example: 'KravixDemo2026!' })
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  @Matches(/[A-Za-z]/, {
    message: 'La contraseña debe incluir al menos una letra',
  })
  @Matches(/\d/, {
    message: 'La contraseña debe incluir al menos un número',
  })
  password!: string;

  @ApiPropertyOptional({ example: 'Sofía Martínez' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  fullName?: string;

  @ApiProperty({ type: [ConsentItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConsentItemDto)
  consents!: ConsentItemDto[];
}

export class GoogleLoginDto {
  @ApiProperty({ description: 'ID token emitido por Google Identity Services' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  credential!: string;

  @ApiPropertyOptional({ type: [ConsentItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConsentItemDto)
  consents?: ConsentItemDto[];
}
