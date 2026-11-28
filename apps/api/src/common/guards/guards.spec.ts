import {
  type ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { TenantMemberStatus, TenantStatus, UserStatus } from '@prisma/client';
import type { AppConfigService } from '../../core/config/app-config.service';
import type { PrismaService } from '../../core/prisma/prisma.service';
import type { AuthenticatedRequest } from '../types/auth-context.types';
import { JwtAuthGuard } from './jwt-auth.guard';
import { PlatformAdminGuard } from './platform-admin.guard';
import { TenantMemberGuard } from './tenant-member.guard';

function makeHttpContext(req: Partial<AuthenticatedRequest>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
    getHandler: () => (() => undefined) as unknown,
    getClass: () => class DummyController {},
  } as unknown as ExecutionContext;
}

describe('Auth & Multi-Tenant Guards', () => {
  const jwtAccessSecret = 'unit_test_jwt_access_secret_value_at_least_32_chars';
  const jwtService = new JwtService();
  const appConfig = { jwtAccessSecret } as AppConfigService;

  describe('JwtAuthGuard', () => {
    it('rejects missing bearer header with 401', async () => {
      const prisma = { user: { findUnique: jest.fn() } } as unknown as PrismaService;
      const guard = new JwtAuthGuard(jwtService, appConfig, prisma);

      await expect(
        guard.canActivate(makeHttpContext({ headers: {} })),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejects JWT whose lifetime exceeds 3600s', async () => {
      const token = await jwtService.signAsync(
        { sub: 'u1', sid: 's1', jti: 'j1', isPlatformAdmin: false },
        { secret: jwtAccessSecret, expiresIn: 7200 },
      );
      const prisma = { user: { findUnique: jest.fn() } } as unknown as PrismaService;
      const guard = new JwtAuthGuard(jwtService, appConfig, prisma);

      await expect(
        guard.canActivate(
          makeHttpContext({ headers: { authorization: `Bearer ${token}` } }),
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejects valid JWT if DB user is SUSPENDED', async () => {
      const token = await jwtService.signAsync(
        { sub: 'u1', sid: 's1', jti: 'j1', isPlatformAdmin: false },
        { secret: jwtAccessSecret, expiresIn: 900 },
      );
      const prisma = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'u1',
            phone: '+5491112345678',
            email: null,
            fullName: 'Test',
            isPlatformAdmin: false,
            status: UserStatus.SUSPENDED,
          }),
        },
      } as unknown as PrismaService;
      const guard = new JwtAuthGuard(jwtService, appConfig, prisma);

      await expect(
        guard.canActivate(
          makeHttpContext({ headers: { authorization: `Bearer ${token}` } }),
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('attaches AuthenticatedUser for active DB user', async () => {
      const token = await jwtService.signAsync(
        { sub: 'u1', sid: 's1', jti: 'j1', isPlatformAdmin: true },
        { secret: jwtAccessSecret, expiresIn: 900 },
      );
      const prisma = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'u1',
            phone: null,
            email: 'admin@example.com',
            fullName: 'Admin',
            isPlatformAdmin: true,
            status: UserStatus.ACTIVE,
          }),
        },
      } as unknown as PrismaService;
      const guard = new JwtAuthGuard(jwtService, appConfig, prisma);
      const req: Partial<AuthenticatedRequest> = {
        headers: { authorization: `Bearer ${token}` },
      };

      await expect(guard.canActivate(makeHttpContext(req))).resolves.toBe(true);
      expect(req.user?.id).toBe('u1');
      expect(req.user?.sessionId).toBe('s1');
      expect(req.user?.isPlatformAdmin).toBe(true);
    });
  });

  describe('TenantMemberGuard', () => {
    it('ignores x-tenant-id header and queries route param tenantId in DB', async () => {
      const findUnique = jest.fn().mockResolvedValue(null);
      const prisma = {
        tenantMember: { findUnique },
      } as unknown as PrismaService;
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue(['OWNER', 'ADMIN']),
      } as unknown as Reflector;
      const guard = new TenantMemberGuard(reflector, prisma);

      const req: Partial<AuthenticatedRequest> = {
        params: { tenantId: 'tenant-b' },
        headers: { 'x-tenant-id': 'tenant-a' },
        user: {
          id: 'superadmin-1',
          phone: null,
          email: 'super@example.com',
          fullName: 'Super',
          isPlatformAdmin: true,
          status: UserStatus.ACTIVE,
          sessionId: 'sess-1',
        },
      };

      await expect(guard.canActivate(makeHttpContext(req))).rejects.toThrow(
        ForbiddenException,
      );
      expect(findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            tenantId_userId: {
              tenantId: 'tenant-b',
              userId: 'superadmin-1',
            },
          },
        }),
      );
    });

    it('rejects suspended tenant or insufficient role with 403 and grants active matching role', async () => {
      const findUnique = jest
        .fn()
        .mockResolvedValueOnce({
          id: 'tm-1',
          tenantId: 'tenant-a',
          userId: 'u1',
          role: 'EMPLOYEE',
          status: TenantMemberStatus.ACTIVE,
          tenant: {
            id: 'tenant-a',
            name: 'Cafe A',
            slug: 'cafe-a',
            status: TenantStatus.ACTIVE,
          },
        })
        .mockResolvedValueOnce({
          id: 'tm-2',
          tenantId: 'tenant-a',
          userId: 'u2',
          role: 'OWNER',
          status: TenantMemberStatus.ACTIVE,
          tenant: {
            id: 'tenant-a',
            name: 'Cafe A',
            slug: 'cafe-a',
            status: TenantStatus.SUSPENDED,
          },
        })
        .mockResolvedValueOnce({
          id: 'tm-3',
          tenantId: 'tenant-a',
          userId: 'u2',
          role: 'OWNER',
          status: TenantMemberStatus.ACTIVE,
          tenant: {
            id: 'tenant-a',
            name: 'Cafe A',
            slug: 'cafe-a',
            status: TenantStatus.ACTIVE,
          },
        });

      const prisma = {
        tenantMember: { findUnique },
      } as unknown as PrismaService;
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue(['OWNER', 'ADMIN']),
      } as unknown as Reflector;
      const guard = new TenantMemberGuard(reflector, prisma);

      await expect(
        guard.canActivate(
          makeHttpContext({
            params: { tenantId: 'tenant-a' },
            user: {
              id: 'u1',
              phone: null,
              email: 'emp@a.com',
              fullName: 'Emp',
              isPlatformAdmin: false,
              status: UserStatus.ACTIVE,
              sessionId: 's1',
            },
          }),
        ),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        guard.canActivate(
          makeHttpContext({
            params: { tenantId: 'tenant-a' },
            user: {
              id: 'u2',
              phone: null,
              email: 'owner@a.com',
              fullName: 'Owner',
              isPlatformAdmin: false,
              status: UserStatus.ACTIVE,
              sessionId: 's2',
            },
          }),
        ),
      ).rejects.toThrow(ForbiddenException);

      const okReq: Partial<AuthenticatedRequest> = {
        params: { tenantId: 'tenant-a' },
        user: {
          id: 'u2',
          phone: null,
          email: 'owner@a.com',
          fullName: 'Owner',
          isPlatformAdmin: false,
          status: UserStatus.ACTIVE,
          sessionId: 's2',
        },
      };
      await expect(guard.canActivate(makeHttpContext(okReq))).resolves.toBe(
        true,
      );
      expect(okReq.tenantContext?.membership.role).toBe('OWNER');
      expect(okReq.tenantContext?.tenant.slug).toBe('cafe-a');
    });
  });

  describe('PlatformAdminGuard', () => {
    it('allows active DB platform admin and rejects non-admin or suspended admin', async () => {
      const findUnique = jest
        .fn()
        .mockResolvedValueOnce({
          isPlatformAdmin: false,
          status: UserStatus.ACTIVE,
        })
        .mockResolvedValueOnce({
          isPlatformAdmin: true,
          status: UserStatus.SUSPENDED,
        })
        .mockResolvedValueOnce({
          isPlatformAdmin: true,
          status: UserStatus.ACTIVE,
        });

      const prisma = { user: { findUnique } } as unknown as PrismaService;
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue(true),
      } as unknown as Reflector;
      const guard = new PlatformAdminGuard(reflector, prisma);

      const req = {
        user: {
          id: 'u1',
          phone: null,
          email: 'u@example.com',
          fullName: 'User',
          isPlatformAdmin: true,
          status: UserStatus.ACTIVE,
          sessionId: 's1',
        },
      };

      await expect(guard.canActivate(makeHttpContext(req))).rejects.toThrow(
        ForbiddenException,
      );
      await expect(guard.canActivate(makeHttpContext(req))).rejects.toThrow(
        ForbiddenException,
      );
      await expect(guard.canActivate(makeHttpContext(req))).resolves.toBe(true);
    });
  });
});
