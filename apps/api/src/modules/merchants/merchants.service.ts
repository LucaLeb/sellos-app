import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BranchStatus,
  Prisma,
  TenantMemberStatus,
  TenantRole,
  TenantStatus,
  UserStatus,
} from '@prisma/client';
import * as argon2 from 'argon2';
import type { TenantRole as SharedTenantRole } from '@loyalty/shared-types';
import { buildTenantSlugCandidates, isUniqueConstraintError } from '../../core/shared/slug';
import { PrismaService } from '../../core/prisma/prisma.service';
import { AuditService } from '../auth/audit.service';
import { BillingService } from '../billing/billing.service';
import type { CreateBranchDto, BusinessHourInputDto } from './dto/branch.dto';
import type { UpdateBranchDto } from './dto/branch.dto';
import type {
  MerchantProfileDto,
  RegisterTenantDto,
  UpdateMerchantProfileDto,
} from './dto/merchant-profile.dto';
import type { CreateTenantMemberDto, UpdateTenantMemberDto } from './dto/tenant-member.dto';
import { canActorAssignRole, canActorManageMember } from './merchant-permissions';

type ProfileScalarData = {
  categoryId?: string | null;
  description?: string | null;
  publicPhone?: string | null;
  whatsapp?: string | null;
  website?: string | null;
  addressLine?: string | null;
  city?: string | null;
  province?: string | null;
  logoUrl?: string | null;
  coverUrl?: string | null;
};

const USER_PUBLIC_SELECT = {
  id: true,
  email: true,
  phone: true,
  fullName: true,
  status: true,
} satisfies Prisma.UserSelect;

