import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ReferralStatus } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { isUniqueConstraintError } from '../../core/shared/slug';
import { AuditService } from '../auth/audit.service';
import type {
  ReferralDto,
  ReferralOverviewDto,
} from './dto/referral.dto';

function generateCode(): string {
  return randomBytes(5).toString('hex').toUpperCase();
}

@Injectable()
export class ReferralsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getOverview(userId: string): Promise<ReferralOverviewDto> {
    const code = await this.getOrCreateCode(userId);
    const referrals = await this.prisma.referral.findMany({
      where: { inviterUserId: userId },
      include: {
        invitee: {
          select: {
            fullName: true,
            email: true,
            phone: true,
            customerProfile: { select: { displayName: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return {
      code,
      referrals: referrals.map((referral) => ({
        id: referral.id,
        status: referral.status,
        qualifiedAt: referral.qualifiedAt?.toISOString() ?? null,
        createdAt: referral.createdAt.toISOString(),
        inviteeName:
          referral.invitee.customerProfile?.displayName ||
          referral.invitee.fullName ||
          referral.invitee.email ||
          referral.invitee.phone ||
          'Invitado',
      })),
    };
  }

  async apply(userId: string, rawCode: string): Promise<ReferralDto> {
    const code = rawCode.trim().toUpperCase();
    const inviter = await this.prisma.user.findUnique({
      where: { referralCode: code },
      select: { id: true },
    });
    if (!inviter) {
      throw new NotFoundException('Código de invitación no encontrado');
    }
    if (inviter.id === userId) {
      throw new BadRequestException('No podés referirte a vos mismo');
    }

    const existing = await this.prisma.referral.findUnique({
      where: { inviteeUserId: userId },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Ya registraste una invitación');
    }

    try {
      const referral = await this.prisma.$transaction(async (tx) => {
        const created = await tx.referral.create({
          data: {
            inviterUserId: inviter.id,
            inviteeUserId: userId,
            status: ReferralStatus.PENDING,
          },
        });
        await this.auditService.record(
          {
            actorUserId: userId,
            action: 'REFERRAL_APPLIED',
            targetType: 'referral',
            targetId: created.id,
            outcome: 'SUCCESS',
            metadata: { inviterUserId: inviter.id },
          },
          tx,
        );
        return created;
      });

      return {
        id: referral.id,
        status: referral.status,
        qualifiedAt: null,
        createdAt: referral.createdAt.toISOString(),
        inviteeName: 'Invitado',
      };
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('Ya registraste una invitación');
      }
      throw error;
    }
  }

  async qualifyInvitee(
    tx: Prisma.TransactionClient,
    inviteeUserId: string,
  ): Promise<boolean> {
    const pending = await tx.referral.findUnique({
      where: { inviteeUserId },
      select: { id: true, inviterUserId: true, status: true },
    });
    if (!pending || pending.status !== ReferralStatus.PENDING) {
      return false;
    }

    const updated = await tx.referral.updateMany({
      where: { id: pending.id, status: ReferralStatus.PENDING },
      data: { status: ReferralStatus.QUALIFIED, qualifiedAt: new Date() },
    });
    if (updated.count !== 1) {
      return false;
    }

    await this.auditService.record(
      {
        actorUserId: inviteeUserId,
        action: 'REFERRAL_QUALIFIED',
        targetType: 'referral',
        targetId: pending.id,
        outcome: 'SUCCESS',
        metadata: { inviterUserId: pending.inviterUserId },
      },
      tx,
    );
    return true;
  }

  private async getOrCreateCode(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { referralCode: true },
    });
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }
    if (user.referralCode) {
      return user.referralCode;
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = generateCode();
      try {
        const updated = await this.prisma.user.update({
          where: { id: userId },
          data: { referralCode: candidate },
          select: { referralCode: true },
        });
        return updated.referralCode ?? candidate;
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          continue;
        }
        throw error;
      }
    }
    throw new ConflictException('No se pudo generar un código de invitación');
  }
}
