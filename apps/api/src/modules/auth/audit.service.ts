import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';

const SENSITIVE_KEY_PATTERN =
  /password|secret|token|hash|otp|code|database_?url|authorization|cookie/i;

const SENSITIVE_VALUE_PATTERNS = [
  /\$argon2(?:id|i|d)?\$/i,
  /mysql:\/\//i,
  /^Bearer\s+/i,
  /^[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}$/,
];

export interface RecordAuditInput {
  actorUserId?: string | null;
  tenantId?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  outcome: string;
  metadata?: Record<string, unknown>;
}

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 4) {
    return '[TRUNCATED]';
  }
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'string') {
    for (const pattern of SENSITIVE_VALUE_PATTERNS) {
      if (pattern.test(value)) {
        return '[REDACTED]';
      }
    }
    return value.length > 256 ? `${value.slice(0, 256)}...` : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = sanitizeValue(inner, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  sanitizeMetadata(
    metadata?: Record<string, unknown>,
  ): Prisma.InputJsonValue | undefined {
    if (!metadata) {
      return undefined;
    }
    return sanitizeValue(metadata) as Prisma.InputJsonValue;
  }

  async record(
    input: RecordAuditInput,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const client = tx ?? this.prisma;
    const sanitizedMetadata = this.sanitizeMetadata(input.metadata);

    try {
      await client.auditLog.create({
        data: {
          actorUserId: input.actorUserId ?? null,
          tenantId: input.tenantId ?? null,
          action: input.action,
          targetType: input.targetType ?? null,
          targetId: input.targetId ?? null,
          outcome: input.outcome,
          ...(sanitizedMetadata !== undefined
            ? { metadata: sanitizedMetadata }
            : {}),
        },
      });
    } catch (error: unknown) {
      if (tx) {
        throw error;
      }
      const message =
        error instanceof Error ? error.name : 'AUDIT_WRITE_FAILED';
      this.logger.warn(`Audit log write skipped (${message})`);
    }
  }
}
