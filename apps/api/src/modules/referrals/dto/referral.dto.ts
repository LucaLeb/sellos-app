import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, Matches, MaxLength } from 'class-validator';

export class ApplyReferralDto {
  @ApiProperty({ example: 'AB12CD34EF' })
  @IsString()
  @MaxLength(16)
  @Matches(/^[A-Za-z0-9]+$/, { message: 'code must be alphanumeric' })
  code!: string;
}

export class ReferralDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  status!: string;

  @ApiPropertyOptional({ nullable: true })
  qualifiedAt!: string | null;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  inviteeName!: string;
}

export class ReferralOverviewDto {
  @ApiProperty()
  code!: string;

  @ApiProperty({ type: [ReferralDto] })
  referrals!: ReferralDto[];
}