function cleanOptionalString(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function validateBusinessHours(hours: BusinessHourInputDto[]): void {
  const seenDays = new Set<number>();
  for (const hour of hours) {
    if (seenDays.has(hour.dayOfWeek)) {
      throw new BadRequestException(
        'No puede repetir el mismo día en los horarios',
      );
    }
    seenDays.add(hour.dayOfWeek);
    if (!hour.isClosed && hour.opensAtMinutes >= hour.closesAtMinutes) {
      throw new BadRequestException(
        'La hora de apertura debe ser menor que la de cierre',
      );
    }
  }
}

@Injectable()
export class MerchantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly billingService: BillingService,
  ) {}

  async listCategories() {
    return this.prisma.tenantCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { id: true, slug: true, name: true, sortOrder: true },
    });
  }

  async registerTenant(
    userId: string,
    dto: RegisterTenantDto,
  ): Promise<{
    tenant: { id: string; name: string; slug: string; status: string };
    membershipId: string;
    role: string;
  }> {
    if (dto.categoryId) {
      await this.ensureCategoryExists(dto.categoryId);
    }

    const candidates = buildTenantSlugCandidates(dto.name);
    let lastError: unknown;

    for (const slug of candidates) {
      try {
        const result = await this.prisma.$transaction(async (tx) => {
          const tenant = await tx.tenant.create({
            data: {
              name: dto.name.trim(),
              slug,
              status: TenantStatus.PENDING,
              profile: {
                create: {
                  categoryId: dto.categoryId ?? null,
                  description: cleanOptionalString(dto.description) ?? null,
                  publicPhone: cleanOptionalString(dto.publicPhone) ?? null,
                  whatsapp: cleanOptionalString(dto.whatsapp) ?? null,
                  website: cleanOptionalString(dto.website) ?? null,
                  addressLine: cleanOptionalString(dto.addressLine) ?? null,
                  city: cleanOptionalString(dto.city) ?? null,
                  province: cleanOptionalString(dto.province) ?? null,
                  logoUrl: cleanOptionalString(dto.logoUrl) ?? null,
                  coverUrl: cleanOptionalString(dto.coverUrl) ?? null,
                },
              },
            },
          });

          const membership = await tx.tenantMember.create({
            data: {
              tenantId: tenant.id,
              userId,
              role: TenantRole.OWNER,
              status: TenantMemberStatus.ACTIVE,
            },
          });

          await this.auditService.record(
            {
              actorUserId: userId,
              tenantId: tenant.id,
              action: 'MERCHANT_REGISTRATION_REQUESTED',
              targetType: 'tenant',
              targetId: tenant.id,
              outcome: 'SUCCESS',
              metadata: { slug: tenant.slug },
            },
            tx,
          );

          return { tenant, membership };
        });

        return {
          tenant: {
            id: result.tenant.id,
            name: result.tenant.name,
            slug: result.tenant.slug,
            status: result.tenant.status,
          },
          membershipId: result.membership.id,
          role: result.membership.role,
        };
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

  async getProfile(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        profile: { include: { category: true } },
      },
    });

    if (!tenant) {
      throw new NotFoundException('Comercio no encontrado');
    }

    return {
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        status: tenant.status,
      },
      profile: tenant.profile ? this.mapProfile(tenant.profile) : null,
      category: tenant.profile?.category
        ? {
            id: tenant.profile.category.id,
            slug: tenant.profile.category.slug,
            name: tenant.profile.category.name,
            sortOrder: tenant.profile.category.sortOrder,
          }
        : null,
    };
  }

  async updateProfile(
    tenantId: string,
    actorUserId: string,
    dto: UpdateMerchantProfileDto,
  ) {
    if (dto.categoryId) {
      await this.ensureCategoryExists(dto.categoryId);
    }

    const profileData: ProfileScalarData = {};
    if (dto.categoryId !== undefined) profileData.categoryId = dto.categoryId;
    if (dto.description !== undefined) {
      profileData.description = cleanOptionalString(dto.description);
    }
    if (dto.publicPhone !== undefined) {
      profileData.publicPhone = cleanOptionalString(dto.publicPhone);
    }
    if (dto.whatsapp !== undefined) {
      profileData.whatsapp = cleanOptionalString(dto.whatsapp);
    }
    if (dto.website !== undefined) {
      profileData.website = cleanOptionalString(dto.website);
    }
    if (dto.addressLine !== undefined) {
      profileData.addressLine = cleanOptionalString(dto.addressLine);
    }
    if (dto.city !== undefined) {
      profileData.city = cleanOptionalString(dto.city);
    }
    if (dto.province !== undefined) {
      profileData.province = cleanOptionalString(dto.province);
    }
    if (dto.logoUrl !== undefined) {
      profileData.logoUrl = cleanOptionalString(dto.logoUrl);
    }
    if (dto.coverUrl !== undefined) {
      profileData.coverUrl = cleanOptionalString(dto.coverUrl);
    }

    await this.prisma.$transaction(async (tx) => {
      if (dto.name !== undefined) {
        await tx.tenant.update({
          where: { id: tenantId },
          data: { name: dto.name.trim() },
        });
      }

      await tx.merchantProfile.upsert({
        where: { tenantId },
        create: { tenantId, ...profileData },
        update: profileData,
      });

      await this.auditService.record(
        {
          actorUserId,
          tenantId,
          action: 'MERCHANT_PROFILE_UPDATED',
          targetType: 'tenant',
          targetId: tenantId,
          outcome: 'SUCCESS',
          metadata: { fields: Object.keys(profileData) },
        },
        tx,
      );
    });

    return this.getProfile(tenantId);
  }

  async listBranches(tenantId: string) {
    const branches = await this.prisma.branch.findMany({
      where: { tenantId },
      include: { businessHours: { orderBy: { dayOfWeek: 'asc' } } },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
    });
    return branches.map((branch) => this.mapBranch(branch));
  }

  async createBranch(
    tenantId: string,
    actorUserId: string,
    dto: CreateBranchDto,
  ) {
    if (dto.businessHours) {
      validateBusinessHours(dto.businessHours);
    }

    const activeBranchCount = await this.prisma.branch.count({
      where: { tenantId, status: BranchStatus.ACTIVE },
    });
    await this.billingService.assertWithinLimit(
      tenantId,
      'branches',
      activeBranchCount,
    );

    const branch = await this.prisma.$transaction(async (tx) => {
      if (dto.isPrimary) {
        await tx.branch.updateMany({
          where: { tenantId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      const created = await tx.branch.create({
        data: {
          tenantId,
          name: dto.name.trim(),
          addressLine: dto.addressLine.trim(),
          city: cleanOptionalString(dto.city) ?? null,
          province: cleanOptionalString(dto.province) ?? null,
          phone: cleanOptionalString(dto.phone) ?? null,
          isPrimary: dto.isPrimary ?? false,
          status: dto.status ?? BranchStatus.ACTIVE,
          businessHours: {
            create: (dto.businessHours ?? []).map((hour) => ({
              dayOfWeek: hour.dayOfWeek,
              opensAtMinutes: hour.opensAtMinutes,
              closesAtMinutes: hour.closesAtMinutes,
              isClosed: hour.isClosed,
            })),
          },
        },
        include: { businessHours: { orderBy: { dayOfWeek: 'asc' } } },
      });

      await this.auditService.record(
        {
          actorUserId,
          tenantId,
          action: 'MERCHANT_BRANCH_CREATED',
          targetType: 'branch',
          targetId: created.id,
          outcome: 'SUCCESS',
          metadata: { name: created.name },
        },
        tx,
      );

      return created;
    });

    return this.mapBranch(branch);
  }

  async updateBranch(
    tenantId: string,
    branchId: string,
    actorUserId: string,
    dto: UpdateBranchDto,
  ) {
    const existing = await this.prisma.branch.findFirst({
      where: { id: branchId, tenantId },
      select: { id: true, isPrimary: true },
    });
    if (!existing) {
      throw new NotFoundException('Sucursal no encontrada');
    }

    if (dto.businessHours) {
      validateBusinessHours(dto.businessHours);
    }

    const branch = await this.prisma.$transaction(async (tx) => {
      if (dto.isPrimary === true) {
        await tx.branch.updateMany({
          where: { tenantId, isPrimary: true, NOT: { id: branchId } },
          data: { isPrimary: false },
        });
      }

      if (dto.businessHours !== undefined) {
        await tx.businessHour.deleteMany({ where: { branchId } });
        if (dto.businessHours.length > 0) {
          await tx.businessHour.createMany({
            data: dto.businessHours.map((hour) => ({
              branchId,
              dayOfWeek: hour.dayOfWeek,
              opensAtMinutes: hour.opensAtMinutes,
              closesAtMinutes: hour.closesAtMinutes,
              isClosed: hour.isClosed,
            })),
          });
        }
      }

      await tx.branch.update({
        where: { id: branchId },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.addressLine !== undefined
            ? { addressLine: dto.addressLine.trim() }
            : {}),
          ...(dto.city !== undefined
            ? { city: cleanOptionalString(dto.city) }
            : {}),
          ...(dto.province !== undefined
            ? { province: cleanOptionalString(dto.province) }
            : {}),
          ...(dto.phone !== undefined
            ? { phone: cleanOptionalString(dto.phone) }
            : {}),
          ...(dto.isPrimary !== undefined
            ? { isPrimary: dto.isPrimary }
            : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
        },
      });

      await this.auditService.record(
        {
          actorUserId,
          tenantId,
          action: 'MERCHANT_BRANCH_UPDATED',
          targetType: 'branch',
          targetId: branchId,
          outcome: 'SUCCESS',
        },
        tx,
      );

      const updated = await tx.branch.findUniqueOrThrow({
        where: { id: branchId },
        include: { businessHours: { orderBy: { dayOfWeek: 'asc' } } },
      });
      return updated;
    });

    return this.mapBranch(branch);
  }

  async deactivateBranch(
    tenantId: string,
    branchId: string,
    actorUserId: string,
  ) {
    const existing = await this.prisma.branch.findFirst({
      where: { id: branchId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Sucursal no encontrada');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const branch = await tx.branch.update({
        where: { id: branchId },
        data: { status: BranchStatus.INACTIVE, isPrimary: false },
        include: { businessHours: { orderBy: { dayOfWeek: 'asc' } } },
      });

      await this.auditService.record(
        {
          actorUserId,
          tenantId,
          action: 'MERCHANT_BRANCH_DEACTIVATED',
          targetType: 'branch',
          targetId: branchId,
          outcome: 'SUCCESS',
        },
        tx,
      );

      return branch;
    });

    return this.mapBranch(updated);
  }

  async listMembers(tenantId: string) {
    const members = await this.prisma.tenantMember.findMany({
      where: { tenantId },
      include: { user: { select: USER_PUBLIC_SELECT } },
      orderBy: [{ createdAt: 'asc' }],
    });
    return members.map((member) => this.mapMember(member));
  }

  async createMember(
    tenantId: string,
    actorRole: SharedTenantRole,
    actorUserId: string,
    dto: CreateTenantMemberDto,
  ) {
    if (!canActorAssignRole(actorRole as TenantRole, dto.role)) {
      throw new ForbiddenException(
        'No tenés permisos para asignar ese rol en el comercio',
      );
    }

    if (dto.role !== TenantRole.OWNER) {
      const staffCount = await this.prisma.tenantMember.count({
        where: {
          tenantId,
          status: TenantMemberStatus.ACTIVE,
          role: { not: TenantRole.OWNER },
        },
      });
      await this.billingService.assertWithinLimit(
        tenantId,
        'employees',
        staffCount,
      );
    }

    const email = dto.email.trim().toLowerCase();
    const passwordHash = dto.password
      ? await argon2.hash(dto.password, { type: argon2.argon2id })
      : null;

    try {
      const member = await this.prisma.$transaction(async (tx) => {
        let user = await tx.user.findUnique({
          where: { email },
          select: { id: true, status: true, passwordHash: true, fullName: true },
        });

        if (user && user.status !== UserStatus.ACTIVE) {
          throw new BadRequestException('La cuenta del usuario está suspendida');
        }

        if (!user) {
          if (!passwordHash) {
            throw new BadRequestException(
              'Debés definir una contraseña inicial para un usuario nuevo',
            );
          }
          user = await tx.user.create({
            data: {
              email,
              fullName: cleanOptionalString(dto.fullName) ?? null,
              passwordHash,
              status: UserStatus.ACTIVE,
            },
            select: { id: true, status: true, passwordHash: true, fullName: true },
          });
        } else {
          const existingMembership = await tx.tenantMember.findUnique({
            where: {
              tenantId_userId: { tenantId, userId: user.id },
            },
            select: { id: true },
          });
          if (existingMembership) {
            throw new ConflictException('El usuario ya pertenece al comercio');
          }

          const updateData: Prisma.UserUpdateInput = {};
          if (!user.passwordHash && passwordHash) {
            updateData.passwordHash = passwordHash;
          }
          if (!user.fullName && dto.fullName) {
            updateData.fullName = dto.fullName.trim();
          }
          if (Object.keys(updateData).length > 0) {
            await tx.user.update({ where: { id: user.id }, data: updateData });
          }
        }

        const created = await tx.tenantMember.create({
          data: {
            tenantId,
            userId: user.id,
            role: dto.role,
            status: TenantMemberStatus.ACTIVE,
          },
          include: { user: { select: USER_PUBLIC_SELECT } },
        });

        await this.auditService.record(
          {
            actorUserId,
            tenantId,
            action: 'MERCHANT_MEMBER_ADDED',
            targetType: 'tenant_member',
            targetId: created.id,
            outcome: 'SUCCESS',
            metadata: { role: created.role, userId: created.userId },
          },
          tx,
        );

        return created;
      });

      return this.mapMember(member);
    } catch (error: unknown) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('El usuario ya pertenece al comercio');
      }
      throw error;
    }
  }

  async updateMember(
    tenantId: string,
    actorRole: SharedTenantRole,
    actorUserId: string,
    memberId: string,
    dto: UpdateTenantMemberDto,
  ) {
    if (dto.role === undefined && dto.status === undefined) {
      throw new BadRequestException('No se enviaron cambios para el miembro');
    }

    const member = await this.prisma.tenantMember.findFirst({
      where: { id: memberId, tenantId },
      include: { user: { select: USER_PUBLIC_SELECT } },
    });
    if (!member) {
      throw new NotFoundException('Miembro no encontrado');
    }

    if (member.userId === actorUserId) {
      throw new BadRequestException(
        'No podés modificar tu propia membresía desde este panel',
      );
    }

    if (!canActorManageMember(actorRole as TenantRole, member.role)) {
      throw new ForbiddenException(
        'No tenés permisos para administrar ese miembro',
      );
    }

    if (
      dto.role !== undefined &&
      !canActorAssignRole(actorRole as TenantRole, dto.role)
    ) {
      throw new ForbiddenException(
        'No tenés permisos para asignar ese rol en el comercio',
      );
    }

    const losesOwner =
      member.role === TenantRole.OWNER &&
      ((dto.role !== undefined && dto.role !== TenantRole.OWNER) ||
        (dto.status !== undefined && dto.status !== TenantMemberStatus.ACTIVE));

    if (losesOwner) {
      const otherActiveOwners = await this.prisma.tenantMember.count({
        where: {
          tenantId,
          role: TenantRole.OWNER,
          status: TenantMemberStatus.ACTIVE,
          NOT: { id: memberId },
        },
      });
      if (otherActiveOwners === 0) {
        throw new ConflictException(
          'El comercio debe conservar al menos un propietario activo',
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.tenantMember.update({
        where: { id: memberId },
        data: {
          ...(dto.role !== undefined ? { role: dto.role } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
        },
        include: { user: { select: USER_PUBLIC_SELECT } },
      });

      await this.auditService.record(
        {
          actorUserId,
          tenantId,
          action:
            dto.status !== undefined && dto.status !== TenantMemberStatus.ACTIVE
              ? 'MERCHANT_MEMBER_DEACTIVATED'
              : 'MERCHANT_MEMBER_UPDATED',
          targetType: 'tenant_member',
          targetId: memberId,
          outcome: 'SUCCESS',
          metadata: {
            previousRole: member.role,
            previousStatus: member.status,
            role: result.role,
            status: result.status,
          },
        },
        tx,
      );

      return result;
    });

    return this.mapMember(updated);
  }

  async deactivateMember(
    tenantId: string,
    actorRole: SharedTenantRole,
    actorUserId: string,
    memberId: string,
  ) {
    return this.updateMember(tenantId, actorRole, actorUserId, memberId, {
      status: TenantMemberStatus.SUSPENDED,
    });
  }

  private async ensureCategoryExists(categoryId: string): Promise<void> {
    const category = await this.prisma.tenantCategory.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });
    if (!category) {
      throw new BadRequestException('La categoría seleccionada no existe');
    }
  }

  private mapProfile(profile: {
    id: string;
    tenantId: string;
    categoryId: string | null;
    description: string | null;
    publicPhone: string | null;
    whatsapp: string | null;
    website: string | null;
    addressLine: string | null;
    city: string | null;
    province: string | null;
    logoUrl: string | null;
    coverUrl: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): MerchantProfileDto {
    return {
      id: profile.id,
      tenantId: profile.tenantId,
      categoryId: profile.categoryId,
      description: profile.description,
      publicPhone: profile.publicPhone,
      whatsapp: profile.whatsapp,
      website: profile.website,
      addressLine: profile.addressLine,
      city: profile.city,
      province: profile.province,
      logoUrl: profile.logoUrl,
      coverUrl: profile.coverUrl,
      createdAt: profile.createdAt.toISOString(),
      updatedAt: profile.updatedAt.toISOString(),
    };
  }

  private mapBranch(branch: {
    id: string;
    tenantId: string;
    name: string;
    addressLine: string;
    city: string | null;
    province: string | null;
    phone: string | null;
    isPrimary: boolean;
    status: BranchStatus;
    createdAt: Date;
    updatedAt: Date;
    businessHours: Array<{
      id: string;
      dayOfWeek: number;
      opensAtMinutes: number;
      closesAtMinutes: number;
      isClosed: boolean;
    }>;
  }) {
    return {
      id: branch.id,
      tenantId: branch.tenantId,
      name: branch.name,
      addressLine: branch.addressLine,
      city: branch.city,
      province: branch.province,
      phone: branch.phone,
      isPrimary: branch.isPrimary,
      status: branch.status,
      businessHours: branch.businessHours.map((hour) => ({
        id: hour.id,
        dayOfWeek: hour.dayOfWeek,
        opensAtMinutes: hour.opensAtMinutes,
        closesAtMinutes: hour.closesAtMinutes,
        isClosed: hour.isClosed,
      })),
      createdAt: branch.createdAt.toISOString(),
      updatedAt: branch.updatedAt.toISOString(),
    };
  }

  private mapMember(member: {
    id: string;
    tenantId: string;
    userId: string;
    role: TenantRole;
    status: TenantMemberStatus;
    createdAt: Date;
    updatedAt: Date;
    user: {
      id: string;
      email: string | null;
      phone: string | null;
      fullName: string | null;
      status: UserStatus;
    };
  }) {
    return {
      id: member.id,
      tenantId: member.tenantId,
      userId: member.userId,
      role: member.role,
      status: member.status,
      createdAt: member.createdAt.toISOString(),
      updatedAt: member.updatedAt.toISOString(),
      user: {
        id: member.user.id,
        email: member.user.email,
        phone: member.user.phone,
        fullName: member.user.fullName,
        status: member.user.status,
      },
    };
  }
}
