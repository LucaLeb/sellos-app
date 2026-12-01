import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import {
  AdCampaignStatus,
  AdPlacement,
  BranchStatus,
  ConsentScope,
  LoyaltyProgramStatus,
  LoyaltyProgramType,
  LoyaltyTransactionSource,
  LoyaltyTransactionType,
  PrismaClient,
  PromotionStatus,
  PromotionType,
  RewardStatus,
  TenantMemberStatus,
  TenantRole,
  TenantStatus,
  UserStatus,
} from '@prisma/client';
import * as argon2 from 'argon2';

function loadEnv(): void {
  if (process.env.DATABASE_URL) return;

  const candidates = [
    resolve(process.cwd(), '.env'),
    resolve(process.cwd(), '..', '..', '.env'),
    resolve(__dirname, '..', '..', '..', '.env'),
  ];

  for (const candidate of candidates) {
    try {
      const parsed = parseEnv(readFileSync(candidate, 'utf8'));
      for (const [key, value] of Object.entries(parsed)) {
        if (process.env[key] === undefined && value !== undefined) {
          process.env[key] = value;
        }
      }
      return;
    } catch {
      continue;
    }
  }
}

loadEnv();

if (
  process.env.NODE_ENV === 'production' &&
  process.env.SEED_ALLOW_PRODUCTION !== 'true'
) {
  throw new Error(
    'El seed está bloqueado en producción. Usá SEED_ALLOW_PRODUCTION=true solo si estás seguro.',
  );
}

const prisma = new PrismaClient();

function seedId(value: number): string {
  return `9e000000-0000-4000-8000-${String(value).padStart(12, '0')}`;
}

type MerchantSeed = {
  slug: string;
  name: string;
  categorySlug: string;
  description: string;
  addressLine: string;
  phone: string;
  ownerName: string;
  ownerEmail: string;
  programName: string;
  programDescription: string;
  stampsRequired: number;
  rewards: Array<{ name: string; description: string; costStamps: number }>;
  tiers: Array<{ name: string; minStamps: number; benefits: string }>;
  promotions: Array<{
    code: string;
    name: string;
    description: string;
    type: PromotionType;
    value?: number;
    minPurchaseAmount?: number;
    conditions?: string;
  }>;
  adPlacements: AdPlacement[];
};

const categories = [
  { slug: 'gastronomia', name: 'Gastronomía', sortOrder: 10 },
  { slug: 'belleza', name: 'Belleza y estética', sortOrder: 20 },
  { slug: 'indumentaria', name: 'Indumentaria', sortOrder: 30 },
  { slug: 'servicios', name: 'Servicios locales', sortOrder: 40 },
  { slug: 'salud', name: 'Salud y bienestar', sortOrder: 50 },
  { slug: 'mascotas', name: 'Mascotas', sortOrder: 60 },
];

