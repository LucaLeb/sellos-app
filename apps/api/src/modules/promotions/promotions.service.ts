import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  PromotionStatus,
  PromotionType,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { isUniqueConstraintError } from '../../core/shared/slug';
import { AuditService } from '../auth/audit.service';
import { BillingService } from '../billing/billing.service';
import type {
  ConsumerPromotionDto,
  CreatePromotionDto,
  PromotionDto,
  PromotionRedeemResponseDto,
  PromotionRedemptionDto,
  RedeemPromotionDto,
  UpdatePromotionDto,
} from './dto/promotion.dto';

interface PromotionRecord {
  id: string;
  tenantId: string;
  name: string;
  description: string | null;
  type: PromotionType;
  code: string | null;
  value: Prisma.Decimal | null;
  startsAt: Date | null;
  endsAt: Date | null;
  maxTotalRedemptions: number | null;
  maxPerUser: number;
  minPurchaseAmount: Prisma.Decimal | null;
  conditions: string | null;
  status: PromotionStatus;
}

interface RedemptionRecord {
  id: string;
  tenantId: string;
  promotionId: string;
  userId: string;
  branchId: string | null;
  actorUserId: string | null;
  slot: number;
  userSlot: number;
  purchaseAmount: Prisma.Decimal | null;
  valueApplied: Prisma.Decimal | null;
  createdAt: Date;
}

