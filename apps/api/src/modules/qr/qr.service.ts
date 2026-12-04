import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { BranchStatus, Prisma, UserStatus } from '@prisma/client';
import { AppConfigService } from '../../core/config/app-config.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { AuditService } from '../auth/audit.service';

export interface IssueQrResult {
  token: string;
  manualCode: string;
  expiresAt: string;
  expiresInSeconds: number;
}

export interface ScanQrInput {
  token?: string;
  manualCode?: string;
  tenantId: string;
  actorUserId: string;
  branchId?: string;
}

export interface ScanQrResult {
  customer: {
    id: string;
    displayName: string;
    phoneVerified: boolean;
  };
  tenantId: string;
  branch: { id: string; name: string } | null;
  consumedAt: string;
}

interface QrPayload {
  v: number;
  n: string;
  e: number;
}

type QrTokenWithUser = Prisma.QrTokenGetPayload<{
  include: {
    user: {
      select: {
        id: true;
        fullName: true;
        status: true;
        phoneVerifiedAt: true;
        customerProfile: { select: { displayName: true } };
      };
    };
  };
}>;

const QR_VERSION = 1;
const MIN_NONCE_LENGTH = 16;
const MAX_TOKEN_LENGTH = 4096;
const MANUAL_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MANUAL_CODE_LENGTH = 8;
const MANUAL_CODE_REGEX = /^[A-HJ-NP-Z2-9]{8}$/;

