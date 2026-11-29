import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class UpdateConsumerProfileDto {
  @ApiPropertyOptional({ example: 'Lucía Gómez' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  fullName?: string;

  @ApiPropertyOptional({ example: 'Luli' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  displayName?: string;

  @ApiPropertyOptional({ example: '1996-05-20' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'birthDate must use YYYY-MM-DD format',
  })
  birthDate?: string;

  @ApiPropertyOptional({ example: 'Caleta Olivia' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;
}

export class ConsumerUserDto {
  @ApiProperty()
  id!: string;

  @ApiPropertyOptional({ nullable: true })
  phone!: string | null;

  @ApiPropertyOptional({ nullable: true })
  email!: string | null;

  @ApiPropertyOptional({ nullable: true })
  fullName!: string | null;

  @ApiProperty()
  phoneVerified!: boolean;

  @ApiPropertyOptional({ nullable: true })
  phoneVerifiedAt!: string | null;

  @ApiProperty()
  status!: string;
}

export class CustomerProfileDto {
  @ApiProperty()
  id!: string;

  @ApiPropertyOptional({ nullable: true })
  displayName!: string | null;

  @ApiPropertyOptional({ nullable: true, example: '1996-05-20' })
  birthDate!: string | null;

  @ApiPropertyOptional({ nullable: true })
  city!: string | null;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export class ConsumerProfileResponseDto {
  @ApiProperty({ type: ConsumerUserDto })
  user!: ConsumerUserDto;

  @ApiPropertyOptional({ type: CustomerProfileDto, nullable: true })
  profile!: CustomerProfileDto | null;
}
