import { ApiProperty } from '@nestjs/swagger';

export class TenantCategoryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  sortOrder!: number;
}
