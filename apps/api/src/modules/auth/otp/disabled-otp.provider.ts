import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type {
  OtpDispatchPayload,
  OtpProvider,
} from './otp-provider.interface';

@Injectable()
export class DisabledOtpProvider implements OtpProvider {
  constructor(readonly name: string) {}

  async sendOtp(_payload: OtpDispatchPayload): Promise<void> {
    throw new ServiceUnavailableException(
      `OTP provider '${this.name}' is not configured to dispatch messages`,
    );
  }
}
