import { SetMetadata } from '@nestjs/common';
import type { TenantRole } from '@loyalty/shared-types';

export const REQUIRE_TENANT_ROLES_KEY = 'require_tenant_roles';

export const RequireTenantRoles = (...roles: TenantRole[]) =>
  SetMetadata(REQUIRE_TENANT_ROLES_KEY, roles);