function cleanOptional(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

@Injectable()
export class PromotionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly billingService: BillingService,
  ) {}

  async list(tenantId: string): Promise<PromotionDto[]> {
    const promotions = await this.prisma.promotion.findMany({
      where: { tenantId },
      include: { _count: { select: { redemptions: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return promotions.map((promotion) =>
      this.mapPromotion(promotion, promotion._count.redemptions),
    );
  }

  async create(
    tenantId: string,
    actorUserId: string,
    dto: CreatePromotionDto,
  ): Promise<PromotionDto> {
    if ((dto.status ?? PromotionStatus.ACTIVE) === PromotionStatus.ACTIVE) {
      const activePromotions = await this.prisma.promotion.count({
        where: { tenantId, status: PromotionStatus.ACTIVE },
      });
      await this.billingService.assertWithinLimit(
        tenantId,
        'activePromotions',
        activePromotions,
      );
    }

    const normalized = this.validateAndNormalize(dto);
    try {
      const promotion = await this.prisma.$transaction(async (tx) => {
        const created = await tx.promotion.create({
          data: {
            tenantId,
            name: dto.name.trim(),
            description: cleanOptional(dto.description) ?? null,
            type: dto.type,
            code: normalized.code,
            value: normalized.value,
            startsAt: normalized.startsAt,
            endsAt: normalized.endsAt,
            maxTotalRedemptions: dto.maxTotalRedemptions ?? null,
            maxPerUser: dto.maxPerUser ?? 1,
            minPurchaseAmount: normalized.minPurchaseAmount,
            conditions: cleanOptional(dto.conditions) ?? null,
            status: dto.status ?? PromotionStatus.ACTIVE,
          },
        });
        await this.auditService.record(
          {
            actorUserId,
            tenantId,
            action: 'PROMOTION_CREATED',
            targetType: 'promotion',
            targetId: created.id,
            outcome: 'SUCCESS',
            metadata: { type: created.type },
          },
          tx,
        );
        return created;
      });
      return this.mapPromotion(promotion, 0);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('Ya existe una promoción con ese código');
      }
      throw error;
    }
  }

  async update(
    tenantId: string,
    promotionId: string,
    actorUserId: string,
    dto: UpdatePromotionDto,
  ): Promise<PromotionDto> {
    const current = await this.prisma.promotion.findFirst({
      where: { id: promotionId, tenantId },
    });
    if (!current) throw new NotFoundException('Promoción no encontrada');

    const mergedType = dto.type ?? current.type;
    const normalized = this.validateAndNormalize(
      {
        name: dto.name ?? current.name,
        description: dto.description ?? current.description ?? undefined,
        type: mergedType,
        code: dto.code ?? current.code ?? undefined,
        value:
          dto.value ??
          (current.value !== null ? Number(current.value) : undefined),
        startsAt:
          dto.startsAt ?? current.startsAt?.toISOString() ?? undefined,
        endsAt: dto.endsAt ?? current.endsAt?.toISOString() ?? undefined,
        maxTotalRedemptions:
          dto.maxTotalRedemptions ?? current.maxTotalRedemptions ?? undefined,
        maxPerUser: dto.maxPerUser ?? current.maxPerUser,
        minPurchaseAmount:
          dto.minPurchaseAmount ??
          (current.minPurchaseAmount !== null
            ? Number(current.minPurchaseAmount)
            : undefined),
        conditions: dto.conditions ?? current.conditions ?? undefined,
        status: dto.status ?? current.status,
      },
      false,
    );

    const data: Prisma.PromotionUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.description !== undefined) data.description = cleanOptional(dto.description);
    if (dto.type !== undefined) data.type = dto.type;
    if (dto.code !== undefined) data.code = normalized.code;
    if (dto.value !== undefined || dto.type !== undefined) data.value = normalized.value;
    if (dto.startsAt !== undefined) data.startsAt = normalized.startsAt;
    if (dto.endsAt !== undefined) data.endsAt = normalized.endsAt;
    if (dto.maxTotalRedemptions !== undefined) {
      data.maxTotalRedemptions = dto.maxTotalRedemptions;
    }
    if (dto.maxPerUser !== undefined) data.maxPerUser = dto.maxPerUser;
    if (dto.minPurchaseAmount !== undefined || dto.type !== undefined) {
      data.minPurchaseAmount = normalized.minPurchaseAmount;
    }
    if (dto.conditions !== undefined) data.conditions = cleanOptional(dto.conditions);
    if (dto.status !== undefined) data.status = dto.status;

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const result = await tx.promotion.update({ where: { id: promotionId }, data });
        await this.auditService.record(
          {
            actorUserId,
            tenantId,
            action: 'PROMOTION_UPDATED',
            targetType: 'promotion',
            targetId: promotionId,
            outcome: 'SUCCESS',
            metadata: { fields: Object.keys(data) },
          },
          tx,
        );
        return result;
      });
      return this.mapPromotion(updated);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('Ya existe una promoción con ese código');
      }
      throw error;
    }
  }

  async redeem(
    tenantId: string,
    actorUserId: string,
    dto: RedeemPromotionDto,
  ): Promise<PromotionRedeemResponseDto> {
    const promotion = await this.findPromotion(tenantId, dto.promotionId, dto.code);
    const now = new Date();

    if (promotion.status !== PromotionStatus.ACTIVE) {
      throw new BadRequestException('La promoción no está activa');
    }
    if (promotion.startsAt && promotion.startsAt > now) {
      throw new BadRequestException('La promoción todavía no comenzó');
    }
    if (promotion.endsAt && promotion.endsAt < now) {
      throw new BadRequestException('La promoción está vencida');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: { status: true },
    });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new NotFoundException('Consumidor no encontrado');
    }
    const branch = await this.prisma.branch.findFirst({
      where: { id: dto.branchId, tenantId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!branch) {
      throw new BadRequestException('Sucursal inválida o inactiva');
    }

    const requiresAmount =
      promotion.type === PromotionType.PERCENTAGE ||
      promotion.type === PromotionType.FIXED_AMOUNT;
    if (requiresAmount && dto.purchaseAmount === undefined) {
      throw new BadRequestException(
        'Este tipo de promoción requiere purchaseAmount',
      );
    }
    const purchaseAmount =
      dto.purchaseAmount !== undefined
        ? new Prisma.Decimal(dto.purchaseAmount.toFixed(2))
        : null;
    if (
      promotion.minPurchaseAmount &&
      purchaseAmount &&
      purchaseAmount.lt(promotion.minPurchaseAmount)
    ) {
      throw new BadRequestException('La compra no alcanza el mínimo de la promoción');
    }

    const existing = await this.prisma.promotionRedemption.findUnique({
      where: {
        tenantId_idempotencyKey: { tenantId, idempotencyKey: dto.idempotencyKey },
      },
    });
    if (existing) {
      return this.buildRedeemResponse(existing, promotion);
    }

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const result = await this.prisma.$transaction(async (tx) => {
          const totalCount = await tx.promotionRedemption.count({
            where: { promotionId: promotion.id },
          });
          const userCount = await tx.promotionRedemption.count({
            where: { promotionId: promotion.id, userId: dto.userId },
          });
          if (
            promotion.maxTotalRedemptions !== null &&
            totalCount >= promotion.maxTotalRedemptions
          ) {
            throw new ConflictException('La promoción alcanzó su límite total');
          }
          if (userCount >= promotion.maxPerUser) {
            throw new ConflictException(
              'El consumidor alcanzó el límite de canjes de la promoción',
            );
          }

          const valueApplied = this.computeValueApplied(
            promotion,
            purchaseAmount,
          );
          const redemption = await tx.promotionRedemption.create({
            data: {
              tenantId,
              promotionId: promotion.id,
              userId: dto.userId,
              branchId: dto.branchId,
              actorUserId,
              slot: totalCount + 1,
              userSlot: userCount + 1,
              purchaseAmount,
              valueApplied,
              idempotencyKey: dto.idempotencyKey,
              note: dto.note?.trim() || null,
            },
          });

          await this.auditService.record(
            {
              actorUserId,
              tenantId,
              action: 'PROMOTION_REDEEMED',
              targetType: 'promotion_redemption',
              targetId: redemption.id,
              outcome: 'SUCCESS',
              metadata: {
                promotionId: promotion.id,
                userId: dto.userId,
                branchId: dto.branchId,
              },
            },
            tx,
          );

          return redemption;
        });

        return this.buildRedeemResponse(result, promotion, {
          totalCount: result.slot,
          userCount: result.userSlot,
        });
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          const replay = await this.prisma.promotionRedemption.findUnique({
            where: {
              tenantId_idempotencyKey: {
                tenantId,
                idempotencyKey: dto.idempotencyKey,
              },
            },
          });
          if (replay) return this.buildRedeemResponse(replay, promotion);
          continue;
        }
        throw error;
      }
    }

    throw new ConflictException(
      'No se pudo registrar el canje por concurrencia; reintentá la operación',
    );
  }

  async listRedemptions(
    tenantId: string,
    promotionId?: string,
  ): Promise<PromotionRedemptionDto[]> {
    const redemptions = await this.prisma.promotionRedemption.findMany({
      where: { tenantId, ...(promotionId ? { promotionId } : {}) },
      include: {
        promotion: { select: { name: true } },
        user: { select: { fullName: true, email: true, phone: true } },
        branch: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return redemptions.map((redemption) =>
      this.mapRedemption(
        redemption,
        redemption.promotion.name,
        redemption.user.fullName ??
          redemption.user.email ??
          redemption.user.phone ??
          null,
        redemption.branch?.name ?? null,
      ),
    );
  }

  async listConsumerPromotions(): Promise<ConsumerPromotionDto[]> {
    const now = new Date();
    const promotions = await this.prisma.promotion.findMany({
      where: {
        status: PromotionStatus.ACTIVE,
        tenant: { status: 'ACTIVE' },
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
        ],
      },
      include: {
        tenant: { select: { name: true, slug: true } },
        _count: { select: { redemptions: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return promotions.map((promotion) => ({
      ...this.mapPromotion(promotion, promotion._count.redemptions),
      tenantName: promotion.tenant.name,
      tenantSlug: promotion.tenant.slug,
    }));
  }

  private async findPromotion(
    tenantId: string,
    promotionId?: string,
    code?: string,
  ): Promise<PromotionRecord> {
    const promotion = promotionId
      ? await this.prisma.promotion.findFirst({
          where: { id: promotionId, tenantId },
        })
      : code
        ? await this.prisma.promotion.findFirst({
            where: { tenantId, code: code.trim().toUpperCase() },
          })
        : null;
    if (!promotion) {
      throw new NotFoundException('Promoción no encontrada');
    }
    return promotion;
  }

  private validateAndNormalize(
    dto: CreatePromotionDto,
    requireName = true,
  ): {
    code: string | null;
    value: Prisma.Decimal | null;
    startsAt: Date | null;
    endsAt: Date | null;
    minPurchaseAmount: Prisma.Decimal | null;
  } {
    if (requireName && (!dto.name || dto.name.trim().length < 2)) {
      throw new BadRequestException('El nombre de la promoción es obligatorio');
    }
    const type = dto.type;
    let value: Prisma.Decimal | null = null;
    if (type === PromotionType.PERCENTAGE) {
      if (dto.value === undefined || dto.value <= 0 || dto.value > 100) {
        throw new BadRequestException('El porcentaje debe estar entre 0 y 100');
      }
      value = new Prisma.Decimal(dto.value.toFixed(2));
    } else if (type === PromotionType.FIXED_AMOUNT) {
      if (dto.value === undefined || dto.value <= 0) {
        throw new BadRequestException('El importe fijo debe ser mayor a cero');
      }
      value = new Prisma.Decimal(dto.value.toFixed(2));
    }

    const startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
    if (startsAt && Number.isNaN(startsAt.getTime())) {
      throw new BadRequestException('startsAt inválido');
    }
    if (endsAt && Number.isNaN(endsAt.getTime())) {
      throw new BadRequestException('endsAt inválido');
    }
    if (startsAt && endsAt && endsAt <= startsAt) {
      throw new BadRequestException('endsAt debe ser posterior a startsAt');
    }

    return {
      code: dto.code ? dto.code.trim().toUpperCase() : null,
      value,
      startsAt,
      endsAt,
      minPurchaseAmount:
        dto.minPurchaseAmount !== undefined
          ? new Prisma.Decimal(dto.minPurchaseAmount.toFixed(2))
          : null,
    };
  }

  private computeValueApplied(
    promotion: PromotionRecord,
    purchaseAmount: Prisma.Decimal | null,
  ): Prisma.Decimal | null {
    if (promotion.type === PromotionType.PERCENTAGE && purchaseAmount && promotion.value) {
      return purchaseAmount.mul(promotion.value).div(100);
    }
    if (promotion.type === PromotionType.FIXED_AMOUNT) {
      return promotion.value;
    }
    return null;
  }

  private buildRedeemResponse(
    redemption: RedemptionRecord,
    promotion: PromotionRecord,
    counts?: { totalCount: number; userCount: number },
  ): PromotionRedeemResponseDto {
    const total = counts?.totalCount ?? redemption.slot;
    const user = counts?.userCount ?? redemption.userSlot;
    return {
      promotion: this.mapPromotion(promotion),
      redemption: this.mapRedemption(redemption),
      remainingTotal:
        promotion.maxTotalRedemptions !== null
          ? Math.max(0, promotion.maxTotalRedemptions - total)
          : null,
      remainingPerUser: Math.max(0, promotion.maxPerUser - user),
    };
  }

  private mapPromotion(
    promotion: PromotionRecord,
    redemptionCount?: number,
  ): PromotionDto {
    return {
      id: promotion.id,
      tenantId: promotion.tenantId,
      name: promotion.name,
      description: promotion.description,
      type: promotion.type,
      code: promotion.code,
      value: promotion.value !== null ? Number(promotion.value) : null,
      startsAt: promotion.startsAt?.toISOString() ?? null,
      endsAt: promotion.endsAt?.toISOString() ?? null,
      maxTotalRedemptions: promotion.maxTotalRedemptions,
      maxPerUser: promotion.maxPerUser,
      minPurchaseAmount:
        promotion.minPurchaseAmount !== null
          ? Number(promotion.minPurchaseAmount)
          : null,
      conditions: promotion.conditions,
      status: promotion.status,
      ...(redemptionCount !== undefined ? { redemptionCount } : {}),
    };
  }

  private mapRedemption(
    redemption: RedemptionRecord,
    promotionName?: string,
    customerName?: string | null,
    branchName?: string | null,
  ): PromotionRedemptionDto {
    return {
      id: redemption.id,
      tenantId: redemption.tenantId,
      promotionId: redemption.promotionId,
      userId: redemption.userId,
      branchId: redemption.branchId,
      actorUserId: redemption.actorUserId,
      slot: redemption.slot,
      userSlot: redemption.userSlot,
      purchaseAmount:
        redemption.purchaseAmount !== null
          ? Number(redemption.purchaseAmount)
          : null,
      valueApplied:
        redemption.valueApplied !== null ? Number(redemption.valueApplied) : null,
      createdAt: redemption.createdAt.toISOString(),
      ...(promotionName ? { promotionName } : {}),
      ...(customerName ? { customerName } : {}),
      ...(branchName ? { branchName } : {}),
    };
  }
}
