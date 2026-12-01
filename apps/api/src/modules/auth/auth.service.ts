import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  OtpPurpose,
  Prisma,
  UserStatus,
  type ConsentScope,
} from '@prisma/client';
import { OAuth2Client, type LoginTicket } from 'google-auth-library';
import * as argon2 from 'argon2';
import type {
  AccessTokenPayload,
  AuthenticatedUser,
} from '../../common/types/auth-context.types';
import { AppConfigService } from '../../core/config/app-config.service';
import { PrismaService } from '../../core/prisma/prisma.service';
import { normalizeAndValidatePhone } from '../../core/shared/shared-interop';
import { AuditService } from './audit.service';
import type { LoginDto } from './dto/login.dto';
import type { LogoutDto, LogoutResponseDto } from './dto/logout.dto';
import type { MeResponseDto } from './dto/me-response.dto';
import type {
  OtpRequestDto,
  OtpRequestResponseDto,
} from './dto/otp-request.dto';
import type {
  AuthMembershipDto,
  AuthTokenResponseDto,
  OtpVerifyDto,
} from './dto/otp-verify.dto';
import type { RefreshDto, RefreshResponseDto } from './dto/refresh.dto';
import type { GoogleLoginDto, RegisterDto } from './dto/register.dto';
import {
  OTP_PROVIDER,
  type OtpProvider,
} from './otp/otp-provider.interface';

export interface AuthRequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

type AuthUserWithMemberships = Prisma.UserGetPayload<{
  include: {
    tenantMemberships: {
      include: {
        tenant: {
          select: { id: true; slug: true; name: true; status: true };
        };
      };
    };
  };
}>;

type ConsentInput = {
  scope: ConsentScope;
  version: string;
  granted: boolean;
};

class RefreshRaceError extends Error {
  constructor() {
    super('Concurrent refresh rotation conflict');
  }
}