const merchants: MerchantSeed[] = [
  {
    slug: 'cafe-del-puerto',
    name: 'Café del Puerto',
    categorySlug: 'gastronomia',
    description:
      'Cafetería de especialidad, pastelería artesanal y desayunos frente al puerto de Caleta Olivia.',
    addressLine: 'Av. San Martín 1240',
    phone: '+5492974001001',
    ownerName: 'Martín Alvarez',
    ownerEmail: 'dueno.cafedelpuerto@kravix.test',
    programName: 'Club del Café',
    programDescription: 'Sumá sellos con cada visita y canjeá tu próxima merienda.',
    stampsRequired: 8,
    rewards: [
      { name: 'Café de especialidad gratis', description: 'Válido para cualquier café de la carta.', costStamps: 8 },
      { name: 'Porción de torta', description: 'Una porción individual a elección.', costStamps: 6 },
    ],
    tiers: [
      { name: 'Visitante', minStamps: 0, benefits: 'Acceso a promociones del mes.' },
      { name: 'Amigo del Puerto', minStamps: 16, benefits: 'Prioridad en eventos y degustaciones.' },
    ],
    promotions: [
      {
        code: 'CAFE15',
        name: '15% en tu primera visita',
        description: 'Presentá este cupón en mostrador y disfrutá tu primer café.',
        type: PromotionType.PERCENTAGE,
        value: 15,
        conditions: 'Válido de lunes a viernes hasta las 12:00.',
      },
      {
        code: 'CAFE2X1',
        name: '2x1 en cafés',
        description: 'Dos cafés de especialidad por el precio de uno.',
        type: PromotionType.TWO_FOR_ONE,
        conditions: 'Mismo tamaño y variedad. No acumulable.',
      },
    ],
    adPlacements: [AdPlacement.HOME, AdPlacement.PROMOTIONS],
  },
  {
    slug: 'panaderia-el-trigal',
    name: 'Panadería El Trigal',
    categorySlug: 'gastronomia',
    description:
      'Pan de masa madre, facturas y productos de panadería artesanal elaborados todos los días.',
    addressLine: 'Belgrano 856',
    phone: '+5492974001002',
    ownerName: 'Laura Benítez',
    ownerEmail: 'dueno.etrigal@kravix.test',
    programName: 'Sellos del Trigal',
    programDescription: 'Cada compra suma. Completá la tarjeta y llevate una sorpresa.',
    stampsRequired: 10,
    rewards: [
      { name: 'Media docena de facturas', description: 'Surtidas, a elección del local.', costStamps: 10 },
      { name: 'Pan de masa madre', description: 'Hogaza de 500 g.', costStamps: 8 },
    ],
    tiers: [
      { name: 'Vecino', minStamps: 0, benefits: 'Promos semanales.' },
      { name: 'Cliente fiel', minStamps: 20, benefits: 'Regalo de cumpleaños.' },
    ],
    promotions: [
      {
        code: 'TRIGAL10',
        name: '10% en compras superiores a $8.000',
        description: 'Descuento en panificados y facturas.',
        type: PromotionType.PERCENTAGE,
        value: 10,
        minPurchaseAmount: 8000,
      },
    ],
    adPlacements: [],
  },
  {
    slug: 'boutique-aurora',
    name: 'Boutique Aurora',
    categorySlug: 'indumentaria',
    description:
      'Indumentaria femenina, accesorios y looks de temporada con atención personalizada.',
    addressLine: 'Hipólito Yrigoyen 455',
    phone: '+5492974001003',
    ownerName: 'Aurora Ríos',
    ownerEmail: 'dueno.aurora@kravix.test',
    programName: 'Aurora Club',
    programDescription: 'Sumá sellos en cada compra y accedé a beneficios exclusivos.',
    stampsRequired: 6,
    rewards: [
      { name: 'Accesorio de regalo', description: 'Un accesorio seleccionado por la tienda.', costStamps: 6 },
      { name: '$3.000 de descuento', description: 'En tu próxima compra superior a $15.000.', costStamps: 4 },
    ],
    tiers: [
      { name: 'Nueva', minStamps: 0, benefits: 'Acceso al catálogo anticipado.' },
      { name: 'VIP', minStamps: 12, benefits: 'Descuento permanente del 10%.' },
    ],
    promotions: [
      {
        code: 'AURORA20',
        name: '20% en segunda prenda',
        description: 'Llevá dos prendas y obtené el descuento en la de menor valor.',
        type: PromotionType.PERCENTAGE,
        value: 20,
        conditions: 'Prendas seleccionadas. No acumulable con otras promociones.',
      },
      {
        code: 'AURORA3000',
        name: '$3.000 off en accesorios',
        description: 'Descuento fijo en accesorios de temporada.',
        type: PromotionType.FIXED_AMOUNT,
        value: 3000,
        minPurchaseAmount: 10000,
      },
    ],
    adPlacements: [],
  },
  {
    slug: 'lavadero-neptuno',
    name: 'Lavadero Neptuno',
    categorySlug: 'servicios',
    description:
      'Lavado de autos, detailing y tratamiento cerámico con turnos programados.',
    addressLine: 'Ruta 3 Km 4',
    phone: '+5492974001004',
    ownerName: 'Nicolás Ferreyra',
    ownerEmail: 'dueno.neptuno@kravix.test',
    programName: 'Neptuno Wash',
    programDescription: 'Cada lavado suma sellos para tu próximo detailing.',
    stampsRequired: 5,
    rewards: [
      { name: 'Lavado completo gratis', description: 'Incluye secado y aspirado.', costStamps: 5 },
      { name: 'Brillo de neumáticos', description: 'Tratamiento adicional.', costStamps: 3 },
    ],
    tiers: [
      { name: 'Conductor', minStamps: 0, benefits: 'Recordatorio de turnos.' },
      { name: 'Detailing', minStamps: 15, benefits: '10% en tratamientos cerámicos.' },
    ],
    promotions: [
      {
        code: 'NEPTUNO20',
        name: '20% en detailing',
        description: 'Descuento en tratamientos de pintura y cerámica.',
        type: PromotionType.PERCENTAGE,
        value: 20,
        minPurchaseAmount: 20000,
      },
    ],
    adPlacements: [],
  },
  {
    slug: 'veterinaria-patitas',
    name: 'Veterinaria Patitas',
    categorySlug: 'mascotas',
    description:
      'Consultas, vacunación y peluquería para perros y gatos, con atención de urgencias.',
    addressLine: 'Los Álamos 230',
    phone: '+5492974001005',
    ownerName: 'Carolina Soto',
    ownerEmail: 'dueno.patitas@kravix.test',
    programName: 'Patitas Felices',
    programDescription: 'Cuidá a tu mascota y sumá beneficios en cada control.',
    stampsRequired: 7,
    rewards: [
      { name: 'Baño de regalo', description: 'Baño simple para tu mascota.', costStamps: 7 },
      { name: '10% en vacunación', description: 'Descuento en el próximo esquema.', costStamps: 4 },
    ],
    tiers: [
      { name: 'Tutor', minStamps: 0, benefits: 'Recordatorio de vacunas.' },
      { name: 'Mejor amigo', minStamps: 14, benefits: 'Atención prioritaria.' },
    ],
    promotions: [
      {
        code: 'PATITAS15',
        name: '15% en peluquería',
        description: 'Baño y corte para perros y gatos.',
        type: PromotionType.PERCENTAGE,
        value: 15,
        conditions: 'Con turno previo. No incluye tratamientos dermatológicos.',
      },
    ],
    adPlacements: [],
  },
  {
    slug: 'heladeria-polar',
    name: 'Heladería Polar',
    categorySlug: 'gastronomia',
    description:
      'Helados artesanales, gustos de temporada y opciones sin gluten en el corazón de la ciudad.',
    addressLine: 'Av. Costanera 780',
    phone: '+5492974001006',
    ownerName: 'Diego Mansilla',
    ownerEmail: 'dueno.polar@kravix.test',
    programName: 'Polar Points',
    programDescription: 'Acumulá sellos y canjeá gustos y baldes para compartir.',
    stampsRequired: 9,
    rewards: [
      { name: 'Cuarto de helado gratis', description: 'Hasta dos gustos.', costStamps: 9 },
      { name: 'Balde familiar', description: 'Un kilo para compartir.', costStamps: 12 },
    ],
    tiers: [
      { name: 'Fan Polar', minStamps: 0, benefits: 'Gustos de temporada.' },
      { name: 'Polar Lover', minStamps: 18, benefits: 'Sorteos exclusivos.' },
    ],
    promotions: [
      {
        code: 'POLAR2X1',
        name: '2x1 en cuartos',
        description: 'Dos cuartos de helado por el precio de uno.',
        type: PromotionType.TWO_FOR_ONE,
        conditions: 'De lunes a jueves. Gustos clásicos.',
      },
      {
        code: 'POLAR10',
        name: '10% en baldes',
        description: 'Descuento en baldes de 1 kg.',
        type: PromotionType.PERCENTAGE,
        value: 10,
      },
    ],
    adPlacements: [AdPlacement.PROMOTIONS],
  },
];

