import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  LoyaltyProgramStatus,
  LoyaltyProgramType,
  LoyaltyTransactionSource,
  LoyaltyTransactionType,
  Prisma,
  RewardStatus,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { isUniqueConstraintError } from '../../core/shared/slug';
import { AuditService } from '../auth/audit.service';
import { BillingService } from '../billing/billing.service';
import { ReferralsService } from '../referrals/referrals.service';
import type {
  CreateLoyaltyProgramDto,
  CreateLoyaltyTierDto,
  CreateRewardDto,
  EarnLoyaltyDto,
  LoyaltyAccountDto,
  LoyaltyEarnResponseDto,
  LoyaltyProgramDto,
  LoyaltyRedeemResponseDto,
  LoyaltyTierDto,
  LoyaltyTransactionDto,
  RedeemLoyaltyDto,
  RewardDto,
  UpdateLoyaltyProgramDto,
  UpdateLoyaltyTierDto,
  UpdateRewardDto,
} from './dto/loyalty.dto';

class VersionConflictError extends Error {
  constructor() {
    super('Loyalty account version conflict');
  }
}

interface ProgramRecord {
  id: string;
  tenantId: string;
  name: string;
  description: string | null;
  type: LoyaltyProgramType;
  status: LoyaltyProgramStatus;
  stampsRequired: number | null;
  pointsPerUnit: Prisma.Decimal | null;
  minPurchaseAmount: Prisma.Decimal | null;
  createdAt: Date;
}

interface RewardRecord {
  id: string;
  tenantId: string;
  programId: string;
  name: string;
  description: string | null;
  costStamps: number | null;
  costPoints: number | null;
  stock: number | null;
  status: RewardStatus;
}

interface AccountRecord {
  id: string;
  tenantId: string;
  programId: string;
  userId: string;
  stampsBalance: number;
  pointsBalance: number;
  lifetimeStamps: number;
  lifetimePoints: number;
  updatedAt: Date;
}

interface TransactionRecord {
  id: string;
  tenantId: string;
  programId: string;
  accountId: string;
  userId: string;
  branchId: string | null;
  actorUserId: string | null;
  rewardId: string | null;
  type: LoyaltyTransactionType;
  source: LoyaltyTransactionSource;
  stampsDelta: number;
  pointsDelta: number;
  purchaseAmount: Prisma.Decimal | null;
  stampsBalanceAfter: number;
  pointsBalanceAfter: number;
  reason: string | null;
  createdAt: Date;
}

export interface ConsumerLoyaltyAccount {
  account: LoyaltyAccountDto;
  program: LoyaltyProgramDto;
  tenant: { id: string; name: string; slug: string };
  rewards: RewardDto[];
  tier: LoyaltyTierDto | null;
  nextTier: LoyaltyTierDto | null;
  tierProgress: number | null;
}

export interface MerchantCustomerAccount {
  account: LoyaltyAccountDto;
  program: { id: string; name: string; type: string };
  user: {
    id: string;
    fullName: string | null;
    email: string | null;
    phone: string | null;
    displayName: string | null;
  };
}

export interface MerchantCustomerLoyalty {
  user: {
    id: string;
    fullName: string | null;
    email: string | null;
    phone: string | null;
    displayName: string | null;
  };
  programs: Array<{
    program: LoyaltyProgramDto;
    account: LoyaltyAccountDto | null;
    rewards: RewardDto[];
    tier: LoyaltyTierDto | null;
    nextTier: LoyaltyTierDto | null;
    tierProgress: number | null;
  }>;
}

