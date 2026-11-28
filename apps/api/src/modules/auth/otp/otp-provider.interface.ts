import type { OtpPurpose } from '@prisma/client';

export const OTP_PROVIDER = Symbol('OTP_PROVIDER');

export interface OtpDispatchPayload {
  phone: string;
  code: string;
  purpose: OtpPurpose;
  expiresInSeconds: number;
}

export interface OtpProvider {
  readonly name: string;
  sendOtp(payload: OtpDispatchPayload): Promise<void>;
}
