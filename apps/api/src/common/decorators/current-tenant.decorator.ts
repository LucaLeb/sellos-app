import {
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import type {
  AuthenticatedRequest,
  AuthenticatedTenantContext,
} from '../types/auth-context.types';

export const CurrentTenant = createParamDecorator(
  (
    _data: unknown,
    context: ExecutionContext,
  ): AuthenticatedTenantContext => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.tenantContext) {
      throw new ForbiddenException('Tenant context not resolved on request');
    }
    return request.tenantContext;
  },
);
