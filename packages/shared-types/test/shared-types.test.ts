import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  LOYALTY_PROGRAM_TYPES,
  SUBSCRIPTION_STATUSES,
  TENANT_ROLES,
  type LoyaltyProgramType,
  type SubscriptionStatus,
  type TenantRole,
} from '../src/index.js';

describe('@loyalty/shared-types', () => {
  it('exposes TENANT_ROLES in expected order and matches TenantRole union', () => {
    expect(TENANT_ROLES).toEqual(['OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE']);
    expect(TENANT_ROLES).toHaveLength(4);

    const owner: TenantRole = 'OWNER';
    const employee = 'EMPLOYEE' satisfies TenantRole;
    expect(TENANT_ROLES).toContain(owner);
    expect(TENANT_ROLES).toContain(employee);
    expectTypeOf<TenantRole>().toEqualTypeOf<'OWNER' | 'ADMIN' | 'MANAGER' | 'EMPLOYEE'>();
  });

  it('exposes SUBSCRIPTION_STATUSES and matches SubscriptionStatus union', () => {
    expect(SUBSCRIPTION_STATUSES).toEqual([
      'trial',
      'pending',
      'active',
      'past_due',
      'paused',
      'cancelled',
    ]);
    expect(SUBSCRIPTION_STATUSES).toHaveLength(6);

    const activeStatus = 'active' satisfies SubscriptionStatus;
    expect(SUBSCRIPTION_STATUSES).toContain(activeStatus);
    expectTypeOf<SubscriptionStatus>().toEqualTypeOf<
      'trial' | 'pending' | 'active' | 'past_due' | 'paused' | 'cancelled'
    >();
  });

  it('exposes LOYALTY_PROGRAM_TYPES and matches LoyaltyProgramType union', () => {
    expect(LOYALTY_PROGRAM_TYPES).toEqual(['STAMPS', 'POINTS']);
    expect(LOYALTY_PROGRAM_TYPES).toHaveLength(2);

    const stamps = 'STAMPS' satisfies LoyaltyProgramType;
    expect(LOYALTY_PROGRAM_TYPES).toContain(stamps);
    expectTypeOf<LoyaltyProgramType>().toEqualTypeOf<'STAMPS' | 'POINTS'>();
  });
});
