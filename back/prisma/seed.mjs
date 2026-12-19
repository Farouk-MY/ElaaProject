import { randomBytes, scryptSync } from 'node:crypto';
import { PrismaClient, Role, OfferCategory, OfferStatus, ReservationStatus } from '@prisma/client';

const prisma = new PrismaClient();
const ifEmptyOnly = process.argv.includes('--if-empty');

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function hoursFromNow(hours) {
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}

async function seed() {
  if (ifEmptyOnly) {
    const existingUsers = await prisma.user.count();
    if (existingUsers > 0) {
      console.log(JSON.stringify({ level: 'log', context: 'PrismaSeed', message: 'Database already seeded; skipping demo seed', existingUsers }));
      return;
    }
  }

  const demoPasswordHash = hashPassword('DemoPass123!');

  // Clean demo accounts by synthetic email domain for repeatable local seeding
  await prisma.reservation.deleteMany();
  await prisma.offer.deleteMany();
  await prisma.business.deleteMany();
  await prisma.user.deleteMany();

  const partnerBakery = await prisma.user.create({
    data: {
      firstName: 'Youssef',
      lastName: 'Gharbi',
      email: 'bakery@demo.lastcall.tn',
      passwordHash: demoPasswordHash,
      phone: '+216 71 740 112',
      role: Role.PARTNER,
      business: {
        create: {
          name: 'Maison Dorée Artisan Bakery',
          description:
            'Neighborhood sourdough boulangerie and Viennoiserie craft kitchen in La Marsa baking fresh butter croissants, country loaves, and brioche every morning.',
          phone: '+216 71 740 112',
          address: '14 Avenue Habib Bourguiba, La Marsa',
          city: 'Tunis',
          imageUrl:
            'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1200&q=80',
        },
      },
    },
    include: { business: true },
  });

  const partnerKitchen = await prisma.user.create({
    data: {
      firstName: 'Ines',
      lastName: 'Khelifi',
      email: 'kitchen@demo.lastcall.tn',
      passwordHash: demoPasswordHash,
      phone: '+216 71 820 445',
      role: Role.PARTNER,
      business: {
        create: {
          name: 'Dar El Medina Kitchen',
          description:
            'Warm Mediterranean and Tunisian home-style kitchen offering daily seasonal plates, roasted vegetable bowls, grilled chicken platters, and fresh salads.',
          phone: '+216 71 820 445',
          address: '28 Rue Alain Savary, Centre Urbain Nord',
          city: 'Tunis',
          imageUrl:
            'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=1200&q=80',
        },
      },
    },
    include: { business: true },
  });

  const partnerPatisserie = await prisma.user.create({
    data: {
      firstName: 'Meriem',
      lastName: 'Jaziri',
      email: 'patisserie@demo.lastcall.tn',
      passwordHash: demoPasswordHash,
      phone: '+216 73 241 889',
      role: Role.PARTNER,
      business: {
        create: {
          name: 'Pâtisserie Jasmin & Pistache',
          description:
            'Artisanal Sousse pastry salon crafting pistachio choux, citrus tarts, mille-feuille, and refined Tunisian almond sweets in small daily batches.',
          phone: '+216 73 241 889',
          address: '82 Boulevard 14 Janvier, Khezama',
          city: 'Sousse',
          imageUrl:
            'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=1200&q=80',
        },
      },
    },
    include: { business: true },
  });

  const partnerMarket = await prisma.user.create({
    data: {
      firstName: 'Karim',
      lastName: 'Mansouri',
      email: 'market@demo.lastcall.tn',
      passwordHash: demoPasswordHash,
      phone: '+216 71 961 304',
      role: Role.PARTNER,
      business: {
        create: {
          name: 'Primeur Carthage Bio Market',
          description:
            'Independent local grocer curating Cap Bon organic fruits, farm vegetables, artisanal cheeses, and short-dated pantry essentials.',
          phone: '+216 71 961 304',
          address: 'Immeuble Le Lac, Rue du Lac Victoria, Les Berges du Lac',
          city: 'Tunis',
          imageUrl:
            'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1200&q=80',
        },
      },
    },
    include: { business: true },
  });

  const customerAmine = await prisma.user.create({
    data: {
      firstName: 'Amine',
      lastName: 'Ben Salem',
      email: 'amine@demo.lastcall.tn',
      passwordHash: demoPasswordHash,
      phone: '+216 22 410 330',
      role: Role.CUSTOMER,
    },
  });

  const customerSalma = await prisma.user.create({
    data: {
      firstName: 'Salma',
      lastName: 'Trabelsi',
      email: 'salma@demo.lastcall.tn',
      passwordHash: demoPasswordHash,
      phone: '+216 55 812 904',
      role: Role.CUSTOMER,
    },
  });

  const offerCroissantBox = await prisma.offer.create({
    data: {
      businessId: partnerBakery.business.id,
      title: 'Evening Viennoiserie & Croissant Basket',
      description:
        'A generous bakery rescue assortment with 4 butter croissants, 2 pain au chocolat, and 1 cinnamon swirl baked fresh this morning.',
      category: OfferCategory.BAKERY,
      imageUrl:
        'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=1200&q=80',
      originalPriceMillimes: 18500,
      discountedPriceMillimes: 7500,
      totalQuantity: 10,
      availableQuantity: 8,
      pickupStartAt: hoursFromNow(1),
      pickupEndAt: hoursFromNow(10),
      status: OfferStatus.ACTIVE,
    },
  });

  const offerSourdough = await prisma.offer.create({
    data: {
      businessId: partnerBakery.business.id,
      title: 'Artisan Sourdough & Olive Focaccia Duo',
      description:
        'One stone-baked country sourdough loaf plus a rosemary & Tunisian olive oil focaccia square, ideal for dinner or tomorrow morning toast.',
      category: OfferCategory.BAKERY,
      imageUrl:
        'https://images.unsplash.com/photo-1586444248902-2f64eddc13df?auto=format&fit=crop&w=1200&q=80',
      originalPriceMillimes: 14000,
      discountedPriceMillimes: 6000,
      totalQuantity: 6,
      availableQuantity: 5,
      pickupStartAt: hoursFromNow(2),
      pickupEndAt: hoursFromNow(14),
      status: OfferStatus.ACTIVE,
    },
  });

  await prisma.offer.create({
    data: {
      businessId: partnerBakery.business.id,
      title: 'Sunday Brioche Loaf (Draft Preview)',
      description:
        'Soft braided butter brioche with orange blossom glaze prepared for weekend batch listings.',
      category: OfferCategory.BAKERY,
      imageUrl:
        'https://images.unsplash.com/photo-1608198093002-ad4e005484ec?auto=format&fit=crop&w=1200&q=80',
      originalPriceMillimes: 12000,
      discountedPriceMillimes: 5500,
      totalQuantity: 5,
      availableQuantity: 5,
      pickupStartAt: hoursFromNow(24),
      pickupEndAt: hoursFromNow(36),
      status: OfferStatus.DRAFT,
    },
  });

  const offerMedBowl = await prisma.offer.create({
    data: {
      businessId: partnerKitchen.business.id,
      title: 'Chef Mediterranean Evening Meal Box',
      description:
        'Two ready-to-heat gourmet meal portions from today’s lunch service: herb-marinated chicken, roasted vegetables, spiced couscous, and mechouia salad.',
      category: OfferCategory.MEALS,
      imageUrl:
        'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1200&q=80',
      originalPriceMillimes: 28000,
      discountedPriceMillimes: 11500,
      totalQuantity: 8,
      availableQuantity: 7,
      pickupStartAt: hoursFromNow(1),
      pickupEndAt: hoursFromNow(12),
      status: OfferStatus.ACTIVE,
    },
  });

  await prisma.offer.create({
    data: {
      businessId: partnerKitchen.business.id,
      title: 'Warm Tunisian Pasta & Mezze Dinner Pack',
      description:
        'Hearty tomato-basil pasta with slow-roasted peppers, fresh tabbouleh, and homemade harissa dip ready for evening pickup.',
      category: OfferCategory.MEALS,
      imageUrl:
        'https://images.unsplash.com/photo-1473093295043-cdd812d0e601?auto=format&fit=crop&w=1200&q=80',
      originalPriceMillimes: 22000,
      discountedPriceMillimes: 9500,
      totalQuantity: 6,
      availableQuantity: 6,
      pickupStartAt: hoursFromNow(2),
      pickupEndAt: hoursFromNow(16),
      status: OfferStatus.ACTIVE,
    },
  });

  const offerPastryTrio = await prisma.offer.create({
    data: {
      businessId: partnerPatisserie.business.id,
      title: 'Pistachio Tart & Fine Pastry Tasting Box',
      description:
        'Four signature showcase pastries selected at closing time—typically lemon meringue tartlet, pistachio Paris-Brest, vanilla mille-feuille, and dark chocolate éclair.',
      category: OfferCategory.PASTRIES,
      imageUrl:
        'https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?auto=format&fit=crop&w=1200&q=80',
      originalPriceMillimes: 26000,
      discountedPriceMillimes: 10500,
      totalQuantity: 9,
      availableQuantity: 8,
      pickupStartAt: hoursFromNow(1),
      pickupEndAt: hoursFromNow(18),
      status: OfferStatus.ACTIVE,
    },
  });

  await prisma.offer.create({
    data: {
      businessId: partnerPatisserie.business.id,
      title: 'Almond & Orange Blossom Sweet Coffret',
      description:
        'Assorted traditional Tunisian almond pastries, pistachio baklawa bites, and sesame ghraiba freshly boxed for afternoon tea.',
      category: OfferCategory.PASTRIES,
      imageUrl:
        'https://images.unsplash.com/photo-1519869325930-281384150729?auto=format&fit=crop&w=1200&q=80',
      originalPriceMillimes: 30000,
      discountedPriceMillimes: 13500,
      totalQuantity: 5,
      availableQuantity: 5,
      pickupStartAt: hoursFromNow(3),
      pickupEndAt: hoursFromNow(20),
      status: OfferStatus.ACTIVE,
    },
  });

  await prisma.offer.create({
    data: {
      businessId: partnerMarket.business.id,
      title: 'Cap Bon Seasonal Produce Rescue Crate (4 kg)',
      description:
        'Fresh ripe tomatoes, sweet citrus, leafy greens, zucchini, and aromatic herbs from local farms that deserve a kitchen tonight.',
      category: OfferCategory.GROCERIES,
      imageUrl:
        'https://images.unsplash.com/photo-1610348725531-843dff563e2c?auto=format&fit=crop&w=1200&q=80',
      originalPriceMillimes: 24000,
      discountedPriceMillimes: 9000,
      totalQuantity: 12,
      availableQuantity: 12,
      pickupStartAt: hoursFromNow(1),
      pickupEndAt: hoursFromNow(22),
      status: OfferStatus.ACTIVE,
    },
  });

  await prisma.offer.create({
    data: {
      businessId: partnerMarket.business.id,
      title: 'Artisan Cheese, Cold-Pressed Juice & Deli Surprise Bag',
      description:
        'Curated chilled selection of short-dated local ricotta, pressed orange-ginger juice, olives, and specialty crackers.',
      category: OfferCategory.OTHER,
      imageUrl:
        'https://images.unsplash.com/photo-1506617420156-8e4536971650?auto=format&fit=crop&w=1200&q=80',
      originalPriceMillimes: 32000,
      discountedPriceMillimes: 14000,
      totalQuantity: 7,
      availableQuantity: 7,
      pickupStartAt: hoursFromNow(2),
      pickupEndAt: hoursFromNow(24),
      status: OfferStatus.ACTIVE,
    },
  });

  await prisma.offer.create({
    data: {
      businessId: partnerMarket.business.id,
      title: 'Weekend Pantry Bundle (Temporarily Paused)',
      description:
        'Dry pasta, olive oil sample bottle, and organic jams temporarily paused while restocking.',
      category: OfferCategory.GROCERIES,
      imageUrl:
        'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1200&q=80',
      originalPriceMillimes: 20000,
      discountedPriceMillimes: 9500,
      totalQuantity: 4,
      availableQuantity: 4,
      pickupStartAt: hoursFromNow(4),
      pickupEndAt: hoursFromNow(28),
      status: OfferStatus.PAUSED,
    },
  });

  // Seed realistic reservations matching reduced availableQuantity values above
  await prisma.reservation.createMany({
    data: [
      {
        customerId: customerAmine.id,
        offerId: offerCroissantBox.id,
        quantity: 2,
        totalPriceMillimes: offerCroissantBox.discountedPriceMillimes * 2,
        pickupCode: 'LC-M4R5A2',
        status: ReservationStatus.RESERVED,
      },
      {
        customerId: customerAmine.id,
        offerId: offerMedBowl.id,
        quantity: 1,
        totalPriceMillimes: offerMedBowl.discountedPriceMillimes,
        pickupCode: 'LC-D8K3N7',
        status: ReservationStatus.PICKED_UP,
        pickedUpAt: new Date(Date.now() - 45 * 60 * 1000),
      },
      {
        customerId: customerSalma.id,
        offerId: offerSourdough.id,
        quantity: 1,
        totalPriceMillimes: offerSourdough.discountedPriceMillimes,
        pickupCode: 'LC-S9P2V4',
        status: ReservationStatus.RESERVED,
      },
      {
        customerId: customerSalma.id,
        offerId: offerPastryTrio.id,
        quantity: 1,
        totalPriceMillimes: offerPastryTrio.discountedPriceMillimes,
        pickupCode: 'LC-J5T8W6',
        status: ReservationStatus.RESERVED,
      },
      {
        customerId: customerAmine.id,
        offerId: offerPastryTrio.id,
        quantity: 1,
        totalPriceMillimes: offerPastryTrio.discountedPriceMillimes,
        pickupCode: 'LC-C2X9Q3',
        status: ReservationStatus.CANCELLED,
        cancelledAt: new Date(Date.now() - 90 * 60 * 1000),
      },
    ],
  });

  console.log(
    JSON.stringify({
      level: 'log',
      context: 'PrismaSeed',
      message: 'Seeded LastCall demo dataset successfully',
      businesses: 4,
      customers: 2,
      offers: 10,
      reservations: 5,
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
