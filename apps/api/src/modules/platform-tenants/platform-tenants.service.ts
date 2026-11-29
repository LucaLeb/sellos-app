import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  TenantMemberStatus,
  TenantRole,
  TenantStatus,
  UserStatus,
} from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../../core/prisma/prisma.service';
import { buildTenantSlugCandidates, isUniqueConstraintError } from '../../core/shared/slug';
import { AuditService } from '../auth/audit.service';
import type {
  CreatePlatformTenantDto,
  ListPlatformTenantsQueryDto,
  PlatformTenantListItemDto,
  PlatformTenantListResponseDto,
  UpdatePlatformTenantStatusDto,
} from './dto/platform-tenant.dto';

@Injectable()
export class PlatformTenantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list(
    query: ListPlatformTenantsQueryDto,
  ): Promise<PlatformTenantListResponseDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const search = query.search?.trim();

    const where: Prisma.TenantWhereInput = {};
    if (query.status) {
      where.status = query.status;
    }
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { slug: { contains: search } },
      ];
    }

    const [total, tenants] = await this.prisma.$transaction([
      this.prisma.tenant.count({ where }),
      this.prisma.tenant.findMany({
        where,
        include: {
          profile: { include: { category: true } },
          _count: {
            select: {
              members: true,
              branches: true,
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: tenants.map((tenant) => this.mapTenant(tenant)),
      total,
      page,
      pageSize,
    };
  }

  async create(
    actorUserId: string,
    dto: CreatePlatformTenantDto,
  ): Promise<PlatformTenantListItemDto> {
    if (dto.categoryId) {
      const category = await this.prisma.tenantCategory.findUnique({
        where: { id: dto.categoryId },
        select: { id: true },
      });
      if (!category) {
        throw new BadRequestException('La categoría seleccionada no existe');
      }
    }

    const ownerEmail = dto.ownerEmail?.trim().toLowerCase() ?? null;
    const ownerPasswordHash = dto.ownerPassword
      ? await argon2.hash(dto.ownerPassword, { type: argon2.argon2id })
      : null;
    const status = dto.status ?? TenantStatus.ACTIVE;
    const baseSlug = dto.slug?.trim() || dto.name;
    const candidates = buildTenantSlugCandidates(baseSlug);
    let lastError: unknown;

    for (const slug of candidates) {
      try {
        const tenantId = await this.prisma.$transaction(async (tx) => {
          const tenant = await tx.tenant.create({
            data: {
              name: dto.name.trim(),
              slug,
              status,
              ...(dto.categoryId
                ? { profile: { create: { categoryId: dto.categoryId } } }
                : {}),
            },
            select: { id: true },
          });

          let ownerUserId: string | null = null;
          if (ownerEmail) {
            const existingUser = await tx.user.findUnique({
              where: { email: ownerEmail },
              select: { id: true, status: true },
            });

            if (existingUser) {
              if (existingUser.status !== UserStatus.ACTIVE) {
                throw new BadRequestException(
                  'La cuenta del propietario está suspendida',
                );
              }
              ownerUserId = existingUser.id;
            } else {
              if (!ownerPasswordHash) {
                throw new BadRequestException(
                  'Debés definir una contraseña inicial para el propietario nuevo',
                );
              }
              const createdUser = await tx.user.create({
                data: {
                  email: ownerEmail,
                  fullName: dto.ownerFullName?.trim() || null,
                  passwordHash: ownerPasswordHash,
                  status: UserStatus.ACTIVE,
                },
                select: { id: true },
              });
              ownerUserId = createdUser.id;
            }

            await tx.tenantMember.create({
              data: {
                tenantId: tenant.id,
                userId: ownerUserId,
                role: TenantRole.OWNER,
                status: TenantMemberStatus.ACTIVE,
              },
            });
          }

          await this.auditService.record(
            {
              actorUserId,
              tenantId: tenant.id,
              action: 'TENANT_CREATED',
              targetType: 'tenant',
              targetId: tenant.id,
              outcome: 'SUCCESS',
              metadata: {
                status,
                hasOwner: ownerUserId !== null,
              },
            },
            tx,
          );

          return tenant.id;
        });

        const item = await this.findItem(tenantId);
        return item;
      } catch (error: unknown) {
        if (isUniqueConstraintError(error)) {
          lastError = error;
          continue;
        }
        throw error;
      }
    }

    throw new ConflictException(
      'No se pudo generar un identificador único para el comercio',
      { cause: lastError },
    );
  }

  async updateStatus(
    actorUserId: string,
    tenantId: string,
    dto: UpdatePlatformTenantStatusDto,
  ): Promise<PlatformTenantListItemDto> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, status: true },
    });
    if (!tenant) {
      throw new NotFoundException('Comercio no encontrado');
    }

    if (tenant.status === dto.status) {
      return this.findItem(tenantId);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.tenant.update({
        where: { id: tenantId },
        data: { status: dto.status },
      });

      await this.auditService.record(
        {
          actorUserId,
          tenantId,
          action: 'TENANT_STATUS_CHANGED',
          targetType: 'tenant',
          targetId: tenantId,
          outcome: 'SUCCESS',
          metadata: {
            from: tenant.status,
            to: dto.status,
            reason: dto.reason ?? null,
          },
        },
        tx,
      );
    });

    return this.findItem(tenantId);
  }

  private async findItem(tenantId: string): Promise<PlatformTenantListItemDto> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      include: {
        profile: { include: { category: true } },
        _count: { select: { members: true, branches: true } },
      },
    });
    if (!tenant) {
      throw new NotFoundException('Comercio no encontrado');
    }
    return this.mapTenant(tenant);
  }

  private mapTenant(tenant: {
    id: string;
    name: string;
    slug: string;
    status: TenantStatus;
    createdAt: Date;
    profile: {
      category: { id: string; slug: string; name: string } | null;
    } | null;
    _count: { members: number; branches: number };
  }): PlatformTenantListItemDto {
    return {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      status: tenant.status,
      category: tenant.profile?.category
        ? {
            id: tenant.profile.category.id,
            slug: tenant.profile.category.slug,
            name: tenant.profile.category.name,
          }
        : null,
      counts: {
        members: tenant._count.members,
        branches: tenant._count.branches,
      },
      createdAt: tenant.createdAt.toISOString(),
    };
  }
}
