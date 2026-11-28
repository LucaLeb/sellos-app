import {
  LOYALTY_PROGRAM_TYPES,
  SUBSCRIPTION_STATUSES,
  TENANT_ROLES,
  type TenantRole,
} from '@loyalty/shared-types';
import { normalizePhoneInput } from '@loyalty/shared-utils';
import { isValidE164Phone } from '@loyalty/validation';

export const SHARED_PLATFORM_CONTRACTS = {
  tenantRoles: TENANT_ROLES,
  subscriptionStatuses: SUBSCRIPTION_STATUSES,
  loyaltyProgramTypes: LOYALTY_PROGRAM_TYPES,
} as const;

export function isSupportedTenantRole(role: string): role is TenantRole {
  return (TENANT_ROLES as readonly string[]).includes(role);
}

export function normalizeAndValidatePhone(rawPhone: string): {
  normalized: string;
  valid: boolean;
} {
  const normalized = normalizePhoneInput(rawPhone);
  return {
    normalized,
    valid: isValidE164Phone(normalized),
  };
}
