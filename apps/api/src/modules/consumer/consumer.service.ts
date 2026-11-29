import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { UserStatus } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import type {
  ConsumerProfileResponseDto,
  UpdateConsumerProfileDto,
} from './dto/consumer-profile.dto';

function cleanOptional(value: string | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function parseBirthDate(value: string): Date {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException('La fecha de nacimiento no es válida');
  }
  const today = new Date();
  if (parsed.getTime() > today.getTime()) {
    throw new BadRequestException('La fecha de nacimiento no puede ser futura');
  }
  if (parsed.getUTCFullYear() < 1900) {
    throw new BadRequestException('La fecha de nacimiento no es válida');
  }
  return parsed;
}

@Injectable()
export class ConsumerService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string): Promise<ConsumerProfileResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        phone: true,
        email: true,
        fullName: true,
        status: true,
        phoneVerifiedAt: true,
        customerProfile: true,
      },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('La cuenta no está activa');
    }

    return this.mapProfile(user);
  }

  async updateProfile(
    userId: string,
    dto: UpdateConsumerProfileDto,
  ): Promise<ConsumerProfileResponseDto> {
    const birthDate =
      dto.birthDate !== undefined ? parseBirthDate(dto.birthDate) : undefined;

    const profileData: {
      displayName?: string | null;
      birthDate?: Date | null;
      city?: string | null;
    } = {};
    if (dto.displayName !== undefined) {
      profileData.displayName = cleanOptional(dto.displayName);
    }
    if (birthDate !== undefined) {
      profileData.birthDate = birthDate;
    }
    if (dto.city !== undefined) {
      profileData.city = cleanOptional(dto.city);
    }

    await this.prisma.$transaction(async (tx) => {
      if (dto.fullName !== undefined) {
        await tx.user.update({
          where: { id: userId },
          data: { fullName: dto.fullName.trim() },
        });
      }

      await tx.customerProfile.upsert({
        where: { userId },
        create: { userId, ...profileData },
        update: profileData,
      });
    });

    return this.getProfile(userId);
  }

  private mapProfile(user: {
    id: string;
    phone: string | null;
    email: string | null;
    fullName: string | null;
    status: UserStatus;
    phoneVerifiedAt: Date | null;
    customerProfile: {
      id: string;
      displayName: string | null;
      birthDate: Date | null;
      city: string | null;
      createdAt: Date;
      updatedAt: Date;
    } | null;
  }): ConsumerProfileResponseDto {
    return {
      user: {
        id: user.id,
        phone: user.phone,
        email: user.email,
        fullName: user.fullName,
        phoneVerified: user.phoneVerifiedAt !== null,
        phoneVerifiedAt: user.phoneVerifiedAt?.toISOString() ?? null,
        status: user.status,
      },
      profile: user.customerProfile
        ? {
            id: user.customerProfile.id,
            displayName: user.customerProfile.displayName,
            birthDate: user.customerProfile.birthDate
              ? user.customerProfile.birthDate.toISOString().slice(0, 10)
              : null,
            city: user.customerProfile.city,
            createdAt: user.customerProfile.createdAt.toISOString(),
            updatedAt: user.customerProfile.updatedAt.toISOString(),
          }
        : null,
    };
  }
}
