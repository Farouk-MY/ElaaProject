import { randomBytes, scryptSync } from 'node:crypto';
import { PrismaClient, Role, OfferCategory, OfferStatus } from '@prisma/client';

const prisma = new PrismaClient();

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function hoursFromNow(hours) {
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}

const GOLDEN_BAKERY_INITIAL_OFFERS = [
  {
    title: 'Croissant & Pastry Box',
    description:
      'Assorted golden butter croissants, pain au chocolat, and warm cinnamon rolls baked fresh this morning at Golden Bakery.',
    category: OfferCategory.BAKERY,
    imageUrl:
      'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=1200&q=80',
    originalPriceMillimes: 16000,
    discountedPriceMillimes: 6500,
    totalQuantity: 8,
    pickupStartOffsetHours: 1,
    pickupEndOffsetHours: 14,
  },
  {
    title: 'Fresh Bread Bundle',
    description:
      'Country sourdough loaf, two crusty traditional baguettes, and warm olive-oil flatbread ready for evening pickup.',
    category: OfferCategory.BAKERY,
    imageUrl:
      'https://images.unsplash.com/photo-1586444248902-2f64eddc13df?auto=format&fit=crop&w=1200&q=80',
    originalPriceMillimes: 10000,
    discountedPriceMillimes: 4000,
    totalQuantity: 10,
    pickupStartOffsetHours: 1,
    pickupEndOffsetHours: 16,
  },
  {
    title: 'Mixed Bakery Surprise Box',
    description:
      'Our baker’s daily rescue mix combining fresh loaves, savory cheese buns, and sweet brioche slices at over 55% off.',
    category: OfferCategory.BAKERY,
    imageUrl:
      'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1200&q=80',
    originalPriceMillimes: 20000,
    discountedPriceMillimes: 8500,
    totalQuantity: 6,
    pickupStartOffsetHours: 2,
    pickupEndOffsetHours: 18,
  },
  {
    title: 'Evening Pastry Selection',
    description:
      'Curated showcase box of four handmade pastries—fruit tartlets, vanilla éclairs, pistachio choux, and almond mille-feuille.',
    category: OfferCategory.PASTRIES,
    imageUrl:
      'https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?auto=format&fit=crop&w=1200&q=80',
    originalPriceMillimes: 24000,
    discountedPriceMillimes: 9500,
    totalQuantity: 7,
    pickupStartOffsetHours: 2,
    pickupEndOffsetHours: 20,
  },
];

// Legacy pre-spec synthetic titles created during initial bootstrap only
const LEGACY_BAKERY_DEMO_TITLES = [
  'Evening Viennoiserie & Croissant Basket',
  'Artisan Sourdough & Olive Focaccia Duo',
  'Sunday Brioche Loaf (Draft Preview)',
];

async function seed() {
  const now = new Date();
  const demoPasswordHash = hashPassword('DemoPass123!');

  // 1. Idempotently upsert permanent Partner demo account
  const partnerUser = await prisma.user.upsert({
    where: { email: 'bakery@demo.lastcall.tn' },
    update: {
      firstName: 'Golden',
      lastName: 'Bakery',
      role: Role.PARTNER,
      phone: '+216 71 740 112',
      passwordHash: demoPasswordHash,
    },
    create: {
      firstName: 'Golden',
      lastName: 'Bakery',
      email: 'bakery@demo.lastcall.tn',
      passwordHash: demoPasswordHash,
      phone: '+216 71 740 112',
      role: Role.PARTNER,
    },
  });

  // 2. Idempotently upsert Golden Bakery business profile
  const goldenBakery = await prisma.business.upsert({
    where: { ownerId: partnerUser.id },
    update: {
      name: 'Golden Bakery',
      city: 'Tunis',
      description: 'Fresh bakery products and pastries at discounted prices.',
      address: '14 Avenue Habib Bourguiba, Centre Ville',
      phone: '+216 71 740 112',
      imageUrl:
        'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1200&q=80',
    },
    create: {
      ownerId: partnerUser.id,
      name: 'Golden Bakery',
      city: 'Tunis',
      description: 'Fresh bakery products and pastries at discounted prices.',
      address: '14 Avenue Habib Bourguiba, Centre Ville',
      phone: '+216 71 740 112',
      imageUrl:
        'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1200&q=80',
    },
  });

  // 3. Idempotently upsert permanent Customer demo account
  const customerUser = await prisma.user.upsert({
    where: { email: 'amine@demo.lastcall.tn' },
    update: {
      firstName: 'Amine',
      lastName: 'Demo',
      role: Role.CUSTOMER,
      phone: '+216 22 410 330',
      passwordHash: demoPasswordHash,
    },
    create: {
      firstName: 'Amine',
      lastName: 'Demo',
      email: 'amine@demo.lastcall.tn',
      passwordHash: demoPasswordHash,
      phone: '+216 22 410 330',
      role: Role.CUSTOMER,
    },
  });

  // Clean up only the 3 obsolete pre-spec synthetic titles on Golden Bakery (if no active user data relies on them)
  await prisma.offer.deleteMany({
    where: {
      businessId: goldenBakery.id,
      title: { in: LEGACY_BAKERY_DEMO_TITLES },
    },
  });

  // 4. Idempotently ensure the 4 initial Golden Bakery offers exist without duplicating or wiping user edits
  let createdOffersCount = 0;
  let refreshedOffersCount = 0;

  for (const spec of GOLDEN_BAKERY_INITIAL_OFFERS) {
    const existing = await prisma.offer.findFirst({
      where: {
        businessId: goldenBakery.id,
        title: spec.title,
      },
    });

    if (!existing) {
      await prisma.offer.create({
        data: {
          businessId: goldenBakery.id,
          title: spec.title,
          description: spec.description,
          category: spec.category,
          imageUrl: spec.imageUrl,
          originalPriceMillimes: spec.originalPriceMillimes,
          discountedPriceMillimes: spec.discountedPriceMillimes,
          totalQuantity: spec.totalQuantity,
          availableQuantity: spec.totalQuantity,
          pickupStartAt: hoursFromNow(spec.pickupStartOffsetHours),
          pickupEndAt: hoursFromNow(spec.pickupEndOffsetHours),
          status: OfferStatus.ACTIVE,
        },
      });
      createdOffersCount += 1;
    } else if (existing.pickupEndAt <= now) {
      // Keep demo offers usable if their previous pickup window expired, while preserving stock/status
      await prisma.offer.update({
        where: { id: existing.id },
        data: {
          pickupStartAt: hoursFromNow(spec.pickupStartOffsetHours),
          pickupEndAt: hoursFromNow(spec.pickupEndOffsetHours),
        },
      });
      refreshedOffersCount += 1;
    }
  }

  const totalGoldenBakeryOffers = await prisma.offer.count({
    where: { businessId: goldenBakery.id },
  });

  console.log(
    JSON.stringify({
      level: 'log',
      context: 'PrismaSeed',
      message: 'Idempotent LastCall demo seed completed cleanly',
      partnerAccount: partnerUser.email,
      businessName: goldenBakery.name,
      customerAccount: customerUser.email,
      createdOffersCount,
      refreshedOffersCount,
      totalGoldenBakeryOffers,
    }),
  );
}

seed()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
