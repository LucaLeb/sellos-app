import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { TenantRole } from '@loyalty/shared-types';
import { TenantMemberStatus, TenantStatus } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { REQUIRE_TENANT_ROLES_KEY } from '../decorators/require-tenant-roles.decorator';
import type { AuthenticatedRequest } from '../types/auth-context.types';

@Injectable()
export class TenantMemberGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    const rawTenantId = request.params?.tenantId;
    const tenantId =
      typeof rawTenantId === 'string' ? rawTenantId.trim() : '';

    if (tenantId.length === 0) {
      throw new ForbiddenException('Tenant route parameter is required');
    }

    const membership = await this.prisma.tenantMember.findUnique({
      where: {
        tenantId_userId: {
          tenantId,
          userId: user.id,
        },
      },
      include: {
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
            status: true,
          },
        },
      },
    });

    if (
      !membership ||
      membership.status !== TenantMemberStatus.ACTIVE ||
      membership.tenant.status !== TenantStatus.ACTIVE
    ) {
      throw new ForbiddenException('Active membership in target tenant required');
    }

    const requiredRoles = this.reflector.getAllAndOverride<TenantRole[]>(
      REQUIRE_TENANT_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (
      requiredRoles &&
      requiredRoles.length > 0 &&
      !requiredRoles.includes(membership.role as TenantRole)
    ) {
      throw new ForbiddenException('Insufficient tenant role privileges');
    }

    request.tenantContext = {
      tenant: {
        id: membership.tenant.id,
        name: membership.tenant.name,
        slug: membership.tenant.slug,
        status: membership.tenant.status,
      },
      membership: {
        id: membership.id,
        tenantId: membership.tenantId,
        userId: membership.userId,
        role: membership.role as TenantRole,
        status: membership.status,
      },
    };

    return true;
  }
}
