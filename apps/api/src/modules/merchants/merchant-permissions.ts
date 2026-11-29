import { TenantRole } from '@prisma/client';

export const TENANT_ROLE_RANK: Record<TenantRole, number> = {
  OWNER: 4,
  ADMIN: 3,
  MANAGER: 2,
  EMPLOYEE: 1,
};

export function canActorAssignRole(
  actorRole: TenantRole,
  targetRole: TenantRole,
): boolean {
  if (actorRole === TenantRole.OWNER) {
    return true;
  }
  if (actorRole === TenantRole.ADMIN) {
    return (
      targetRole === TenantRole.MANAGER || targetRole === TenantRole.EMPLOYEE
    );
  }
  return false;
}

export function canActorManageMember(
  actorRole: TenantRole,
  targetRole: TenantRole,
): boolean {
  if (actorRole === TenantRole.OWNER) {
    return true;
  }
  if (actorRole === TenantRole.ADMIN) {
    return (
      targetRole === TenantRole.MANAGER || targetRole === TenantRole.EMPLOYEE
    );
  }
  return false;
}