@Injectable()
export class AuthService {
  private dummyArgon2HashPromise: Promise<string> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly appConfig: AppConfigService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
    @Inject(OTP_PROVIDER) private readonly otpProvider: OtpProvider,
  ) {}

  async requestOtp(
    dto: OtpRequestDto,
    meta: AuthRequestMeta = {},
  ): Promise<OtpRequestResponseDto> {
    const { normalized: phone, valid } = normalizeAndValidatePhone(dto.phone);
    if (!valid) {
      throw new BadRequestException(
        'Phone number must be a valid E.164 phone number',
      );
    }

    const purpose = dto.purpose ?? OtpPurpose.AUTH;
    const now = new Date();
    const ttlSeconds = this.appConfig.otpTtlSeconds;
    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
    const otpCode = this.generateOtpCode();
    const codeHash = this.hashOtpCode(phone, purpose, otpCode);

    const existingUser = await this.prisma.user.findUnique({
      where: { phone },
      select: { id: true },
    });

    await this.prisma.otpChallenge.updateMany({
      where: {
        phone,
        purpose,
        consumedAt: null,
      },
      data: {
        consumedAt: now,
      },
    });

    const challenge = await this.prisma.otpChallenge.create({
      data: {
        phone,
        purpose,
        codeHash,
        attempts: 0,
        maxAttempts: this.appConfig.otpMaxAttempts,
        expiresAt,
        userId: existingUser?.id ?? null,
      },
    });

    try {
      await this.otpProvider.sendOtp({
        phone,
        code: otpCode,
        purpose,
        expiresInSeconds: ttlSeconds,
      });
    } catch (error: unknown) {
      await this.prisma.otpChallenge
        .delete({ where: { id: challenge.id } })
        .catch(() => undefined);

      await this.auditService.record({
        actorUserId: existingUser?.id ?? null,
        action: 'AUTH_OTP_REQUEST_FAILED',
        targetType: 'otp_challenge',
        targetId: challenge.id,
        outcome: 'FAILURE',
        metadata: {
          purpose,
          provider: this.otpProvider.name,
          phoneTail: phone.slice(-4),
          ipAddress: meta.ipAddress ?? null,
        },
      });

      throw error;
    }

    await this.auditService.record({
      actorUserId: existingUser?.id ?? null,
      action: 'AUTH_OTP_REQUESTED',
      targetType: 'otp_challenge',
      targetId: challenge.id,
      outcome: 'SUCCESS',
      metadata: {
        purpose,
        provider: this.otpProvider.name,
        phoneTail: phone.slice(-4),
        ipAddress: meta.ipAddress ?? null,
      },
    });

    return {
      challengeId: challenge.id,
      expiresAt: expiresAt.toISOString(),
      expiresInSeconds: ttlSeconds,
    };
  }

  async verifyOtp(
    dto: OtpVerifyDto,
    meta: AuthRequestMeta = {},
  ): Promise<AuthTokenResponseDto> {
    const { normalized: phone, valid } = normalizeAndValidatePhone(dto.phone);
    if (!valid) {
      throw new BadRequestException(
        'Phone number must be a valid E.164 phone number',
      );
    }

    const purpose = dto.purpose ?? OtpPurpose.AUTH;
    const now = new Date();

    const challenge = await this.prisma.otpChallenge.findFirst({
      where: { phone, purpose },
      orderBy: { createdAt: 'desc' },
    });

    if (!challenge || challenge.consumedAt !== null) {
      throw new UnauthorizedException('OTP challenge not found or already used');
    }

    if (challenge.expiresAt <= now) {
      throw new UnauthorizedException('OTP challenge has expired');
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      await this.auditService.record({
        actorUserId: challenge.userId ?? null,
        action: 'AUTH_OTP_MAX_ATTEMPTS',
        targetType: 'otp_challenge',
        targetId: challenge.id,
        outcome: 'LOCKED',
        metadata: {
          purpose,
          attempts: challenge.attempts,
          maxAttempts: challenge.maxAttempts,
          phoneTail: phone.slice(-4),
        },
      });
      throw new HttpException(
        'Maximum OTP verification attempts exceeded',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const candidateHash = this.hashOtpCode(phone, purpose, dto.code.trim());
    if (!this.timingSafeHexEqual(candidateHash, challenge.codeHash)) {
      await this.prisma.otpChallenge.updateMany({
        where: {
          id: challenge.id,
          consumedAt: null,
          attempts: { lt: challenge.maxAttempts },
        },
        data: {
          attempts: { increment: 1 },
        },
      });

      await this.auditService.record({
        actorUserId: challenge.userId ?? null,
        action: 'AUTH_OTP_VERIFY_FAILED',
        targetType: 'otp_challenge',
        targetId: challenge.id,
        outcome: 'FAILURE',
        metadata: {
          purpose,
          phoneTail: phone.slice(-4),
          ipAddress: meta.ipAddress ?? null,
        },
      });

      throw new UnauthorizedException('Invalid OTP code');
    }

    const trimmedFullName = dto.fullName?.trim();
    const refreshToken = this.generateRefreshToken();
    const tokenHash = this.hashRefreshToken(refreshToken);
    const tokenFamilyId = randomUUID();
    const sessionExpiresAt = new Date(
      now.getTime() + this.appConfig.jwtRefreshTtlMs,
    );

    const txResult = await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.otpChallenge.updateMany({
        where: {
          id: challenge.id,
          consumedAt: null,
          expiresAt: { gt: now },
          attempts: { lt: challenge.maxAttempts },
        },
        data: { consumedAt: now },
      });

      if (consumed.count !== 1) {
        return { status: 'INVALID_CHALLENGE' as const };
      }

      let user = await tx.user.findUnique({
        where: { phone },
        include: {
          tenantMemberships: {
            include: {
              tenant: {
                select: { id: true, slug: true, name: true, status: true },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      if (user && user.status !== UserStatus.ACTIVE) {
        await tx.otpChallenge.update({
          where: { id: challenge.id },
          data: { userId: user.id },
        });
        await this.auditService.record(
          {
            actorUserId: user.id,
            action: 'AUTH_OTP_VERIFY_BLOCKED',
            targetType: 'user',
            targetId: user.id,
            outcome: 'DENIED',
            metadata: {
              purpose,
              reason: 'account_suspended',
              ipAddress: meta.ipAddress ?? null,
            },
          },
          tx,
        );
        return { status: 'SUSPENDED' as const };
      }

      if (!user) {
        user = await tx.user.create({
          data: {
            phone,
            fullName:
              trimmedFullName && trimmedFullName.length > 0
                ? trimmedFullName
                : null,
            phoneVerifiedAt: now,
            status: UserStatus.ACTIVE,
          },
          include: {
            tenantMemberships: {
              include: {
                tenant: {
                  select: { id: true, slug: true, name: true, status: true },
                },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        });
      } else if (
        (trimmedFullName &&
          trimmedFullName.length > 0 &&
          !user.fullName) ||
        user.phoneVerifiedAt === null
      ) {
        user = await tx.user.update({
          where: { id: user.id },
          data: {
            phoneVerifiedAt: now,
            ...(trimmedFullName &&
            trimmedFullName.length > 0 &&
            !user.fullName
              ? { fullName: trimmedFullName }
              : {}),
          },
          include: {
            tenantMemberships: {
              include: {
                tenant: {
                  select: { id: true, slug: true, name: true, status: true },
                },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        });
      }

      if (challenge.userId !== user.id) {
        await tx.otpChallenge.update({
          where: { id: challenge.id },
          data: { userId: user.id },
        });
      }

      if (dto.consents && dto.consents.length > 0) {
        for (const item of dto.consents) {
          await tx.consent.create({
            data: {
              userId: user.id,
              scope: item.scope,
              version: item.version,
              granted: item.granted,
              grantedAt: now,
              revokedAt: item.granted ? null : now,
              metadata: {
                source: 'otp_verify',
                ipAddress: meta.ipAddress ?? null,
              },
            },
          });
        }
      }

      const session = await tx.userSession.create({
        data: {
          userId: user.id,
          tokenHash,
          tokenFamilyId,
          expiresAt: sessionExpiresAt,
          userAgent: meta.userAgent ?? null,
          ipAddress: meta.ipAddress ?? null,
        },
      });

      await this.auditService.record(
        {
          actorUserId: user.id,
          action: 'AUTH_OTP_VERIFIED',
          targetType: 'user_session',
          targetId: session.id,
          outcome: 'SUCCESS',
          metadata: {
            purpose,
            consentScopes: (dto.consents ?? []).map((item) => item.scope),
            ipAddress: meta.ipAddress ?? null,
          },
        },
        tx,
      );

      return { status: 'OK' as const, user, session };
    });

    if (txResult.status === 'INVALID_CHALLENGE') {
      throw new UnauthorizedException('OTP challenge is no longer valid');
    }

    if (txResult.status === 'SUSPENDED') {
      throw new UnauthorizedException('User account is suspended');
    }

    const accessToken = await this.signAccessToken(
      txResult.user.id,
      txResult.session.id,
      txResult.user.isPlatformAdmin,
    );

    const memberships: AuthMembershipDto[] =
      txResult.user.tenantMemberships.map((m) => ({
        tenantId: m.tenantId,
        tenantSlug: m.tenant.slug,
        tenantName: m.tenant.name,
        tenantStatus: m.tenant.status,
        role: m.role,
        status: m.status,
      }));

    return {
      accessToken,
      refreshToken,
      expiresIn: this.appConfig.jwtAccessTtl,
      user: {
        id: txResult.user.id,
        phone: txResult.user.phone,
        email: txResult.user.email,
        fullName: txResult.user.fullName,
        isPlatformAdmin: txResult.user.isPlatformAdmin,
        memberships,
      },
    };
  }

  async register(
    dto: RegisterDto,
    meta: AuthRequestMeta = {},
  ): Promise<AuthTokenResponseDto> {
    if (!this.hasRequiredConsents(dto.consents)) {
      throw new BadRequestException(
        'Para crear la cuenta debés aceptar Términos y Privacidad.',
      );
    }

    const email = dto.email.trim().toLowerCase();
    const fullName = dto.fullName?.trim() || null;
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Ya existe una cuenta con ese email.');
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });
    const now = new Date();

    let user: AuthUserWithMemberships;
    try {
      user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email,
            passwordHash,
            fullName,
            customerProfile: {
              create: { displayName: fullName },
            },
          },
        });
        await this.saveConsents(
          tx,
          created.id,
          dto.consents,
          'email_register',
          now,
        );
        return tx.user.findUniqueOrThrow({
          where: { id: created.id },
          include: {
            tenantMemberships: {
              include: {
                tenant: {
                  select: { id: true, slug: true, name: true, status: true },
                },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        });
      });
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Ya existe una cuenta con ese email.');
      }
      throw error;
    }

    await this.auditService.record({
      actorUserId: user.id,
      action: 'AUTH_REGISTER_SUCCESS',
      targetType: 'user',
      targetId: user.id,
      outcome: 'SUCCESS',
      metadata: {
        provider: 'email',
        ipAddress: meta.ipAddress ?? null,
      },
    });

    return this.createSessionForUser(user, meta, 'AUTH_LOGIN_SUCCESS', {
      provider: 'email',
      registration: true,
    });
  }

  async loginWithGoogle(
    dto: GoogleLoginDto,
    meta: AuthRequestMeta = {},
  ): Promise<AuthTokenResponseDto> {
    const clientId = this.appConfig.googleClientId;
    if (!clientId) {
      throw new ServiceUnavailableException(
        'Google OAuth no está configurado en este entorno.',
      );
    }

    let ticket: LoginTicket;
    try {
      const client = new OAuth2Client(clientId);
      ticket = await client.verifyIdToken({
        idToken: dto.credential,
        audience: clientId,
      });
    } catch {
      throw new UnauthorizedException('No pudimos validar la cuenta de Google.');
    }

    const payload = ticket.getPayload();
    if (
      !payload?.sub ||
      !payload.email ||
      payload.email_verified !== true
    ) {
      throw new UnauthorizedException(
        'Google no confirmó un email verificado para esta cuenta.',
      );
    }

    const email = payload.email.trim().toLowerCase();
    const googleId = payload.sub;
    const googleName = payload.name?.trim() || null;
    const now = new Date();
    let isNewUser = false;

    let user = await this.prisma.user.findUnique({
      where: { googleId },
      include: {
        tenantMemberships: {
          include: {
            tenant: {
              select: { id: true, slug: true, name: true, status: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (user) {
      if (user.status !== UserStatus.ACTIVE) {
        throw new UnauthorizedException('La cuenta está suspendida.');
      }
      if (user.emailVerifiedAt === null) {
        user = await this.prisma.user.update({
          where: { id: user.id },
          data: { emailVerifiedAt: now },
          include: {
            tenantMemberships: {
              include: {
                tenant: {
                  select: { id: true, slug: true, name: true, status: true },
                },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        });
      }
    } else {
      const existingByEmail = await this.prisma.user.findUnique({
        where: { email },
        include: {
          tenantMemberships: {
            include: {
              tenant: {
                select: { id: true, slug: true, name: true, status: true },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      if (existingByEmail) {
        if (
          existingByEmail.googleId &&
          existingByEmail.googleId !== googleId
        ) {
          throw new UnauthorizedException(
            'Esa cuenta de Google no coincide con la cuenta existente.',
          );
        }
        if (existingByEmail.status !== UserStatus.ACTIVE) {
          throw new UnauthorizedException('La cuenta está suspendida.');
        }

        user = await this.prisma.user.update({
          where: { id: existingByEmail.id },
          data: {
            googleId,
            emailVerifiedAt: now,
            ...(googleName && !existingByEmail.fullName
              ? { fullName: googleName }
              : {}),
          },
          include: {
            tenantMemberships: {
              include: {
                tenant: {
                  select: { id: true, slug: true, name: true, status: true },
                },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        });
      } else {
        if (!this.hasRequiredConsents(dto.consents ?? [])) {
          throw new BadRequestException(
            'Para crear la cuenta con Google debés aceptar Términos y Privacidad.',
          );
        }

        try {
          user = await this.prisma.$transaction(async (tx) => {
            const created = await tx.user.create({
              data: {
                email,
                googleId,
                fullName: googleName,
                emailVerifiedAt: now,
                customerProfile: {
                  create: {
                    displayName: googleName,
                  },
                },
              },
            });
            await this.saveConsents(
              tx,
              created.id,
              dto.consents,
              'google_register',
              now,
            );
            return tx.user.findUniqueOrThrow({
              where: { id: created.id },
              include: {
                tenantMemberships: {
                  include: {
                    tenant: {
                      select: {
                        id: true,
                        slug: true,
                        name: true,
                        status: true,
                      },
                    },
                  },
                  orderBy: { createdAt: 'asc' },
                },
              },
            });
          });
          isNewUser = true;
        } catch (error: unknown) {
          if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === 'P2002'
          ) {
            throw new ConflictException(
              'Ya existe una cuenta asociada a ese email.',
            );
          }
          throw error;
        }
      }
    }

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('La cuenta no está activa.');
    }

    return this.createSessionForUser(
      user,
      meta,
      isNewUser ? 'AUTH_GOOGLE_REGISTER_SUCCESS' : 'AUTH_GOOGLE_LOGIN_SUCCESS',
      {
        provider: 'google',
      },
    );
  }

  async login(
    dto: LoginDto,
    meta: AuthRequestMeta = {},
  ): Promise<AuthTokenResponseDto> {
    const trimmedIdentifier = dto.identifier.trim();
    const isEmail = trimmedIdentifier.includes('@');

    let user = null;
    if (isEmail) {
      user = await this.prisma.user.findUnique({
        where: { email: trimmedIdentifier.toLowerCase() },
        include: {
          tenantMemberships: {
            include: {
              tenant: {
                select: { id: true, slug: true, name: true, status: true },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
    } else {
      const { normalized, valid } =
        normalizeAndValidatePhone(trimmedIdentifier);
      if (valid) {
        user = await this.prisma.user.findUnique({
          where: { phone: normalized },
          include: {
            tenantMemberships: {
              include: {
                tenant: {
                  select: { id: true, slug: true, name: true, status: true },
                },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        });
      }
    }

    const hashToVerify =
      user?.passwordHash ?? (await this.getDummyArgon2Hash());
    const passwordMatches = await this.safeArgon2Verify(
      hashToVerify,
      dto.password,
    );

    if (
      !user ||
      !user.passwordHash ||
      !passwordMatches ||
      user.status !== UserStatus.ACTIVE
    ) {
      await this.auditService.record({
        actorUserId: user?.id ?? null,
        action: 'AUTH_LOGIN_FAILED',
        targetType: user ? 'user' : null,
        targetId: user?.id ?? null,
        outcome: 'FAILURE',
        metadata: {
          identifierType: isEmail ? 'email' : 'phone',
          reason:
            user && user.status !== UserStatus.ACTIVE
              ? 'account_suspended'
              : 'invalid_credentials',
          ipAddress: meta.ipAddress ?? null,
        },
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    const now = new Date();
    const refreshToken = this.generateRefreshToken();
    const tokenHash = this.hashRefreshToken(refreshToken);
    const tokenFamilyId = randomUUID();
    const sessionExpiresAt = new Date(
      now.getTime() + this.appConfig.jwtRefreshTtlMs,
    );

    const session = await this.prisma.userSession.create({
      data: {
        userId: user.id,
        tokenHash,
        tokenFamilyId,
        expiresAt: sessionExpiresAt,
        userAgent: meta.userAgent ?? null,
        ipAddress: meta.ipAddress ?? null,
      },
    });

    await this.auditService.record({
      actorUserId: user.id,
      action: 'AUTH_LOGIN_SUCCESS',
      targetType: 'user_session',
      targetId: session.id,
      outcome: 'SUCCESS',
      metadata: {
        identifierType: isEmail ? 'email' : 'phone',
        ipAddress: meta.ipAddress ?? null,
      },
    });

    const accessToken = await this.signAccessToken(
      user.id,
      session.id,
      user.isPlatformAdmin,
    );

    const memberships: AuthMembershipDto[] = user.tenantMemberships.map(
      (m) => ({
        tenantId: m.tenantId,
        tenantSlug: m.tenant.slug,
        tenantName: m.tenant.name,
        tenantStatus: m.tenant.status,
        role: m.role,
        status: m.status,
      }),
    );

    return {
      accessToken,
      refreshToken,
      expiresIn: this.appConfig.jwtAccessTtl,
      user: {
        id: user.id,
        phone: user.phone,
        email: user.email,
        fullName: user.fullName,
        isPlatformAdmin: user.isPlatformAdmin,
        memberships,
      },
    };
  }

  async refresh(
    dto: RefreshDto,
    meta: AuthRequestMeta = {},
  ): Promise<RefreshResponseDto> {
    const tokenHash = this.hashRefreshToken(dto.refreshToken);
    const now = new Date();

    const existingSession = await this.prisma.userSession.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            status: true,
            isPlatformAdmin: true,
          },
        },
      },
    });

    if (!existingSession) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (
      existingSession.revokedAt !== null ||
      existingSession.replacedBySessionId !== null
    ) {
      await this.prisma.userSession.updateMany({
        where: {
          tokenFamilyId: existingSession.tokenFamilyId,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      await this.auditService.record({
        actorUserId: existingSession.userId,
        action: 'AUTH_REFRESH_REUSE_DETECTED',
        targetType: 'user_session_family',
        targetId: existingSession.tokenFamilyId,
        outcome: 'REVOKED_FAMILY',
        metadata: {
          sessionId: existingSession.id,
          ipAddress: meta.ipAddress ?? null,
        },
      });

      throw new UnauthorizedException(
        'Refresh token reuse detected; session family revoked',
      );
    }

    if (
      existingSession.expiresAt <= now ||
      existingSession.user.status !== UserStatus.ACTIVE
    ) {
      await this.prisma.userSession.updateMany({
        where: {
          id: existingSession.id,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      await this.auditService.record({
        actorUserId: existingSession.userId,
        action: 'AUTH_REFRESH_REJECTED',
        targetType: 'user_session',
        targetId: existingSession.id,
        outcome: 'FAILURE',
        metadata: {
          reason:
            existingSession.user.status !== UserStatus.ACTIVE
              ? 'account_suspended'
              : 'expired',
          ipAddress: meta.ipAddress ?? null,
        },
      });

      throw new UnauthorizedException('Refresh token expired or inactive');
    }

    const newRefreshToken = this.generateRefreshToken();
    const newTokenHash = this.hashRefreshToken(newRefreshToken);
    const newSessionExpiresAt = new Date(
      now.getTime() + this.appConfig.jwtRefreshTtlMs,
    );

    let rotatedSessionId: string;
    try {
      const rotated = await this.prisma.$transaction(async (tx) => {
        const newSession = await tx.userSession.create({
          data: {
            userId: existingSession.userId,
            tokenHash: newTokenHash,
            tokenFamilyId: existingSession.tokenFamilyId,
            expiresAt: newSessionExpiresAt,
            userAgent: meta.userAgent ?? existingSession.userAgent ?? null,
            ipAddress: meta.ipAddress ?? existingSession.ipAddress ?? null,
          },
        });

        const updated = await tx.userSession.updateMany({
          where: {
            id: existingSession.id,
            revokedAt: null,
            replacedBySessionId: null,
          },
          data: {
            revokedAt: now,
            replacedBySessionId: newSession.id,
          },
        });

        if (updated.count !== 1) {
          throw new RefreshRaceError();
        }

        await this.auditService.record(
          {
            actorUserId: existingSession.userId,
            action: 'AUTH_REFRESH_ROTATED',
            targetType: 'user_session',
            targetId: newSession.id,
            outcome: 'SUCCESS',
            metadata: {
              previousSessionId: existingSession.id,
              ipAddress: meta.ipAddress ?? null,
            },
          },
          tx,
        );

        return newSession;
      });
      rotatedSessionId = rotated.id;
    } catch (error: unknown) {
      if (error instanceof RefreshRaceError) {
        await this.prisma.userSession.updateMany({
          where: {
            tokenFamilyId: existingSession.tokenFamilyId,
            revokedAt: null,
          },
          data: { revokedAt: now },
        });

        await this.auditService.record({
          actorUserId: existingSession.userId,
          action: 'AUTH_REFRESH_REUSE_DETECTED',
          targetType: 'user_session_family',
          targetId: existingSession.tokenFamilyId,
          outcome: 'REVOKED_FAMILY',
          metadata: {
            sessionId: existingSession.id,
            reason: 'concurrent_rotation',
            ipAddress: meta.ipAddress ?? null,
          },
        });

        throw new UnauthorizedException(
          'Refresh token reuse detected; session family revoked',
        );
      }
      throw error;
    }

    const accessToken = await this.signAccessToken(
      existingSession.user.id,
      rotatedSessionId,
      existingSession.user.isPlatformAdmin,
    );

    return {
      accessToken,
      refreshToken: newRefreshToken,
      expiresIn: this.appConfig.jwtAccessTtl,
    };
  }

  async logout(
    user: AuthenticatedUser,
    dto: LogoutDto,
    meta: AuthRequestMeta = {},
  ): Promise<LogoutResponseDto> {
    const now = new Date();

    if (dto.allSessions === true) {
      await this.prisma.userSession.updateMany({
        where: {
          userId: user.id,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      await this.auditService.record({
        actorUserId: user.id,
        action: 'AUTH_LOGOUT_ALL',
        targetType: 'user',
        targetId: user.id,
        outcome: 'SUCCESS',
        metadata: {
          allSessions: true,
          ipAddress: meta.ipAddress ?? null,
        },
      });

      return { revoked: true };
    }

    if (dto.refreshToken) {
      const tokenHash = this.hashRefreshToken(dto.refreshToken);
      const targetSession = await this.prisma.userSession.findUnique({
        where: { tokenHash },
        select: { id: true, userId: true, tokenFamilyId: true },
      });

      if (targetSession && targetSession.userId === user.id) {
        await this.prisma.userSession.updateMany({
          where: {
            tokenFamilyId: targetSession.tokenFamilyId,
            userId: user.id,
            revokedAt: null,
          },
          data: { revokedAt: now },
        });

        await this.auditService.record({
          actorUserId: user.id,
          action: 'AUTH_LOGOUT_SESSION',
          targetType: 'user_session',
          targetId: targetSession.id,
          outcome: 'SUCCESS',
          metadata: {
            allSessions: false,
            ipAddress: meta.ipAddress ?? null,
          },
        });
      }

      return { revoked: true };
    }

    await this.prisma.userSession.updateMany({
      where: {
        id: user.sessionId,
        userId: user.id,
        revokedAt: null,
      },
      data: { revokedAt: now },
    });

    await this.auditService.record({
      actorUserId: user.id,
      action: 'AUTH_LOGOUT_CURRENT',
      targetType: 'user_session',
      targetId: user.sessionId,
      outcome: 'SUCCESS',
      metadata: {
        allSessions: false,
        ipAddress: meta.ipAddress ?? null,
      },
    });

    return { revoked: true };
  }

  async getMe(userId: string): Promise<MeResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        tenantMemberships: {
          include: {
            tenant: {
              select: {
                id: true,
                slug: true,
                name: true,
                status: true,
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('User account is inactive or missing');
    }

    return {
      user: {
        id: user.id,
        phone: user.phone,
        email: user.email,
        fullName: user.fullName,
        isPlatformAdmin: user.isPlatformAdmin,
        status: user.status,
      },
      memberships: user.tenantMemberships.map((m) => ({
        tenantId: m.tenantId,
        tenantSlug: m.tenant.slug,
        tenantName: m.tenant.name,
        tenantStatus: m.tenant.status,
        role: m.role,
        status: m.status,
      })),
    };
  }

  private hasRequiredConsents(consents: ConsentInput[]): boolean {
    const grants = new Map(
      consents.map((consent) => [consent.scope, consent.granted]),
    );
    return grants.get('TERMS') === true && grants.get('PRIVACY') === true;
  }

  private async saveConsents(
    tx: Prisma.TransactionClient,
    userId: string,
    consents: ConsentInput[] | undefined,
    source: string,
    now: Date,
  ): Promise<void> {
    if (!consents || consents.length === 0) return;

    for (const consent of consents) {
      const existing = await tx.consent.findFirst({
        where: {
          userId,
          scope: consent.scope,
          version: consent.version,
        },
        select: { id: true },
      });

      if (existing) {
        await tx.consent.update({
          where: { id: existing.id },
          data: {
            granted: consent.granted,
            grantedAt: now,
            revokedAt: consent.granted ? null : now,
            metadata: { source },
          },
        });
        continue;
      }

      await tx.consent.create({
        data: {
          userId,
          scope: consent.scope,
          version: consent.version,
          granted: consent.granted,
          grantedAt: now,
          revokedAt: consent.granted ? null : now,
          metadata: { source },
        },
      });
    }
  }

  private async createSessionForUser(
    user: AuthUserWithMemberships,
    meta: AuthRequestMeta,
    action: string,
    metadata: Prisma.InputJsonObject = {},
  ): Promise<AuthTokenResponseDto> {
    const now = new Date();
    const refreshToken = this.generateRefreshToken();
    const tokenHash = this.hashRefreshToken(refreshToken);
    const tokenFamilyId = randomUUID();
    const sessionExpiresAt = new Date(
      now.getTime() + this.appConfig.jwtRefreshTtlMs,
    );

    const session = await this.prisma.userSession.create({
      data: {
        userId: user.id,
        tokenHash,
        tokenFamilyId,
        expiresAt: sessionExpiresAt,
        userAgent: meta.userAgent ?? null,
        ipAddress: meta.ipAddress ?? null,
      },
    });

    await this.auditService.record({
      actorUserId: user.id,
      action,
      targetType: 'user_session',
      targetId: session.id,
      outcome: 'SUCCESS',
      metadata: {
        ...metadata,
        ipAddress: meta.ipAddress ?? null,
      },
    });

    const accessToken = await this.signAccessToken(
      user.id,
      session.id,
      user.isPlatformAdmin,
    );

    const memberships: AuthMembershipDto[] = user.tenantMemberships.map(
      (membership) => ({
        tenantId: membership.tenantId,
        tenantSlug: membership.tenant.slug,
        tenantName: membership.tenant.name,
        tenantStatus: membership.tenant.status,
        role: membership.role,
        status: membership.status,
      }),
    );

    return {
      accessToken,
      refreshToken,
      expiresIn: this.appConfig.jwtAccessTtl,
      user: {
        id: user.id,
        phone: user.phone,
        email: user.email,
        fullName: user.fullName,
        isPlatformAdmin: user.isPlatformAdmin,
        memberships,
      },
    };
  }

  private generateOtpCode(): string {
    return randomInt(0, 1_000_000).toString().padStart(6, '0');
  }

  private hashOtpCode(phone: string, purpose: OtpPurpose, code: string): string {
    return createHmac('sha256', this.appConfig.jwtRefreshSecret)
      .update(`${phone}:${purpose}:${code}`)
      .digest('hex');
  }

  private generateRefreshToken(): string {
    return randomBytes(32).toString('base64url');
  }

  private hashRefreshToken(refreshToken: string): string {
    return createHash('sha256').update(refreshToken).digest('hex');
  }

  private timingSafeHexEqual(leftHex: string, rightHex: string): boolean {
    if (leftHex.length !== rightHex.length) {
      return false;
    }
    const left = Buffer.from(leftHex, 'hex');
    const right = Buffer.from(rightHex, 'hex');
    if (left.length !== right.length) {
      return false;
    }
    return timingSafeEqual(left, right);
  }

  private signAccessToken(
    userId: string,
    sessionId: string,
    isPlatformAdmin: boolean,
  ): Promise<string> {
    const payload: AccessTokenPayload = {
      sub: userId,
      sid: sessionId,
      jti: randomUUID(),
      isPlatformAdmin,
    };
    return this.jwtService.signAsync(payload, {
      secret: this.appConfig.jwtAccessSecret,
      expiresIn: this.appConfig.jwtAccessTtlSeconds,
    });
  }

  private getDummyArgon2Hash(): Promise<string> {
    if (!this.dummyArgon2HashPromise) {
      this.dummyArgon2HashPromise = argon2.hash(
        randomBytes(32).toString('hex'),
        { type: argon2.argon2id },
      );
    }
    return this.dummyArgon2HashPromise;
  }

  private async safeArgon2Verify(
    hash: string,
    plainPassword: string,
  ): Promise<boolean> {
    try {
      return await argon2.verify(hash, plainPassword);
    } catch {
      return false;
    }
  }
}
