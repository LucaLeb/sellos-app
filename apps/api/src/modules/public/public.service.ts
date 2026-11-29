import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AdCampaignStatus,
  AdPlacement,
  Prisma,
  PromotionStatus,
  TenantStatus,
} from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import type {
  ListPublicMerchantsQueryDto,
  ListPublicPromotionsQueryDto,
  PublicBranchDto,
  PublicCategoryDto,
  PublicMerchantDetailDto,
  PublicMerchantListItemDto,
  PublicMerchantListResponseDto,
  PublicPromotionDto,
  PublicPromotionListResponseDto,
} from './dto/public.dto';

interface CampaignRef {
  id: string;
  tenantId: string;
  placement: AdPlacement;
}

interface CategoryRef {
  id: string;
  slug: string;
  name: string;
}

interface MerchantListItemRecord {
  id: string;
  name: string;
  slug: string;
  profile: {
    description: string | null;
    addressLine: string | null;
    city: string | null;
    logoUrl: string | null;
    coverUrl: string | null;
    publicPhone: string | null;
    category: CategoryRef | null;
  } | null;
  branches: Array<{
    id: string;
    name: string;
    addressLine: string;
    city: string | null;
    isPrimary: boolean;
  }>;
}

interface PromotionRecord {
  id: string;
  tenantId: string;
  name: string;
  description: string | null;
  type: string;
  code: string | null;
  value: Prisma.Decimal | null;
  startsAt: Date | null;
  endsAt: Date | null;
  minPurchaseAmount: Prisma.Decimal | null;
  conditions: string | null;
}

@Injectable()
export class PublicService {
  constructor(private readonly prisma: PrismaService) {}

