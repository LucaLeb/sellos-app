import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import type {
  OtpDispatchPayload,
  OtpProvider,
} from './otp-provider.interface';

function isAllowedMockEnvironment(env: string | undefined): boolean {
  return env === 'development' || env === 'test';
}

@Injectable()
export class MockOtpProvider implements OtpProvider {
  readonly name = 'mock';
  private readonly logger = new Logger(MockOtpProvider.name);

  constructor(private readonly nodeEnv: string) {
    if (!isAllowedMockEnvironment(nodeEnv)) {
      throw new Error(
        "MockOtpProvider is strictly forbidden outside 'development' and 'test' environments",
      );
    }
  }

  async sendOtp(payload: OtpDispatchPayload): Promise<void> {
    this.assertAllowedEnvironment();
    this.logger.log(
      `[MockOtpProvider] OTP dispatched for ${payload.phone} purpose=${payload.purpose} code=${payload.code}`,
    );
  }

  private assertAllowedEnvironment(): void {
    const runtimeNodeEnv = process.env.NODE_ENV;
    if (
      !isAllowedMockEnvironment(this.nodeEnv) ||
      (runtimeNodeEnv !== undefined &&
        runtimeNodeEnv !== '' &&
        !isAllowedMockEnvironment(runtimeNodeEnv))
    ) {
      throw new ForbiddenException(
        "MockOtpProvider cannot execute outside 'development' and 'test' environments",
      );
    }
  }
}
