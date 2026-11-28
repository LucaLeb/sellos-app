import type { TenantRole } from '@loyalty/shared-types';
import type {
  TenantMemberStatus,
  TenantStatus,
  UserStatus,
} from '@prisma/client';
import type { Request } from 'express';

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  jti: string;
  isPlatformAdmin: boolean;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedUser {
  id: string;
  phone: string | null;
  email: string | null;
  fullName: string | null;
  isPlatformAdmin: boolean;
  status: UserStatus;
  sessionId: string;
}

export interface AuthenticatedTenantContext {
  tenant: {
    id: string;
    name: string;
    slug: string;
    status: TenantStatus;
  };
  membership: {
    id: string;
    tenantId: string;
    userId: string;
    role: TenantRole;
    status: TenantMemberStatus;
  };
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  tenantContext?: AuthenticatedTenantContext;
}
