import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PaymentProvider,
  Prisma,
  SubscriptionStatus,
} from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { isUniqueConstraintError } from '../../core/shared/slug';
import { AuditService } from '../auth/audit.service';
import type {
  CreatePlanDto,
  ListSubscriptionsQueryDto,
  PlanDto,
  SubscriptionDto,
  TenantSubscriptionListResponseDto,
  UpdatePlanDto,
  UpsertSubscriptionDto,
} from './dto/billing.dto';

export type PlanLimitResource =
  | 'branches'
  | 'employees'
  | 'programs'
  | 'activePromotions';

interface PlanRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price: Prisma.Decimal;
  currency: string;
  billingPeriod: string;
  maxBranches: number | null;
  maxEmployees: number | null;
  maxPrograms: number | null;
  maxActivePromotions: number | null;
  maxCustomers: number | null;
  isActive: boolean;
  sortOrder: number;
}

const LIMIT_STATUSES: SubscriptionStatus[] = [
  SubscriptionStatus.ACTIVE,
  SubscriptionStatus.TRIAL,
];

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listPlans(): Promise<PlanDto[]> {
    const plans = await this.prisma.plan.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return plans.map((plan) => this.mapPlan(plan));
  }

  async createPlan(actorUserId: string, dto: CreatePlanDto): Promise<PlanDto> {
    try {
      const plan = await this.prisma.$transaction(async (tx) => {
        const created = await tx.plan.create({
          data: {
            code: dto.code.trim().toLowerCase(),
            name: dto.name.trim(),
            description: dto.description?.trim() || null,
            price: new Prisma.Decimal((dto.price ?? 0).toFixed(2)),
            currency: (dto.currency ?? 'ARS').toUpperCase(),
            billingPeriod: dto.billingPeriod ?? 'MONTHLY',
            maxBranches: dto.maxBranches ?? null,
            maxEmployees: dto.maxEmployees ?? null,
            maxPrograms: dto.maxPrograms ?? null,
            maxActivePromotions: dto.maxActivePromotions ?? null,
            maxCustomers: dto.maxCustomers ?? null,
            features: dto.features as Prisma.InputJsonValue | undefined,
            isActive: dto.isActive ?? true,
            sortOrder: dto.sortOrder ?? 0,
          },
        });
        await this.auditService.record(
          {
            actorUserId,
            action: 'PLAN_CREATED',
            targetType: 'plan',
            targetId: created.id,
            outcome: 'SUCCESS',
          },
          tx,
        );
        return created;
      });
      return this.mapPlan(plan);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('Ya existe un plan con ese código');
      }
      throw error;
    }
  }

  async updatePlan(
    actorUserId: string,
    planId: string,
    dto: UpdatePlanDto,
  ): Promise<PlanDto> {
    const current = await this.prisma.plan.findUnique({ where: { id: planId } });
    if (!current) throw new NotFoundException('Plan no encontrado');

    const data: Prisma.PlanUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.description !== undefined) data.description = dto.description?.trim() || null;
    if (dto.price !== undefined) data.price = new Prisma.Decimal(dto.price.toFixed(2));
    if (dto.currency !== undefined) data.currency = dto.currency.toUpperCase();
    if (dto.billingPeriod !== undefined) data.billingPeriod = dto.billingPeriod;
    if (dto.maxBranches !== undefined) data.maxBranches = dto.maxBranches;
    if (dto.maxEmployees !== undefined) data.maxEmployees = dto.maxEmployees;
    if (dto.maxPrograms !== undefined) data.maxPrograms = dto.maxPrograms;
    if (dto.maxActivePromotions !== undefined) {
      data.maxActivePromotions = dto.maxActivePromotions;
    }
    if (dto.maxCustomers !== undefined) data.maxCustomers = dto.maxCustomers;
    if (dto.features !== undefined) {
      data.features = dto.features as Prisma.InputJsonValue;
    }
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.plan.update({ where: { id: planId }, data });
      await this.auditService.record(
        {
          actorUserId,
          action: 'PLAN_UPDATED',
          targetType: 'plan',
          targetId: planId,
          outcome: 'SUCCESS',
        },
        tx,
      );
      return result;
    });
    return this.mapPlan(updated);
  }

  async listSubscriptions(
    query: ListSubscriptionsQueryDto,
  ): Promise<TenantSubscriptionListResponseDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const search = query.search?.trim();
    const where: Prisma.TenantWhereInput = search
      ? {
          OR: [
            { name: { contains: search } },
            { slug: { contains: search } },
          ],
        }
      : {};

    const [total, tenants] = await this.prisma.$transaction([
      this.prisma.tenant.count({ where }),
      this.prisma.tenant.findMany({
        where,
        include: { subscription: { include: { plan: true } } },
        orderBy: { name: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: tenants.map((tenant) => ({
        tenantId: tenant.id,
        tenantName: tenant.name,
        tenantSlug: tenant.slug,
        tenantStatus: tenant.status,
        subscription: tenant.subscription
          ? this.mapSubscription(tenant.subscription)
          : null,
      })),
      total,
      page,
      pageSize,
    };
  }

  async getTenantSubscription(tenantId: string): Promise<SubscriptionDto | null> {
    const subscription = await this.prisma.subscription.findUnique({
      where: { tenantId },
      include: { plan: true },
    });
    return subscription ? this.mapSubscription(subscription) : null;
  }

  async upsertSubscription(
    actorUserId: string,
    tenantId: string,
    dto: UpsertSubscriptionDto,
  ): Promise<SubscriptionDto> {
    const [tenant, plan] = await Promise.all([
      this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true } }),
      this.prisma.plan.findUnique({ where: { id: dto.planId } }),
    ]);
    if (!tenant) throw new NotFoundException('Comercio no encontrado');
    if (!plan) throw new BadRequestException('Plan no encontrado o inválido');

    const data = {
      planId: dto.planId,
      status: dto.status ?? SubscriptionStatus.ACTIVE,
      provider: dto.provider ?? PaymentProvider.MANUAL,
      currentPeriodStart: dto.currentPeriodStart
        ? new Date(dto.currentPeriodStart)
        : null,
      currentPeriodEnd: dto.currentPeriodEnd ? new Date(dto.currentPeriodEnd) : null,
      trialEndsAt: dto.trialEndsAt ? new Date(dto.trialEndsAt) : null,
      externalId: dto.externalId?.trim() || null,
      notes: dto.notes?.trim() || null,
    };

    const subscription = await this.prisma.$transaction(async (tx) => {
      const result = await tx.subscription.upsert({
        where: { tenantId },
        create: { tenantId, ...data },
        update: data,
        include: { plan: true },
      });
      await this.auditService.record(
        {
          actorUserId,
          tenantId,
          action: 'SUBSCRIPTION_UPSERTED',
          targetType: 'subscription',
          targetId: result.id,
          outcome: 'SUCCESS',
          metadata: { planCode: result.plan.code, status: result.status },
        },
        tx,
      );
      return result;
    });

    return this.mapSubscription(subscription);
  }

  async getLimits(tenantId: string) {
    const subscription = await this.prisma.subscription.findUnique({
      where: { tenantId },
      include: { plan: true },
    });
    if (!subscription || !LIMIT_STATUSES.includes(subscription.status)) {
      return null;
    }
    return {
      maxBranches: subscription.plan.maxBranches,
      maxEmployees: subscription.plan.maxEmployees,
      maxPrograms: subscription.plan.maxPrograms,
      maxActivePromotions: subscription.plan.maxActivePromotions,
      maxCustomers: subscription.plan.maxCustomers,
      planName: subscription.plan.name,
    };
  }

  async assertWithinLimit(
    tenantId: string,
    resource: PlanLimitResource,
    currentCount: number,
  ): Promise<void> {
    const limits = await this.getLimits(tenantId);
    if (!limits) return;
    const limitValue =
      resource === 'branches'
        ? limits.maxBranches
        : resource === 'employees'
          ? limits.maxEmployees
          : resource === 'programs'
            ? limits.maxPrograms
            : limits.maxActivePromotions;
    if (limitValue !== null && currentCount >= limitValue) {
      throw new ForbiddenException(
        `Límite del plan ${limits.planName} alcanzado para ${resource}`,
      );
    }
  }

  private mapPlan(plan: PlanRecord): PlanDto {
    return {
      id: plan.id,
      code: plan.code,
      name: plan.name,
      description: plan.description,
      price: Number(plan.price),
      currency: plan.currency,
      billingPeriod: plan.billingPeriod,
      maxBranches: plan.maxBranches,
      maxEmployees: plan.maxEmployees,
      maxPrograms: plan.maxPrograms,
      maxActivePromotions: plan.maxActivePromotions,
      maxCustomers: plan.maxCustomers,
      isActive: plan.isActive,
      sortOrder: plan.sortOrder,
    };
  }

  private mapSubscription(subscription: {
    id: string;
    tenantId: string;
    planId: string;
    status: SubscriptionStatus;
    provider: PaymentProvider;
    currentPeriodStart: Date | null;
    currentPeriodEnd: Date | null;
    trialEndsAt: Date | null;
    notes: string | null;
    plan?: PlanRecord | null;
  }): SubscriptionDto {
    return {
      id: subscription.id,
      tenantId: subscription.tenantId,
      planId: subscription.planId,
      status: subscription.status,
      provider: subscription.provider,
      currentPeriodStart:
        subscription.currentPeriodStart?.toISOString() ?? null,
      currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() ?? null,
      trialEndsAt: subscription.trialEndsAt?.toISOString() ?? null,
      notes: subscription.notes,
      plan: subscription.plan ? this.mapPlan(subscription.plan) : null,
    };
  }
}