  async listCategories(): Promise<PublicCategoryDto[]> {
    const categories = await this.prisma.tenantCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: {
          select: {
            profiles: { where: { tenant: { status: TenantStatus.ACTIVE } } },
          },
        },
      },
    });
    return categories.map((category) => ({
      id: category.id,
      slug: category.slug,
      name: category.name,
      sortOrder: category.sortOrder,
      merchantCount: category._count.profiles,
    }));
  }

  async listMerchants(
    query: ListPublicMerchantsQueryDto,
  ): Promise<PublicMerchantListResponseDto> {
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 20, 50);
    const search = query.search?.trim();
    const now = new Date();

    const where: Prisma.TenantWhereInput = {
      status: TenantStatus.ACTIVE,
      profile: query.category
        ? { is: { category: { slug: query.category } } }
        : { isNot: null },
    };
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { slug: { contains: search } },
        {
          profile: {
            is: {
              OR: [
                { description: { contains: search } },
                { addressLine: { contains: search } },
                { city: { contains: search } },
              ],
            },
          },
        },
      ];
    }

    const [total, tenants] = await this.prisma.$transaction([
      this.prisma.tenant.count({ where }),
      this.prisma.tenant.findMany({
        where,
        include: {
          profile: { include: { category: true } },
          branches: {
            where: { status: 'ACTIVE' },
            select: {
              id: true,
              name: true,
              addressLine: true,
              city: true,
              isPrimary: true,
            },
            orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
          },
        },
        orderBy: { name: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const campaignMap = await this.findCampaignMap(
      tenants.map((tenant) => tenant.id),
      [AdPlacement.HOME, AdPlacement.EXPLORE],
      now,
    );
    await this.trackImpressions([...campaignMap.values()].map((c) => c.id));

    const items = tenants
      .map((tenant) =>
        this.mapListItem(tenant, campaignMap.get(tenant.id) ?? null),
      )
      .sort(
        (a, b) =>
          Number(b.sponsored) - Number(a.sponsored) ||
          a.name.localeCompare(b.name, 'es'),
      );

    return { items, total, page, pageSize };
  }

  async getMerchantBySlug(slug: string): Promise<PublicMerchantDetailDto> {
    const now = new Date();
    const tenant = await this.prisma.tenant.findFirst({
      where: {
        slug,
        status: TenantStatus.ACTIVE,
        profile: { isNot: null },
      },
      include: {
        profile: { include: { category: true } },
        branches: {
          where: { status: 'ACTIVE' },
          include: { businessHours: { orderBy: { dayOfWeek: 'asc' } } },
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
        },
        promotions: {
          where: {
            status: PromotionStatus.ACTIVE,
            AND: this.promotionWindowConditions(now),
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!tenant) {
      throw new NotFoundException('Comercio no encontrado');
    }

    const [homeCampaigns, promotionCampaigns] = await Promise.all([
      this.findCampaignMap(
        [tenant.id],
        [AdPlacement.HOME, AdPlacement.EXPLORE],
        now,
      ),
      this.findCampaignMap([tenant.id], [AdPlacement.PROMOTIONS], now),
    ]);
    const campaign = homeCampaigns.get(tenant.id) ?? null;
    const promotionCampaign = promotionCampaigns.get(tenant.id) ?? null;
    await this.trackImpressions(
      [campaign?.id, promotionCampaign?.id].filter(
        (id): id is string => typeof id === 'string',
      ),
    );

    const listItem = this.mapListItem(
      {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        profile: tenant.profile,
        branches: tenant.branches,
      },
      campaign,
    );

    const branches: PublicBranchDto[] = tenant.branches.map((branch) => ({
      id: branch.id,
      name: branch.name,
      addressLine: branch.addressLine,
      city: branch.city,
      province: branch.province,
      phone: branch.phone,
      isPrimary: branch.isPrimary,
      businessHours: branch.businessHours.map((hour) => ({
        dayOfWeek: hour.dayOfWeek,
        opensAtMinutes: hour.opensAtMinutes,
        closesAtMinutes: hour.closesAtMinutes,
        isClosed: hour.isClosed,
      })),
    }));

    const promotions = tenant.promotions.map((promotion) =>
      this.mapPromotion(
        promotion,
        tenant,
        tenant.profile?.category ?? null,
        promotionCampaign,
      ),
    );

    return {
      ...listItem,
      whatsapp: tenant.profile?.whatsapp ?? null,
      website: tenant.profile?.website ?? null,
      province: tenant.profile?.province ?? null,
      branches,
      promotions,
    };
  }

  async listPublicPromotions(
    query: ListPublicPromotionsQueryDto,
  ): Promise<PublicPromotionListResponseDto> {
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 20, 50);
    const search = query.search?.trim();
    const now = new Date();

    const where: Prisma.PromotionWhereInput = {
      status: PromotionStatus.ACTIVE,
      tenant: {
        status: TenantStatus.ACTIVE,
        ...(query.category
          ? { profile: { is: { category: { slug: query.category } } } }
          : {}),
      },
      AND: this.promotionWindowConditions(now),
    };
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { code: { contains: search } },
        { description: { contains: search } },
        { tenant: { name: { contains: search } } },
      ];
    }

    const [total, promotions] = await this.prisma.$transaction([
      this.prisma.promotion.count({ where }),
      this.prisma.promotion.findMany({
        where,
        include: {
          tenant: {
            select: {
              id: true,
              name: true,
              slug: true,
              profile: { include: { category: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const campaignMap = await this.findCampaignMap(
      promotions.map((promotion) => promotion.tenantId),
      [AdPlacement.PROMOTIONS],
      now,
    );
    await this.trackImpressions([...campaignMap.values()].map((c) => c.id));

    return {
      items: promotions.map((promotion) =>
        this.mapPromotion(
          promotion,
          promotion.tenant,
          promotion.tenant.profile?.category ?? null,
          campaignMap.get(promotion.tenantId) ?? null,
        ),
      ),
      total,
      page,
      pageSize,
    };
  }

  async trackClick(campaignId: string): Promise<{ tracked: boolean }> {
    const now = new Date();
    const campaign = await this.prisma.adCampaign.findFirst({
      where: {
        id: campaignId,
        status: AdCampaignStatus.ACTIVE,
        AND: this.windowConditions(now),
      },
      select: { id: true },
    });
    if (!campaign) {
      throw new NotFoundException('Campaña no encontrada o inactiva');
    }
    await this.prisma.adCampaign.update({
      where: { id: campaignId },
      data: { clicks: { increment: 1 } },
    });
    return { tracked: true };
  }

  private windowConditions(now: Date): Prisma.AdCampaignWhereInput[] {
    return [
      { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
      { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
    ];
  }

  private promotionWindowConditions(now: Date): Prisma.PromotionWhereInput[] {
    return [
      { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
      { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
    ];
  }

  private async findCampaignMap(
    tenantIds: string[],
    placements: AdPlacement[],
    now: Date,
  ): Promise<Map<string, CampaignRef>> {
    if (tenantIds.length === 0) return new Map();
    const campaigns = await this.prisma.adCampaign.findMany({
      where: {
        tenantId: { in: tenantIds },
        status: AdCampaignStatus.ACTIVE,
        placement: { in: placements },
        AND: this.windowConditions(now),
      },
      select: { id: true, tenantId: true, placement: true },
      orderBy: { createdAt: 'desc' },
    });
    const map = new Map<string, CampaignRef>();
    for (const campaign of campaigns) {
      if (!map.has(campaign.tenantId)) {
        map.set(campaign.tenantId, campaign);
      }
    }
    return map;
  }

  private async trackImpressions(campaignIds: string[]): Promise<void> {
    if (campaignIds.length === 0) return;
    await this.prisma.adCampaign.updateMany({
      where: { id: { in: campaignIds } },
      data: { impressions: { increment: 1 } },
    });
  }

  private mapListItem(
    tenant: MerchantListItemRecord,
    campaign: CampaignRef | null,
  ): PublicMerchantListItemDto {
    const primary =
      tenant.branches.find((branch) => branch.isPrimary) ??
      tenant.branches[0] ??
      null;
    const category = tenant.profile?.category ?? null;
    return {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      description: tenant.profile?.description ?? null,
      category: category
        ? { id: category.id, slug: category.slug, name: category.name }
        : null,
      city: tenant.profile?.city ?? null,
      addressLine: tenant.profile?.addressLine ?? null,
      logoUrl: tenant.profile?.logoUrl ?? null,
      coverUrl: tenant.profile?.coverUrl ?? null,
      publicPhone: tenant.profile?.publicPhone ?? null,
      branchCount: tenant.branches.length,
      primaryBranch: primary
        ? {
            id: primary.id,
            name: primary.name,
            addressLine: primary.addressLine,
            city: primary.city,
          }
        : null,
      sponsored: campaign !== null,
      sponsoredCampaignId: campaign?.id ?? null,
    };
  }

  private mapPromotion(
    promotion: PromotionRecord,
    tenant: { id: string; name: string; slug: string },
    category: CategoryRef | null,
    campaign: CampaignRef | null,
  ): PublicPromotionDto {
    return {
      id: promotion.id,
      tenantId: promotion.tenantId,
      tenantName: tenant.name,
      tenantSlug: tenant.slug,
      category: category
        ? { id: category.id, slug: category.slug, name: category.name }
        : null,
      name: promotion.name,
      description: promotion.description,
      type: promotion.type,
      code: promotion.code,
      value: promotion.value !== null ? Number(promotion.value) : null,
      startsAt: promotion.startsAt?.toISOString() ?? null,
      endsAt: promotion.endsAt?.toISOString() ?? null,
      minPurchaseAmount:
        promotion.minPurchaseAmount !== null
          ? Number(promotion.minPurchaseAmount)
          : null,
      conditions: promotion.conditions,
      sponsored: campaign !== null,
      sponsoredCampaignId: campaign?.id ?? null,
    };
  }
}