@Injectable()
export class QrService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly appConfig: AppConfigService,
    private readonly auditService: AuditService,
  ) {}

  async issueForUser(userId: string): Promise<IssueQrResult> {
    const now = new Date();
    const ttlSeconds = this.appConfig.qrTtlSeconds;
    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
    const nonce = randomBytes(24).toString('base64url');
    const payload: QrPayload = {
      v: QR_VERSION,
      n: nonce,
      e: Math.floor(expiresAt.getTime() / 1000),
    };

    const encodedPayload = Buffer.from(JSON.stringify(payload)).toString(
      'base64url',
    );
    const signature = this.sign(encodedPayload);
    const token = `${encodedPayload}.${signature}`;
    const nonceHash = this.hashNonce(nonce);
    const manualCode = this.generateManualCode();
    const manualCodeHash = this.hashManualCode(manualCode);

    await this.prisma.$transaction(async (tx) => {
      await tx.qrToken.updateMany({
        where: { userId, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now },
      });

      const created = await tx.qrToken.create({
        data: { userId, nonceHash, manualCodeHash, expiresAt },
        select: { id: true },
      });

      await this.auditService.record(
        {
          actorUserId: userId,
          action: 'QR_TOKEN_ISSUED',
          targetType: 'qr_token',
          targetId: created.id,
          outcome: 'SUCCESS',
          metadata: { expiresAt: expiresAt.toISOString() },
        },
        tx,
      );
    });

    return {
      token,
      manualCode: this.formatManualCode(manualCode),
      expiresAt: expiresAt.toISOString(),
      expiresInSeconds: ttlSeconds,
    };
  }

  async scan(input: ScanQrInput): Promise<ScanQrResult> {
    const now = new Date();
    const rawToken = input.token?.trim() ?? '';
    const rawManualCode = input.manualCode?.trim() ?? '';
    const hasToken = rawToken.length > 0;
    const hasManualCode = rawManualCode.length > 0;

    if (hasToken === hasManualCode) {
      throw new BadRequestException(
        'Enviá el contenido del QR o el código manual, pero no ambos.',
      );
    }

    let qrToken: QrTokenWithUser | null = null;

    if (hasManualCode) {
      const manualCode = this.normalizeManualCode(rawManualCode);
      if (!manualCode) {
        await this.auditReject(input, 'malformed_manual_code');
        throw new UnauthorizedException('Código manual inválido');
      }

      qrToken = await this.prisma.qrToken.findUnique({
        where: { manualCodeHash: this.hashManualCode(manualCode) },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              status: true,
              phoneVerifiedAt: true,
              customerProfile: { select: { displayName: true } },
            },
          },
        },
      });

      if (!qrToken) {
        await this.auditReject(input, 'unknown_manual_code');
        throw new UnauthorizedException('Código manual inválido o vencido');
      }
    } else {
      const payload = await this.parseAndVerify(
        rawToken,
        input.tenantId,
        input.actorUserId,
        input.branchId,
      );

      if (payload.e * 1000 <= now.getTime()) {
        await this.auditReject(input, 'expired');
        throw new UnauthorizedException('El QR está vencido');
      }

      qrToken = await this.prisma.qrToken.findUnique({
        where: { nonceHash: this.hashNonce(payload.n) },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              status: true,
              phoneVerifiedAt: true,
              customerProfile: { select: { displayName: true } },
            },
          },
        },
      });

      if (!qrToken) {
        await this.auditReject(input, 'unknown_nonce');
        throw new UnauthorizedException('QR inválido');
      }
    }

    if (!qrToken) {
      throw new UnauthorizedException('QR inválido');
    }

    if (qrToken.user.status !== UserStatus.ACTIVE) {
      await this.auditReject(input, 'inactive_user', qrToken.id);
      throw new ForbiddenException('La cuenta del consumidor no está activa');
    }

    if (qrToken.consumedAt !== null) {
      await this.auditReject(input, 'reused', qrToken.id);
      throw new ConflictException('El QR ya fue utilizado');
    }

    if (qrToken.expiresAt <= now) {
      await this.auditReject(input, 'expired', qrToken.id);
      throw new UnauthorizedException('El QR está vencido');
    }

    let branch: { id: string; name: string } | null = null;
    if (input.branchId) {
      const foundBranch = await this.prisma.branch.findFirst({
        where: { id: input.branchId, tenantId: input.tenantId },
        select: { id: true, name: true, status: true },
      });
      if (!foundBranch) {
        await this.auditReject(input, 'branch_not_found', qrToken.id);
        throw new NotFoundException('Sucursal no encontrada');
      }
      if (foundBranch.status !== BranchStatus.ACTIVE) {
        await this.auditReject(input, 'branch_inactive', qrToken.id);
        throw new BadRequestException('La sucursal no está activa');
      }
      branch = { id: foundBranch.id, name: foundBranch.name };
    }

    const consumed = await this.prisma.qrToken.updateMany({
      where: {
        id: qrToken.id,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        consumedAt: now,
        consumedByUserId: input.actorUserId,
        consumedByTenantId: input.tenantId,
        consumedAtBranchId: branch?.id ?? null,
      },
    });

    if (consumed.count !== 1) {
      await this.auditReject(input, 'concurrent_reuse', qrToken.id);
      throw new ConflictException('El QR ya fue utilizado');
    }

    await this.auditService.record({
      actorUserId: input.actorUserId,
      tenantId: input.tenantId,
      action: 'QR_SCAN_SUCCESS',
      targetType: 'qr_token',
      targetId: qrToken.id,
      outcome: 'SUCCESS',
      metadata: {
        customerUserId: qrToken.userId,
        branchId: branch?.id ?? null,
        method: hasManualCode ? 'manual_code' : 'token',
      },
    });

    const displayName =
      qrToken.user.customerProfile?.displayName?.trim() ||
      qrToken.user.fullName?.trim() ||
      'Cliente';

    return {
      customer: {
        id: qrToken.user.id,
        displayName,
        phoneVerified: qrToken.user.phoneVerifiedAt !== null,
      },
      tenantId: input.tenantId,
      branch,
      consumedAt: now.toISOString(),
    };
  }
  private async parseAndVerify(
    rawToken: string,
    tenantId: string,
    actorUserId: string,
    branchId: string | undefined,
  ): Promise<QrPayload> {
    const token = rawToken.trim();
    if (token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
      await this.auditReject(
        { token, tenantId, actorUserId, ...(branchId ? { branchId } : {}) },
        'malformed_token',
      );
      throw new UnauthorizedException('QR inválido');
    }

    const parts = token.split('.');
    if (parts.length !== 2) {
      await this.auditReject(
        { token, tenantId, actorUserId, ...(branchId ? { branchId } : {}) },
        'malformed_token',
      );
      throw new UnauthorizedException('QR inválido');
    }

    const encodedPayload = parts[0] ?? '';
    const signature = parts[1] ?? '';
    const expectedSignature = this.sign(encodedPayload);

    if (
      !this.safeEqual(signature, expectedSignature) ||
      encodedPayload.length === 0
    ) {
      await this.auditReject(
        { token, tenantId, actorUserId, ...(branchId ? { branchId } : {}) },
        'invalid_signature',
      );
      throw new UnauthorizedException('QR inválido');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(
        Buffer.from(encodedPayload, 'base64url').toString('utf8'),
      );
    } catch {
      await this.auditReject(
        { token, tenantId, actorUserId, ...(branchId ? { branchId } : {}) },
        'malformed_payload',
      );
      throw new UnauthorizedException('QR inválido');
    }

    if (!this.isQrPayload(parsed)) {
      await this.auditReject(
        { token, tenantId, actorUserId, ...(branchId ? { branchId } : {}) },
        'malformed_payload',
      );
      throw new UnauthorizedException('QR inválido');
    }

    return parsed;
  }

  private isQrPayload(value: unknown): value is QrPayload {
    if (typeof value !== 'object' || value === null) {
      return false;
    }
    const record = value as Record<string, unknown>;
    return (
      record['v'] === QR_VERSION &&
      typeof record['n'] === 'string' &&
      record['n'].length >= MIN_NONCE_LENGTH &&
      typeof record['e'] === 'number' &&
      Number.isInteger(record['e']) &&
      record['e'] > 0
    );
  }

  private generateManualCode(): string {
    let code = '';
    for (let index = 0; index < MANUAL_CODE_LENGTH; index += 1) {
      code += MANUAL_CODE_ALPHABET.charAt(
        randomInt(0, MANUAL_CODE_ALPHABET.length),
      );
    }
    return code;
  }

  private normalizeManualCode(rawCode: string): string | null {
    const normalized = rawCode.replace(/[\s-]/g, '').toUpperCase();
    return MANUAL_CODE_REGEX.test(normalized) ? normalized : null;
  }

  private formatManualCode(code: string): string {
    return `${code.slice(0, 4)}-${code.slice(4)}`;
  }

  private hashManualCode(code: string): string {
    return createHmac('sha256', this.appConfig.qrSigningSecret)
      .update(code)
      .digest('hex');
  }

  private sign(encodedPayload: string): string {
    return createHmac('sha256', this.appConfig.qrSigningSecret)
      .update(encodedPayload)
      .digest('base64url');
  }

  private hashNonce(nonce: string): string {
    return createHash('sha256').update(nonce).digest('hex');
  }

  private safeEqual(left: string, right: string): boolean {
    const leftBuffer = Buffer.from(left);
    const rightBuffer = Buffer.from(right);
    if (leftBuffer.length !== rightBuffer.length) {
      return false;
    }
    return timingSafeEqual(leftBuffer, rightBuffer);
  }

  private async auditReject(
    input: ScanQrInput,
    reason: string,
    qrTokenId: string | null = null,
  ): Promise<void> {
    await this.auditService.record({
      actorUserId: input.actorUserId,
      tenantId: input.tenantId,
      action: 'QR_SCAN_REJECTED',
      targetType: 'qr_token',
      targetId: qrTokenId,
      outcome: 'FAILURE',
      metadata: {
        reason,
        branchId: input.branchId ?? null,
        method: input.manualCode ? 'manual_code' : 'token',
        tokenLength: input.token?.length ?? 0,
      },
    });
  }
}
