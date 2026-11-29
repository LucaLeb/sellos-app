import { Module } from '@nestjs/common';
import { PlatformAdminGuard } from '../../common/guards/platform-admin.guard';
import { AuthModule } from '../auth/auth.module';
import { PlatformTenantsController } from './platform-tenants.controller';
import { PlatformTenantsService } from './platform-tenants.service';

@Module({
  imports: [AuthModule],
  controllers: [PlatformTenantsController],
  providers: [PlatformTenantsService, PlatformAdminGuard],
})
export class PlatformTenantsModule {}
