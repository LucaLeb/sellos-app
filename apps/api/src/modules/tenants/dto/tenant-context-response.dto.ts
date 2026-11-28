import { ApiProperty } from '@nestjs/swagger';

export class TenantSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty()
  status!: string;
}

export class TenantMembershipSummaryDto {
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
}

export class TenantContextResponseDto {
  @ApiProperty({ type: TenantSummaryDto })
  tenant!: TenantSummaryDto;

  @ApiProperty({ type: TenantMembershipSummaryDto })
  membership!: TenantMembershipSummaryDto;
}

export class TenantAdminCheckResponseDto {
  @ApiProperty({ example: true })
  authorized!: boolean;

  @ApiProperty({ type: TenantSummaryDto })
  tenant!: TenantSummaryDto;

  @ApiProperty({ type: TenantMembershipSummaryDto })
  membership!: TenantMembershipSummaryDto;
}

export class PlatformAdminCheckResponseDto {
  @ApiProperty({ example: true })
  authorized!: boolean;

  @ApiProperty({ example: true })
  isPlatformAdmin!: boolean;

  @ApiProperty()
  userId!: string;
}
