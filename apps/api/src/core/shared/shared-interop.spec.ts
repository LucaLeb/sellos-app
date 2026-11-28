import {
  isSupportedTenantRole,
  normalizeAndValidatePhone,
  SHARED_PLATFORM_CONTRACTS,
} from './shared-interop';

describe('shared workspace packages CJS/TS interop', () => {
  it('imports constants and types from @loyalty/shared-types', () => {
    expect(SHARED_PLATFORM_CONTRACTS.tenantRoles).toEqual([
      'OWNER',
      'ADMIN',
      'MANAGER',
      'EMPLOYEE',
    ]);
    expect(SHARED_PLATFORM_CONTRACTS.loyaltyProgramTypes).toEqual([
      'STAMPS',
      'POINTS',
    ]);
    expect(isSupportedTenantRole('OWNER')).toBe(true);
    expect(isSupportedTenantRole('SUPERUSER')).toBe(false);
  });

  it('normalizes and validates E.164 phones using @loyalty/shared-utils and @loyalty/validation', () => {
    expect(normalizeAndValidatePhone(' +54 9 11 5555-1234 ')).toEqual({
      normalized: '+5491155551234',
      valid: true,
    });
    expect(normalizeAndValidatePhone('011-5555-1234')).toEqual({
      normalized: '01155551234',
      valid: false,
    });
  });
});
