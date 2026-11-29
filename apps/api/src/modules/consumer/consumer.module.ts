import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { QrModule } from '../qr/qr.module';
import { ConsumerController } from './consumer.controller';
import { ConsumerService } from './consumer.service';

@Module({
  imports: [AuthModule, QrModule],
  controllers: [ConsumerController],
  providers: [ConsumerService],
})
export class ConsumerModule {}
