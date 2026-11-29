import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { QrService } from './qr.service';

@Module({
  imports: [AuthModule],
  providers: [QrService],
  exports: [QrService],
})
export class QrModule {}
