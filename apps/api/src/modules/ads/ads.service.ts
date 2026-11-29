import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AdCampaignStatus, AdPlacement, Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import { AuditService } from '../auth/audit.service';
import type {
  AdCampaignDto,
  CreateAdCampaignDto,
  UpdateAdCampaignDto,
} from './dto/ad-campaign.dto';

interface CampaignRecord {
  id: string;
  tenantId: string;
  name: string;
  placement: AdPlacement;
  status: AdCampaignStatus;
  startsAt: Date | null;
  endsAt: Date | null;
  impressions: number;
  clicks: number;
  createdAt: Date;
}

function validateWindow(startsAt?: Date | null, endsAt?: Date | null): void {
  if (startsAt && endsAt && endsAt <= startsAt) {
    throw new BadRequestException('endsAt debe ser posterior a startsAt');
  }
}

@Injectable()
export class AdsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listAll(): Promise<AdCampaignDto[]> {
    const campaigns = await this.prisma.adCampaign.findMany({
      include: { tenant: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return campaigns.map((campaign) =>
      this.mapCampaign(campaign, campaign.tenant.name),
    );
  }

  async listForTenant(tenantId: string): Promise<AdCampaignDto[]> {
    const campaigns = await this.prisma.adCampaign.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return campaigns.map((campaign) => this.mapCampaign(campaign));
  }

  async create(
    actorUserId: string,
    dto: CreateAdCampaignDto,
  ): Promise<AdCampaignDto> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: dto.tenantId },
      select: { id: true, name: true },
    });
    if (!tenant) throw new NotFoundException('Comercio no encontrado');

    const startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
    validateWindow(startsAt, endsAt);

    const campaign = await this.prisma.$transaction(async (tx) => {
      const created = await tx.adCampaign.create({
        data: {
          tenantId: dto.tenantId,
          name: dto.name.trim(),
          placement: dto.placement,
          status: dto.status ?? AdCampaignStatus.ACTIVE,
          startsAt,
          endsAt,
        },
      });
      await this.auditService.record(
        {
          actorUserId,
          tenantId: dto.tenantId,
          action: 'AD_CAMPAIGN_CREATED',
          targetType: 'ad_campaign',
          targetId: created.id,
          outcome: 'SUCCESS',
          metadata: { placement: created.placement },
        },
        tx,
      );
      return created;
    });

    return this.mapCampaign(campaign, tenant.name);
  }

  async update(
    actorUserId: string,
    campaignId: string,
    dto: UpdateAdCampaignDto,
  ): Promise<AdCampaignDto> {
    const current = await this.prisma.adCampaign.findUnique({
      where: { id: campaignId },
      include: { tenant: { select: { name: true } } },
    });
    if (!current) throw new NotFoundException('Campaña no encontrada');

    const startsAt =
      dto.startsAt !== undefined
        ? dto.startsAt
          ? new Date(dto.startsAt)
          : null
        : current.startsAt;
    const endsAt =
      dto.endsAt !== undefined
        ? dto.endsAt
          ? new Date(dto.endsAt)
          : null
        : current.endsAt;
    validateWindow(startsAt, endsAt);

    const data: Prisma.AdCampaignUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.placement !== undefined) data.placement = dto.placement;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.startsAt !== undefined) data.startsAt = startsAt;
    if (dto.endsAt !== undefined) data.endsAt = endsAt;

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.adCampaign.update({
        where: { id: campaignId },
        data,
      });
      await this.auditService.record(
        {
          actorUserId,
          tenantId: result.tenantId,
          action: 'AD_CAMPAIGN_UPDATED',
          targetType: 'ad_campaign',
          targetId: campaignId,
          outcome: 'SUCCESS',
          metadata: { fields: Object.keys(data) },
        },
        tx,
      );
      return result;
    });

    return this.mapCampaign(updated, current.tenant.name);
  }

  private mapCampaign(
    campaign: CampaignRecord,
    tenantName?: string,
  ): AdCampaignDto {
    return {
      id: campaign.id,
      tenantId: campaign.tenantId,
      ...(tenantName ? { tenantName } : {}),
      name: campaign.name,
      placement: campaign.placement,
      status: campaign.status,
      startsAt: campaign.startsAt?.toISOString() ?? null,
      endsAt: campaign.endsAt?.toISOString() ?? null,
      impressions: campaign.impressions,
      clicks: campaign.clicks,
      createdAt: campaign.createdAt.toISOString(),
    };
  }
}