function cleanOptional(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

@Injectable()
export class LoyaltyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly billingService: BillingService,
    private readonly referralsService: ReferralsService,
  ) {}

  async listPrograms(tenantId: string): Promise<LoyaltyProgramDto[]> {
    const programs = await this.prisma.loyaltyProgram.findMany({
      where: { tenantId },
      orderBy: [{ createdAt: 'asc' }],
    });
    return programs.map((program) => this.mapProgram(program));
  }

  async createProgram(
    tenantId: string,
    actorUserId: string,
    dto: CreateLoyaltyProgramDto,
  ): Promise<LoyaltyProgramDto> {
    const programCount = await this.prisma.loyaltyProgram.count({
      where: { tenantId },
    });
    await this.billingService.assertWithinLimit(
      tenantId,
      'programs',
      programCount,
    );

    const isStamps = dto.type === LoyaltyProgramType.STAMPS;
    if (isStamps && !dto.stampsRequired) {
      throw new BadRequestException(
        'Los programas de sellos requieren stampsRequired',
      );
    }
    if (!isStamps && (!dto.pointsPerUnit || dto.pointsPerUnit <= 0)) {
      throw new BadRequestException(
        'Los programas de puntos requieren pointsPerUnit mayor a cero',
      );
    }

    const program = await this.prisma.$transaction(async (tx) => {
      const created = await tx.loyaltyProgram.create({
        data: {
          tenantId,
          name: dto.name.trim(),
          description: cleanOptional(dto.description) ?? null,
          type: dto.type,
          stampsRequired: isStamps ? dto.stampsRequired ?? null : null,
          pointsPerUnit: isStamps
            ? null
            : new Prisma.Decimal((dto.pointsPerUnit ?? 0).toFixed(4)),
          minPurchaseAmount:
            !isStamps && dto.minPurchaseAmount !== undefined
              ? new Prisma.Decimal(dto.minPurchaseAmount.toFixed(2))
              : null,
        },
      });

      await this.auditService.record(
        {
          actorUserId,
          tenantId,
          action: 'LOYALTY_PROGRAM_CREATED',
          targetType: 'loyalty_program',
          targetId: created.id,
          outcome: 'SUCCESS',
          metadata: { type: created.type },
        },
        tx,
      );

      return created;
    });

    return this.mapProgram(program);
  }

  async updateProgram(
    tenantId: string,
    programId: string,
    actorUserId: string,
    dto: UpdateLoyaltyProgramDto,
  ): Promise<LoyaltyProgramDto> {
    const current = await this.findProgram(tenantId, programId);
    const isStamps = current.type === LoyaltyProgramType.STAMPS;

    if (isStamps && dto.stampsRequired === undefined && current.stampsRequired === null) {
      throw new BadRequestException('El programa de sellos requiere una meta');
    }
    if (!isStamps && dto.pointsPerUnit === undefined && !current.pointsPerUnit) {
      throw new BadRequestException('El programa de puntos requiere una tasa');
    }

    const data: Prisma.LoyaltyProgramUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.description !== undefined) {
      data.description = cleanOptional(dto.description);
    }
    if (dto.status !== undefined) data.status = dto.status;
    if (isStamps && dto.stampsRequired !== undefined) {
      data.stampsRequired = dto.stampsRequired;
    }
    if (!isStamps && dto.pointsPerUnit !== undefined) {
      data.pointsPerUnit = new Prisma.Decimal(dto.pointsPerUnit.toFixed(4));
    }
    if (!isStamps && dto.minPurchaseAmount !== undefined) {
      data.minPurchaseAmount =
        dto.minPurchaseAmount === null
          ? null
          : new Prisma.Decimal(dto.minPurchaseAmount.toFixed(2));
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const program = await tx.loyaltyProgram.update({
        where: { id: programId },
        data,
      });
      await this.auditService.record(
        {
          actorUserId,
          tenantId,
          action: 'LOYALTY_PROGRAM_UPDATED',
          targetType: 'loyalty_program',
          targetId: programId,
          outcome: 'SUCCESS',
          metadata: { fields: Object.keys(data) },
        },
        tx,
      );
      return program;
    });

    return this.mapProgram(updated);
  }

  async listTiers(
    tenantId: string,
    programId: string,
  ): Promise<LoyaltyTierDto[]> {
    await this.findProgram(tenantId, programId);
    const tiers = await this.prisma.loyaltyTier.findMany({
      where: { tenantId, programId },
      orderBy: [{ sortOrder: 'asc' }, { minPoints: 'asc' }],
    });
    return tiers.map((tier) => this.mapTier(tier));
  }

  async createTier(
    tenantId: string,
    programId: string,
    actorUserId: string,
    dto: CreateLoyaltyTierDto,
  ): Promise<LoyaltyTierDto> {
    const program = await this.findProgram(tenantId, programId);
    this.validateTier(program, dto);

    try {
      const tier = await this.prisma.$transaction(async (tx) => {
        const created = await tx.loyaltyTier.create({
          data: {
            tenantId,
            programId,
            name: dto.name.trim(),
            minPoints: dto.minPoints ?? 0,
            minStamps: dto.minStamps ?? 0,
            benefits: cleanOptional(dto.benefits) ?? null,
            sortOrder: dto.sortOrder ?? 0,
          },
        });
        await this.auditService.record(
          {
            actorUserId,
            tenantId,
            action: 'LOYALTY_TIER_CREATED',
            targetType: 'loyalty_tier',
            targetId: created.id,
            outcome: 'SUCCESS',
          },
          tx,
        );
        return created;
      });
      return this.mapTier(tier);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('Ya existe un nivel con ese nombre');
      }
      throw error;
    }
  }

  async updateTier(
    tenantId: string,
    programId: string,
    tierId: string,
    actorUserId: string,
    dto: UpdateLoyaltyTierDto,
  ): Promise<LoyaltyTierDto> {
    const program = await this.findProgram(tenantId, programId);
    const tier = await this.prisma.loyaltyTier.findFirst({
      where: { id: tierId, tenantId, programId },
    });
    if (!tier) throw new NotFoundException('Nivel no encontrado');

    this.validateTier(program, {
      minPoints: dto.minPoints ?? tier.minPoints,
      minStamps: dto.minStamps ?? tier.minStamps,
    });

    const data: Prisma.LoyaltyTierUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.minPoints !== undefined) data.minPoints = dto.minPoints;
    if (dto.minStamps !== undefined) data.minStamps = dto.minStamps;
    if (dto.benefits !== undefined) data.benefits = cleanOptional(dto.benefits);
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const result = await tx.loyaltyTier.update({
          where: { id: tierId },
          data,
        });
        await this.auditService.record(
          {
            actorUserId,
            tenantId,
            action: 'LOYALTY_TIER_UPDATED',
            targetType: 'loyalty_tier',
            targetId: tierId,
            outcome: 'SUCCESS',
          },
          tx,
        );
        return result;
      });
      return this.mapTier(updated);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('Ya existe un nivel con ese nombre');
      }
      throw error;
    }
  }

  async listRewards(tenantId: string, programId: string): Promise<RewardDto[]> {
    await this.findProgram(tenantId, programId);
    const rewards = await this.prisma.reward.findMany({
      where: { tenantId, programId },
      orderBy: { createdAt: 'asc' },
    });
    return rewards.map((reward) => this.mapReward(reward));
  }

  async createReward(
    tenantId: string,
    programId: string,
    actorUserId: string,
    dto: CreateRewardDto,
  ): Promise<RewardDto> {
    const program = await this.findProgram(tenantId, programId);
    const isStamps = program.type === LoyaltyProgramType.STAMPS;
    if (isStamps && !dto.costStamps) {
      throw new BadRequestException(
        'Las recompensas de sellos requieren costStamps',
      );
    }
    if (!isStamps && !dto.costPoints) {
      throw new BadRequestException(
        'Las recompensas de puntos requieren costPoints',
      );
    }

    const reward = await this.prisma.$transaction(async (tx) => {
      const created = await tx.reward.create({
        data: {
          tenantId,
          programId,
          name: dto.name.trim(),
          description: cleanOptional(dto.description) ?? null,
          costStamps: isStamps ? dto.costStamps ?? null : null,
          costPoints: isStamps ? null : dto.costPoints ?? null,
          stock: dto.stock ?? null,
        },
      });
      await this.auditService.record(
        {
          actorUserId,
          tenantId,
          action: 'LOYALTY_REWARD_CREATED',
          targetType: 'reward',
          targetId: created.id,
          outcome: 'SUCCESS',
        },
        tx,
      );
      return created;
    });

    return this.mapReward(reward);
  }

  async updateReward(
    tenantId: string,
    programId: string,
    rewardId: string,
    actorUserId: string,
    dto: UpdateRewardDto,
  ): Promise<RewardDto> {
    const program = await this.findProgram(tenantId, programId);
    const reward = await this.prisma.reward.findFirst({
      where: { id: rewardId, tenantId, programId },
    });
    if (!reward) {
      throw new NotFoundException('Recompensa no encontrada');
    }

    const isStamps = program.type === LoyaltyProgramType.STAMPS;
    const data: Prisma.RewardUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.description !== undefined) {
      data.description = cleanOptional(dto.description);
    }
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.stock !== undefined) data.stock = dto.stock;
    if (isStamps && dto.costStamps !== undefined) {
      data.costStamps = dto.costStamps;
    }
    if (!isStamps && dto.costPoints !== undefined) {
      data.costPoints = dto.costPoints;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.reward.update({ where: { id: rewardId }, data });
      await this.auditService.record(
        {
          actorUserId,
          tenantId,
          action: 'LOYALTY_REWARD_UPDATED',
          targetType: 'reward',
          targetId: rewardId,
          outcome: 'SUCCESS',
        },
        tx,
      );
      return result;
    });

    return this.mapReward(updated);
  }

  async earn(
    tenantId: string,
    actorUserId: string,
    dto: EarnLoyaltyDto,
  ): Promise<LoyaltyEarnResponseDto> {
    const program = await this.findProgram(tenantId, dto.programId);
    if (program.status !== LoyaltyProgramStatus.ACTIVE) {
      throw new BadRequestException('El programa no está activo');
    }
    await this.ensureBranch(tenantId, dto.branchId);
    await this.ensureConsumer(dto.userId);

    let stampsDelta = 0;
    let pointsDelta = 0;
    let purchaseAmount: Prisma.Decimal | null = null;

    if (program.type === LoyaltyProgramType.STAMPS) {
      stampsDelta = dto.quantity ?? 1;
    } else {
      if (dto.purchaseAmount === undefined) {
        throw new BadRequestException(
          'Los programas de puntos requieren purchaseAmount',
        );
      }
      purchaseAmount = new Prisma.Decimal(dto.purchaseAmount.toFixed(2));
      if (
        program.minPurchaseAmount &&
        purchaseAmount.lt(program.minPurchaseAmount)
      ) {
        throw new BadRequestException(
          'La compra no alcanza el mínimo del programa',
        );
      }
      const rate = program.pointsPerUnit ?? new Prisma.Decimal(0);
      pointsDelta = purchaseAmount.mul(rate).floor().toNumber();
      if (pointsDelta <= 0) {
        throw new BadRequestException(
          'La compra no genera puntos con la tasa configurada',
        );
      }
    }

    const existing = await this.findTransactionByKey(
      tenantId,
      dto.idempotencyKey,
    );
    if (existing) {
      return this.buildEarnResponse(existing, program);
    }

    const transactionType =
      program.type === LoyaltyProgramType.STAMPS
        ? LoyaltyTransactionType.STAMP_EARN
        : LoyaltyTransactionType.POINT_EARN;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const result = await this.prisma.$transaction(async (tx) => {
          const account = await tx.loyaltyAccount.upsert({
            where: {
              programId_userId: { programId: program.id, userId: dto.userId },
            },
            create: {
              tenantId,
              programId: program.id,
              userId: dto.userId,
            },
            update: {},
          });

          const updated = await tx.loyaltyAccount.updateMany({
            where: { id: account.id, version: account.version },
            data: {
              stampsBalance: { increment: stampsDelta },
              pointsBalance: { increment: pointsDelta },
              lifetimeStamps: { increment: stampsDelta },
              lifetimePoints: { increment: pointsDelta },
              version: { increment: 1 },
            },
          });
          if (updated.count !== 1) {
            throw new VersionConflictError();
          }

          const fresh = await tx.loyaltyAccount.findUniqueOrThrow({
            where: { id: account.id },
          });
          const transaction = await tx.loyaltyTransaction.create({
            data: {
              tenantId,
              programId: program.id,
              accountId: account.id,
              userId: dto.userId,
              branchId: dto.branchId,
              actorUserId,
              type: transactionType,
              source: LoyaltyTransactionSource.MANUAL,
              stampsDelta,
              pointsDelta,
              purchaseAmount,
              stampsBalanceAfter: fresh.stampsBalance,
              pointsBalanceAfter: fresh.pointsBalance,
              idempotencyKey: dto.idempotencyKey,
              reason: dto.note?.trim() || null,
            },
          });

          await this.referralsService.qualifyInvitee(tx, dto.userId);

          await this.auditService.record(
            {
              actorUserId,
              tenantId,
              action:
                transactionType === LoyaltyTransactionType.STAMP_EARN
                  ? 'LOYALTY_STAMP_EARNED'
                  : 'LOYALTY_POINTS_EARNED',
              targetType: 'loyalty_transaction',
              targetId: transaction.id,
              outcome: 'SUCCESS',
              metadata: {
                programId: program.id,
                userId: dto.userId,
                branchId: dto.branchId,
                stampsDelta,
                pointsDelta,
              },
            },
            tx,
          );

          return { account: fresh, transaction };
        });

        return this.buildEarnResponse(result.transaction, program, result.account);
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          const replay = await this.findTransactionByKey(
            tenantId,
            dto.idempotencyKey,
          );
          if (replay) return this.buildEarnResponse(replay, program);
        }
        if (error instanceof VersionConflictError) {
          continue;
        }
        throw error;
      }
    }

    throw new ConflictException(
      'No se pudo acreditar por concurrencia; reintentá la operación',
    );
  }

  async redeem(
    tenantId: string,
    actorUserId: string,
    dto: RedeemLoyaltyDto,
  ): Promise<LoyaltyRedeemResponseDto> {
    const program = await this.findProgram(tenantId, dto.programId);
    if (program.status !== LoyaltyProgramStatus.ACTIVE) {
      throw new BadRequestException('El programa no está activo');
    }
    const reward = await this.prisma.reward.findFirst({
      where: {
        id: dto.rewardId,
        tenantId,
        programId: dto.programId,
        status: RewardStatus.ACTIVE,
      },
    });
    if (!reward) {
      throw new NotFoundException('Recompensa no encontrada o inactiva');
    }
    await this.ensureBranch(tenantId, dto.branchId);
    await this.ensureConsumer(dto.userId);

    const isStamps = program.type === LoyaltyProgramType.STAMPS;
    const costStamps = isStamps ? reward.costStamps ?? 0 : 0;
    const costPoints = isStamps ? 0 : reward.costPoints ?? 0;
    if ((isStamps && costStamps <= 0) || (!isStamps && costPoints <= 0)) {
      throw new BadRequestException('La recompensa no tiene un costo válido');
    }

    const existing = await this.findTransactionByKey(
      tenantId,
      dto.idempotencyKey,
    );
    if (existing) {
      return this.buildRedeemResponse(existing, program, reward);
    }

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const result = await this.prisma.$transaction(async (tx) => {
          const account = await tx.loyaltyAccount.findUnique({
            where: {
              programId_userId: { programId: program.id, userId: dto.userId },
            },
          });
          if (!account) {
            throw new ConflictException('Saldo insuficiente');
          }
          if (
            (isStamps && account.stampsBalance < costStamps) ||
            (!isStamps && account.pointsBalance < costPoints)
          ) {
            throw new ConflictException('Saldo insuficiente');
          }

          if (reward.stock !== null) {
            const stockUpdate = await tx.reward.updateMany({
              where: { id: reward.id, stock: { gt: 0 } },
              data: { stock: { decrement: 1 } },
            });
            if (stockUpdate.count !== 1) {
              throw new ConflictException('La recompensa no tiene stock');
            }
          }

          const updated = await tx.loyaltyAccount.updateMany({
            where: { id: account.id, version: account.version },
            data: {
              stampsBalance: { decrement: costStamps },
              pointsBalance: { decrement: costPoints },
              version: { increment: 1 },
            },
          });
          if (updated.count !== 1) {
            throw new VersionConflictError();
          }

          const fresh = await tx.loyaltyAccount.findUniqueOrThrow({
            where: { id: account.id },
          });
          const transaction = await tx.loyaltyTransaction.create({
            data: {
              tenantId,
              programId: program.id,
              accountId: account.id,
              userId: dto.userId,
              branchId: dto.branchId,
              actorUserId,
              rewardId: reward.id,
              type: LoyaltyTransactionType.REWARD_REDEEM,
              source: LoyaltyTransactionSource.MANUAL,
              stampsDelta: -costStamps,
              pointsDelta: -costPoints,
              stampsBalanceAfter: fresh.stampsBalance,
              pointsBalanceAfter: fresh.pointsBalance,
              idempotencyKey: dto.idempotencyKey,
              reason: dto.note?.trim() || null,
            },
          });

          await this.auditService.record(
            {
              actorUserId,
              tenantId,
              action: 'LOYALTY_REWARD_REDEEMED',
              targetType: 'loyalty_transaction',
              targetId: transaction.id,
              outcome: 'SUCCESS',
              metadata: {
                programId: program.id,
                rewardId: reward.id,
                userId: dto.userId,
                branchId: dto.branchId,
              },
            },
            tx,
          );

          return { account: fresh, transaction };
        });

        return this.buildRedeemResponse(
          result.transaction,
          program,
          reward,
          result.account,
        );
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          const replay = await this.findTransactionByKey(
            tenantId,
            dto.idempotencyKey,
          );
          if (replay) return this.buildRedeemResponse(replay, program, reward);
        }
        if (error instanceof VersionConflictError) {
          continue;
        }
        throw error;
      }
    }

    throw new ConflictException(
      'No se pudo registrar el canje por concurrencia; reintentá la operación',
    );
  }

  async listCustomers(
    tenantId: string,
    programId?: string,
  ): Promise<MerchantCustomerAccount[]> {
    const accounts = await this.prisma.loyaltyAccount.findMany({
      where: { tenantId, ...(programId ? { programId } : {}) },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            customerProfile: { select: { displayName: true } },
          },
        },
        program: { select: { id: true, name: true, type: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });

    return accounts.map((account) => ({
      account: this.mapAccount(account),
      program: account.program,
      user: {
        id: account.user.id,
        fullName: account.user.fullName,
        email: account.user.email,
        phone: account.user.phone,
        displayName: account.user.customerProfile?.displayName ?? null,
      },
    }));
  }

  async getCustomerLoyalty(
    tenantId: string,
    userId: string,
  ): Promise<MerchantCustomerLoyalty> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        status: true,
        customerProfile: { select: { displayName: true } },
      },
    });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new NotFoundException('Consumidor no encontrado');
    }

    const programs = await this.prisma.loyaltyProgram.findMany({
      where: { tenantId },
      include: {
        rewards: { where: { status: RewardStatus.ACTIVE }, orderBy: { createdAt: 'asc' } },
        accounts: { where: { userId }, take: 1 },
        tiers: { orderBy: [{ sortOrder: 'asc' }, { minPoints: 'asc' }] },
      },
      orderBy: { createdAt: 'asc' },
    });

    return {
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        displayName: user.customerProfile?.displayName ?? null,
      },
      programs: programs.map((program) => {
        const account = program.accounts[0];
        const tierInfo = account
          ? this.resolveTier(program, account, program.tiers)
          : { tier: null, nextTier: null, tierProgress: null };
        return {
          program: this.mapProgram(program),
          account: account ? this.mapAccount(account) : null,
          rewards: program.rewards.map((reward) => this.mapReward(reward)),
          ...tierInfo,
        };
      }),
    };
  }

  async listTransactions(
    tenantId: string,
    filters: { programId?: string; userId?: string },
  ): Promise<LoyaltyTransactionDto[]> {
    const transactions = await this.prisma.loyaltyTransaction.findMany({
      where: {
        tenantId,
        ...(filters.programId ? { programId: filters.programId } : {}),
        ...(filters.userId ? { userId: filters.userId } : {}),
      },
      include: {
        program: { select: { name: true } },
        reward: { select: { name: true } },
        branch: { select: { name: true } },
        user: { select: { fullName: true, email: true, phone: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return transactions.map((transaction) =>
      this.mapTransaction(transaction, {
        programName: transaction.program.name,
        rewardName: transaction.reward?.name ?? null,
        branchName: transaction.branch?.name ?? null,
        customerName:
          transaction.user.fullName ??
          transaction.user.email ??
          transaction.user.phone ??
          null,
      }),
    );
  }

  async listMyAccounts(userId: string): Promise<ConsumerLoyaltyAccount[]> {
    const accounts = await this.prisma.loyaltyAccount.findMany({
      where: {
        userId,
        program: { status: LoyaltyProgramStatus.ACTIVE },
        tenant: { status: 'ACTIVE' },
      },
      include: {
        program: {
          include: {
            rewards: {
              where: { status: RewardStatus.ACTIVE },
              orderBy: { createdAt: 'asc' },
            },
            tiers: { orderBy: [{ sortOrder: 'asc' }, { minPoints: 'asc' }] },
          },
        },
        tenant: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return accounts.map((account) => {
      const tierInfo = this.resolveTier(account.program, account, account.program.tiers);
      return {
        account: this.mapAccount(account),
        program: this.mapProgram(account.program),
        tenant: account.tenant,
        rewards: account.program.rewards.map((reward) => this.mapReward(reward)),
        ...tierInfo,
      };
    });
  }

  async listMyTransactions(
    userId: string,
    programId?: string,
  ): Promise<LoyaltyTransactionDto[]> {
    const transactions = await this.prisma.loyaltyTransaction.findMany({
      where: { userId, ...(programId ? { programId } : {}) },
      include: {
        program: { select: { name: true } },
        reward: { select: { name: true } },
        branch: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return transactions.map((transaction) =>
      this.mapTransaction(transaction, {
        programName: transaction.program.name,
        rewardName: transaction.reward?.name ?? null,
        branchName: transaction.branch?.name ?? null,
      }),
    );
  }

  private async findProgram(
    tenantId: string,
    programId: string,
  ): Promise<ProgramRecord> {
    const program = await this.prisma.loyaltyProgram.findFirst({
      where: { id: programId, tenantId },
    });
    if (!program) {
      throw new NotFoundException('Programa de fidelización no encontrado');
    }
    return program;
  }

  private async ensureBranch(tenantId: string, branchId: string): Promise<void> {
    const branch = await this.prisma.branch.findFirst({
      where: { id: branchId, tenantId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!branch) {
      throw new BadRequestException('La sucursal no pertenece al comercio o está inactiva');
    }
  }

  private async ensureConsumer(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true },
    });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new NotFoundException('Consumidor no encontrado o inactivo');
    }
  }

  private async findTransactionByKey(
    tenantId: string,
    idempotencyKey: string,
  ): Promise<TransactionRecord | null> {
    return this.prisma.loyaltyTransaction.findUnique({
      where: {
        tenantId_idempotencyKey: { tenantId, idempotencyKey },
      },
    });
  }

  private buildEarnResponse(
    transaction: TransactionRecord,
    program: ProgramRecord,
    accountArg?: AccountRecord,
  ): Promise<LoyaltyEarnResponseDto> | LoyaltyEarnResponseDto {
    if (!accountArg) {
      return this.prisma.loyaltyAccount
        .findUniqueOrThrow({ where: { id: transaction.accountId } })
        .then((account) => this.buildEarnResponse(transaction, program, account));
    }
    return {
      program: this.mapProgram(program),
      account: this.mapAccount(accountArg),
      transaction: this.mapTransaction(transaction),
      rewardAvailable:
        program.type === LoyaltyProgramType.STAMPS &&
        program.stampsRequired !== null &&
        accountArg.stampsBalance >= program.stampsRequired,
    };
  }

  private buildRedeemResponse(
    transaction: TransactionRecord,
    program: ProgramRecord,
    reward: RewardRecord,
    accountArg?: AccountRecord,
  ): Promise<LoyaltyRedeemResponseDto> | LoyaltyRedeemResponseDto {
    if (!accountArg) {
      return this.prisma.loyaltyAccount
        .findUniqueOrThrow({ where: { id: transaction.accountId } })
        .then((account) =>
          this.buildRedeemResponse(transaction, program, reward, account),
        );
    }
    return {
      program: this.mapProgram(program),
      reward: this.mapReward(reward),
      account: this.mapAccount(accountArg),
      transaction: this.mapTransaction(transaction),
    };
  }

  private validateTier(
    _program: ProgramRecord,
    dto: { minPoints?: number; minStamps?: number },
  ): void {
    if ((dto.minPoints ?? 0) < 0 || (dto.minStamps ?? 0) < 0) {
      throw new BadRequestException('Los umbrales del nivel no pueden ser negativos');
    }
  }

  private resolveTier(
    program: ProgramRecord,
    account: AccountRecord,
    tiers: Array<{
      id: string;
      tenantId: string;
      programId: string;
      name: string;
      minPoints: number;
      minStamps: number;
      benefits: string | null;
      sortOrder: number;
    }>,
  ): {
    tier: LoyaltyTierDto | null;
    nextTier: LoyaltyTierDto | null;
    tierProgress: number | null;
  } {
    if (tiers.length === 0) {
      return { tier: null, nextTier: null, tierProgress: null };
    }
    const isStamps = program.type === LoyaltyProgramType.STAMPS;
    const metric = (tier: { minPoints: number; minStamps: number }) =>
      isStamps ? tier.minStamps : tier.minPoints;
    const lifetime = isStamps ? account.lifetimeStamps : account.lifetimePoints;
    const sorted = [...tiers].sort((a, b) => metric(a) - metric(b));

    let current: (typeof sorted)[number] | null = null;
    let next: (typeof sorted)[number] | null = null;
    for (const tier of sorted) {
      if (lifetime >= metric(tier)) {
        current = tier;
      } else {
        next = tier;
        break;
      }
    }

    const base = current ? metric(current) : 0;
    const progress = next
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(((lifetime - base) / Math.max(1, metric(next) - base)) * 100),
          ),
        )
      : current
        ? 100
        : 0;

    return {
      tier: current ? this.mapTier(current) : null,
      nextTier: next ? this.mapTier(next) : null,
      tierProgress: progress,
    };
  }

  private mapTier(tier: {
    id: string;
    tenantId: string;
    programId: string;
    name: string;
    minPoints: number;
    minStamps: number;
    benefits: string | null;
    sortOrder: number;
  }): LoyaltyTierDto {
    return {
      id: tier.id,
      tenantId: tier.tenantId,
      programId: tier.programId,
      name: tier.name,
      minPoints: tier.minPoints,
      minStamps: tier.minStamps,
      benefits: tier.benefits,
      sortOrder: tier.sortOrder,
    };
  }

  private mapProgram(program: ProgramRecord): LoyaltyProgramDto {
    return {
      id: program.id,
      tenantId: program.tenantId,
      name: program.name,
      description: program.description,
      type: program.type,
      status: program.status,
      stampsRequired: program.stampsRequired,
      pointsPerUnit: program.pointsPerUnit
        ? Number(program.pointsPerUnit)
        : null,
      minPurchaseAmount: program.minPurchaseAmount
        ? Number(program.minPurchaseAmount)
        : null,
      createdAt: program.createdAt.toISOString(),
    };
  }

  private mapReward(reward: RewardRecord): RewardDto {
    return {
      id: reward.id,
      tenantId: reward.tenantId,
      programId: reward.programId,
      name: reward.name,
      description: reward.description,
      costStamps: reward.costStamps,
      costPoints: reward.costPoints,
      stock: reward.stock,
      status: reward.status,
    };
  }

  private mapAccount(account: AccountRecord): LoyaltyAccountDto {
    return {
      id: account.id,
      tenantId: account.tenantId,
      programId: account.programId,
      userId: account.userId,
      stampsBalance: account.stampsBalance,
      pointsBalance: account.pointsBalance,
      lifetimeStamps: account.lifetimeStamps,
      lifetimePoints: account.lifetimePoints,
      updatedAt: account.updatedAt.toISOString(),
    };
  }

  private mapTransaction(
    transaction: TransactionRecord,
    extras: {
      programName?: string;
      rewardName?: string | null;
      branchName?: string | null;
      customerName?: string | null;
    } = {},
  ): LoyaltyTransactionDto {
    return {
      id: transaction.id,
      tenantId: transaction.tenantId,
      programId: transaction.programId,
      userId: transaction.userId,
      branchId: transaction.branchId,
      actorUserId: transaction.actorUserId,
      rewardId: transaction.rewardId,
      type: transaction.type,
      source: transaction.source,
      stampsDelta: transaction.stampsDelta,
      pointsDelta: transaction.pointsDelta,
      purchaseAmount:
        transaction.purchaseAmount !== null
          ? Number(transaction.purchaseAmount)
          : null,
      stampsBalanceAfter: transaction.stampsBalanceAfter,
      pointsBalanceAfter: transaction.pointsBalanceAfter,
      reason: transaction.reason,
      createdAt: transaction.createdAt.toISOString(),
      ...(extras.programName ? { programName: extras.programName } : {}),
      ...(extras.rewardName ? { rewardName: extras.rewardName } : {}),
      ...(extras.branchName ? { branchName: extras.branchName } : {}),
      ...(extras.customerName ? { customerName: extras.customerName } : {}),
    };
  }
}