const demoPassword =
  process.env.SEED_DEMO_PASSWORD?.trim() || 'KravixDemo2026!';

async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id });
}

async function seedCategories(): Promise<Map<string, string>> {
  const categoryIds = new Map<string, string>();
  for (const [index, category] of categories.entries()) {
    const id = seedId(100 + index);
    await prisma.tenantCategory.upsert({
      where: { slug: category.slug },
      update: { name: category.name, sortOrder: category.sortOrder },
      create: { id, ...category },
    });
    const row = await prisma.tenantCategory.findUnique({
      where: { slug: category.slug },
      select: { id: true },
    });
    if (row) categoryIds.set(category.slug, row.id);
  }
  return categoryIds;
}

async function seedMerchants(categoryIds: Map<string, string>) {
  const seeded = new Map<
    string,
    { tenantId: string; programId: string; branchId: string }
  >();

  for (const [index, merchant] of merchants.entries()) {
    const tenantId = seedId(200 + index);
    const profileId = seedId(300 + index);
    const branchId = seedId(400 + index);
    const ownerUserId = seedId(500 + index);
    const membershipId = seedId(600 + index);
    const programId = seedId(700 + index);
    const passwordHash = await hashPassword(demoPassword);
    const now = new Date();
    const startsAt = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const endsAt = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);

    await prisma.tenant.upsert({
      where: { slug: merchant.slug },
      update: { status: TenantStatus.ACTIVE },
      create: {
        id: tenantId,
        name: merchant.name,
        slug: merchant.slug,
        status: TenantStatus.ACTIVE,
      },
    });

    const tenant = await prisma.tenant.findUniqueOrThrow({
      where: { slug: merchant.slug },
      select: { id: true },
    });

    await prisma.merchantProfile.upsert({
      where: { tenantId: tenant.id },
      update: {
        categoryId: categoryIds.get(merchant.categorySlug) ?? null,
        description: merchant.description,
        publicPhone: merchant.phone,
        whatsapp: merchant.phone,
        addressLine: merchant.addressLine,
        city: 'Caleta Olivia',
        province: 'Santa Cruz',
      },
      create: {
        id: profileId,
        tenantId: tenant.id,
        categoryId: categoryIds.get(merchant.categorySlug) ?? null,
        description: merchant.description,
        publicPhone: merchant.phone,
        whatsapp: merchant.phone,
        addressLine: merchant.addressLine,
        city: 'Caleta Olivia',
        province: 'Santa Cruz',
      },
    });

    await prisma.branch.upsert({
      where: { id: branchId },
      update: {
        tenantId: tenant.id,
        name: 'Sucursal principal',
        addressLine: merchant.addressLine,
        city: 'Caleta Olivia',
        province: 'Santa Cruz',
        phone: merchant.phone,
        isPrimary: true,
        status: BranchStatus.ACTIVE,
      },
      create: {
        id: branchId,
        tenantId: tenant.id,
        name: 'Sucursal principal',
        addressLine: merchant.addressLine,
        city: 'Caleta Olivia',
        province: 'Santa Cruz',
        phone: merchant.phone,
        isPrimary: true,
        status: BranchStatus.ACTIVE,
      },
    });

    for (let dayOfWeek = 0; dayOfWeek <= 6; dayOfWeek += 1) {
      const closed = dayOfWeek === 0;
      await prisma.businessHour.upsert({
        where: { branchId_dayOfWeek: { branchId, dayOfWeek } },
        update: {
          opensAtMinutes: 9 * 60,
          closesAtMinutes: 18 * 60,
          isClosed: closed,
        },
        create: {
          branchId,
          dayOfWeek,
          opensAtMinutes: 9 * 60,
          closesAtMinutes: 18 * 60,
          isClosed: closed,
        },
      });
    }

    const owner = await prisma.user.upsert({
      where: { email: merchant.ownerEmail.toLowerCase() },
      update: {
        passwordHash,
        fullName: merchant.ownerName,
        status: UserStatus.ACTIVE,
      },
      create: {
        id: ownerUserId,
        email: merchant.ownerEmail.toLowerCase(),
        passwordHash,
        fullName: merchant.ownerName,
        status: UserStatus.ACTIVE,
      },
    });

    await prisma.tenantMember.upsert({
      where: {
        tenantId_userId: { tenantId: tenant.id, userId: owner.id },
      },
      update: { role: TenantRole.OWNER, status: TenantMemberStatus.ACTIVE },
      create: {
        id: membershipId,
        tenantId: tenant.id,
        userId: owner.id,
        role: TenantRole.OWNER,
        status: TenantMemberStatus.ACTIVE,
      },
    });

    await prisma.loyaltyProgram.upsert({
      where: { id: programId },
      update: {
        tenantId: tenant.id,
        name: merchant.programName,
        description: merchant.programDescription,
        type: LoyaltyProgramType.STAMPS,
        status: LoyaltyProgramStatus.ACTIVE,
        stampsRequired: merchant.stampsRequired,
        pointsPerUnit: null,
        minPurchaseAmount: null,
      },
      create: {
        id: programId,
        tenantId: tenant.id,
        name: merchant.programName,
        description: merchant.programDescription,
        type: LoyaltyProgramType.STAMPS,
        status: LoyaltyProgramStatus.ACTIVE,
        stampsRequired: merchant.stampsRequired,
      },
    });

    for (const [rewardIndex, reward] of merchant.rewards.entries()) {
      const rewardId = seedId(800 + index * 10 + rewardIndex);
      await prisma.reward.upsert({
        where: { id: rewardId },
        update: {
          tenantId: tenant.id,
          programId,
          name: reward.name,
          description: reward.description,
          costStamps: reward.costStamps,
          costPoints: null,
          status: RewardStatus.ACTIVE,
        },
        create: {
          id: rewardId,
          tenantId: tenant.id,
          programId,
          name: reward.name,
          description: reward.description,
          costStamps: reward.costStamps,
          status: RewardStatus.ACTIVE,
        },
      });
    }

    for (const [tierIndex, tier] of merchant.tiers.entries()) {
      const tierId = seedId(900 + index * 10 + tierIndex);
      await prisma.loyaltyTier.upsert({
        where: { id: tierId },
        update: {
          tenantId: tenant.id,
          programId,
          name: tier.name,
          minStamps: tier.minStamps,
          minPoints: 0,
          benefits: tier.benefits,
          sortOrder: tierIndex,
        },
        create: {
          id: tierId,
          tenantId: tenant.id,
          programId,
          name: tier.name,
          minStamps: tier.minStamps,
          minPoints: 0,
          benefits: tier.benefits,
          sortOrder: tierIndex,
        },
      });
    }

    for (const promotion of merchant.promotions) {
      await prisma.promotion.upsert({
        where: {
          tenantId_code: { tenantId: tenant.id, code: promotion.code },
        },
        update: {
          name: promotion.name,
          description: promotion.description,
          type: promotion.type,
          value: promotion.value ?? null,
          startsAt,
          endsAt,
          maxTotalRedemptions: 100,
          maxPerUser: 1,
          minPurchaseAmount: promotion.minPurchaseAmount ?? null,
          conditions: promotion.conditions ?? null,
          status: PromotionStatus.ACTIVE,
        },
        create: {
          tenantId: tenant.id,
          name: promotion.name,
          description: promotion.description,
          type: promotion.type,
          code: promotion.code,
          value: promotion.value ?? null,
          startsAt,
          endsAt,
          maxTotalRedemptions: 100,
          maxPerUser: 1,
          minPurchaseAmount: promotion.minPurchaseAmount ?? null,
          conditions: promotion.conditions ?? null,
          status: PromotionStatus.ACTIVE,
        },
      });
    }

    for (const [adIndex, placement] of merchant.adPlacements.entries()) {
      const campaignId = seedId(1000 + index * 10 + adIndex);
      await prisma.adCampaign.upsert({
        where: { id: campaignId },
        update: {
          tenantId: tenant.id,
          name: `${merchant.name} - ${placement}`,
          placement,
          status: AdCampaignStatus.ACTIVE,
          startsAt,
          endsAt,
        },
        create: {
          id: campaignId,
          tenantId: tenant.id,
          name: `${merchant.name} - ${placement}`,
          placement,
          status: AdCampaignStatus.ACTIVE,
          startsAt,
          endsAt,
        },
      });
    }

    seeded.set(merchant.slug, {
      tenantId: tenant.id,
      programId,
      branchId,
    });
  }

  return seeded;
}

