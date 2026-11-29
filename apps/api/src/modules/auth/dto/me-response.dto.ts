import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class MeUserDto {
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

  @ApiProperty()
  status!: string;
}

export class MeMembershipDto {
  @ApiProperty()
  tenantId!: string;

  @ApiProperty()
  tenantSlug!: string;

  @ApiProperty()
  tenantName!: string;

  @ApiProperty()
  tenantStatus!: string;

  @ApiProperty()
  role!: string;

  @ApiProperty()
  status!: string;
}

export class MeResponseDto {
  @ApiProperty({ type: MeUserDto })
  user!: MeUserDto;

  @ApiProperty({ type: [MeMembershipDto] })
  memberships!: MeMembershipDto[];
}
