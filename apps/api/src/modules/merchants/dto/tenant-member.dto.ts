import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TenantMemberStatus, TenantRole } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateTenantMemberDto {
  @ApiProperty({ example: 'empleado@comercio.com' })
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @ApiPropertyOptional({ example: 'Ana Gómez' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  fullName?: string;

  @ApiProperty({ enum: TenantRole, example: TenantRole.EMPLOYEE })
  @IsEnum(TenantRole)
  role!: TenantRole;

  @ApiPropertyOptional({
    description:
      'Requerida si el email no pertenece a un usuario existente. Nunca se registra en auditoría.',
    minLength: 8,
    maxLength: 128,
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;
}

export class UpdateTenantMemberDto {
  @ApiPropertyOptional({ enum: TenantRole })
  @IsOptional()
  @IsEnum(TenantRole)
  role?: TenantRole;

  @ApiPropertyOptional({ enum: TenantMemberStatus })
  @IsOptional()
  @IsEnum(TenantMemberStatus)
  status?: TenantMemberStatus;
}

export class TenantMemberUserDto {
  @ApiProperty()
  id!: string;

  @ApiPropertyOptional({ nullable: true })
  email!: string | null;

  @ApiPropertyOptional({ nullable: true })
  phone!: string | null;

  @ApiPropertyOptional({ nullable: true })
  fullName!: string | null;

  @ApiProperty()
  status!: string;
}

export class TenantMemberDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tenantId!: string;

  @ApiProperty()
  userId!: string;

  @ApiProperty()
  role!: string;

  @ApiProperty()
  status!: string;

  @ApiProperty({ type: TenantMemberUserDto })
  user!: TenantMemberUserDto;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}
