import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AppConfigService } from '../../core/config/app-config.service';
import { AuditService } from './audit.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { DisabledOtpProvider } from './otp/disabled-otp.provider';
import { MockOtpProvider } from './otp/mock-otp.provider';
import { OTP_PROVIDER, type OtpProvider } from './otp/otp-provider.interface';

export function createOtpProvider(config: AppConfigService): OtpProvider {
  if (config.otpProvider === 'mock') {
    if (config.nodeEnv !== 'development' && config.nodeEnv !== 'test') {
      throw new Error(
        "OTP_PROVIDER 'mock' is forbidden outside 'development' and 'test' environments",
      );
    }
    return new MockOtpProvider(config.nodeEnv);
  }

  return new DisabledOtpProvider(config.otpProvider);
}

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        secret: config.jwtAccessSecret,
        signOptions: {
          expiresIn: config.jwtAccessTtlSeconds,
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuditService,
    AuthService,
    JwtAuthGuard,
    {
      provide: OTP_PROVIDER,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => createOtpProvider(config),
    },
  ],
  exports: [JwtModule, JwtAuthGuard, AuthService, AuditService],
})
export class AuthModule {}