async function seedDemoConsumer(
  seeded: Map<string, { tenantId: string; programId: string; branchId: string }>,
): Promise<void> {
  const email = 'demo@kravix.test';
  const passwordHash = await hashPassword(demoPassword);
  const user = await prisma.user.upsert({
    where: { email },
    update: {
      passwordHash,
      fullName: 'Sofía Martínez',
      status: UserStatus.ACTIVE,
    },
    create: {
      id: seedId(1200),
      email,
      passwordHash,
      fullName: 'Sofía Martínez',
      referralCode: 'DEMO2026',
      status: UserStatus.ACTIVE,
    },
  });

  await prisma.customerProfile.upsert({
    where: { userId: user.id },
    update: {
      displayName: 'Sofía Martínez',
      city: 'Caleta Olivia',
    },
    create: {
      userId: user.id,
      displayName: 'Sofía Martínez',
      city: 'Caleta Olivia',
    },
  });

  for (const scope of [
    ConsentScope.TERMS,
    ConsentScope.PRIVACY,
    ConsentScope.MARKETING,
  ]) {
    const existing = await prisma.consent.findFirst({
      where: { userId: user.id, scope, version: '1.0' },
      select: { id: true },
    });
    if (existing) {
      await prisma.consent.update({
        where: { id: existing.id },
        data: { granted: true, grantedAt: new Date(), revokedAt: null },
      });
    } else {
      await prisma.consent.create({
        data: {
          userId: user.id,
          scope,
          version: '1.0',
          granted: true,
        },
      });
    }
  }

  const demoAccounts = [
    { slug: 'cafe-del-puerto', stamps: 4 },
    { slug: 'heladeria-polar', stamps: 6 },
    { slug: 'boutique-aurora', stamps: 3 },
  ];

  for (const [index, entry] of demoAccounts.entries()) {
    const merchant = seeded.get(entry.slug);
    if (!merchant) continue;

    const account = await prisma.loyaltyAccount.upsert({
      where: {
        programId_userId: {
          programId: merchant.programId,
          userId: user.id,
        },
      },
      update: {
        stampsBalance: entry.stamps,
        pointsBalance: 0,
        lifetimeStamps: entry.stamps,
        lifetimePoints: 0,
      },
      create: {
        id: seedId(1300 + index),
        tenantId: merchant.tenantId,
        programId: merchant.programId,
        userId: user.id,
        stampsBalance: entry.stamps,
        lifetimeStamps: entry.stamps,
      },
    });

    const idempotencyKey = `seed-demo-${entry.slug}-stamps`;
    await prisma.loyaltyTransaction.upsert({
      where: {
        tenantId_idempotencyKey: {
          tenantId: merchant.tenantId,
          idempotencyKey,
        },
      },
      update: {
        accountId: account.id,
        programId: merchant.programId,
        userId: user.id,
        stampsDelta: entry.stamps,
        stampsBalanceAfter: entry.stamps,
        pointsBalanceAfter: 0,
        reason: 'Saldo inicial de demostración',
      },
      create: {
        id: seedId(1400 + index),
        tenantId: merchant.tenantId,
        programId: merchant.programId,
        accountId: account.id,
        userId: user.id,
        branchId: merchant.branchId,
        type: LoyaltyTransactionType.STAMP_EARN,
        source: LoyaltyTransactionSource.MANUAL,
        stampsDelta: entry.stamps,
        pointsDelta: 0,
        stampsBalanceAfter: entry.stamps,
        pointsBalanceAfter: 0,
        idempotencyKey,
        reason: 'Saldo inicial de demostración',
        metadata: { seed: true },
      },
    });
  }
}

async function main(): Promise<void> {
  const categoryIds = await seedCategories();
  const seeded = await seedMerchants(categoryIds);
  await seedDemoConsumer(seeded);

  console.log('\nSeed completado.');
  console.log(`Contraseña demo: ${demoPassword}`);
  console.log(`Consumidor demo: demo@kravix.test`);
  console.log('Owners demo:');
  for (const merchant of merchants) {
    console.log(`- ${merchant.ownerEmail} (${merchant.name})`);
  }
  console.log(
    '\nGuardá estas credenciales en logs/demo-credentials.txt si las necesitás para pruebas.',
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
