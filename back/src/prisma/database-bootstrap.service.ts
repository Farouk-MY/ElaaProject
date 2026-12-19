import { randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import type { OfferCategory } from '@prisma/client';
import { PrismaService } from './prisma.service.js';

interface InitialOfferSpec {
  title: string;
  description: string;
  category: OfferCategory;
  imageUrl: string;
  originalPriceMillimes: number;
  discountedPriceMillimes: number;
  totalQuantity: number;
  pickupStartOffsetHours: number;
  pickupEndOffsetHours: number;
}

interface InitialPartnerSpec {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  business: {
    name: string;
    description: string;
    phone: string;
    address: string;
    city: string;
    imageUrl: string;
  };
  offers: InitialOfferSpec[];
}

const INITIAL_PARTNERS: InitialPartnerSpec[] = [
  {
    firstName: 'Golden',
    lastName: 'Bakery',
    email: 'bakery@demo.lastcall.tn',
    phone: '+216 71 740 112',
    business: {
      name: 'Golden Bakery',
      description: 'Fresh bakery products and pastries at discounted prices.',
      phone: '+216 71 740 112',
      address: '14 Avenue Habib Bourguiba, Centre Ville',
      city: 'Tunis',
      imageUrl:
        'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1200&q=80',
    },
    offers: [
      {
        title: 'Croissant & Pastry Box',
        description:
          'Assorted golden butter croissants, pain au chocolat, and warm cinnamon rolls baked fresh this morning at Golden Bakery.',
        category: 'BAKERY',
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
        category: 'BAKERY',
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
        category: 'BAKERY',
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
        category: 'PASTRIES',
        imageUrl:
          'https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?auto=format&fit=crop&w=1200&q=80',
        originalPriceMillimes: 24000,
        discountedPriceMillimes: 9500,
        totalQuantity: 7,
        pickupStartOffsetHours: 2,
        pickupEndOffsetHours: 20,
      },
    ],
  },
  {
    firstName: 'Ines',
    lastName: 'Khelifi',
    email: 'kitchen@demo.lastcall.tn',
    phone: '+216 71 820 445',
    business: {
      name: 'Dar El Medina Kitchen',
      description:
        'Warm Mediterranean and Tunisian home-style kitchen offering daily seasonal plates, roasted vegetable bowls, and fresh salads.',
      phone: '+216 71 820 445',
      address: '28 Rue Alain Savary, Centre Urbain Nord',
      city: 'Tunis',
      imageUrl:
        'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=1200&q=80',
    },
    offers: [
      {
        title: 'Chef Mediterranean Evening Meal Box',
        description:
          'Two ready-to-heat gourmet meal portions from today’s lunch service: herb-marinated chicken, roasted vegetables, spiced couscous, and mechouia salad.',
        category: 'MEALS',
        imageUrl:
          'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1200&q=80',
        originalPriceMillimes: 28000,
        discountedPriceMillimes: 11500,
        totalQuantity: 8,
        pickupStartOffsetHours: 1,
        pickupEndOffsetHours: 14,
      },
      {
        title: 'Warm Tunisian Pasta & Mezze Dinner Pack',
        description:
          'Hearty tomato-basil pasta with slow-roasted peppers, fresh tabbouleh, and homemade harissa dip ready for evening pickup.',
        category: 'MEALS',
        imageUrl:
          'https://images.unsplash.com/photo-1473093295043-cdd812d0e601?auto=format&fit=crop&w=1200&q=80',
        originalPriceMillimes: 22000,
        discountedPriceMillimes: 9500,
        totalQuantity: 6,
        pickupStartOffsetHours: 2,
        pickupEndOffsetHours: 16,
      },
    ],
  },
  {
    firstName: 'Meriem',
    lastName: 'Jaziri',
    email: 'patisserie@demo.lastcall.tn',
    phone: '+216 73 241 889',
    business: {
      name: 'Pâtisserie Jasmin & Pistache',
      description:
        'Artisanal Sousse pastry salon crafting pistachio choux, citrus tarts, mille-feuille, and refined Tunisian almond sweets in small daily batches.',
      phone: '+216 73 241 889',
      address: '82 Boulevard 14 Janvier, Khezama',
      city: 'Sousse',
      imageUrl:
        'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=1200&q=80',
    },
    offers: [
      {
        title: 'Pistachio Tart & Fine Pastry Tasting Box',
        description:
          'Four signature showcase pastries selected at closing time—typically lemon meringue tartlet, pistachio Paris-Brest, vanilla mille-feuille, and dark chocolate éclair.',
        category: 'PASTRIES',
        imageUrl:
          'https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?auto=format&fit=crop&w=1200&q=80',
        originalPriceMillimes: 26000,
        discountedPriceMillimes: 10500,
        totalQuantity: 9,
        pickupStartOffsetHours: 1,
        pickupEndOffsetHours: 18,
      },
      {
        title: 'Almond & Orange Blossom Sweet Coffret',
        description:
          'Assorted traditional Tunisian almond pastries, pistachio baklawa bites, and sesame ghraiba freshly boxed for afternoon tea.',
        category: 'PASTRIES',
        imageUrl:
          'https://images.unsplash.com/photo-1519869325930-281384150729?auto=format&fit=crop&w=1200&q=80',
        originalPriceMillimes: 30000,
        discountedPriceMillimes: 13500,
        totalQuantity: 5,
        pickupStartOffsetHours: 2,
        pickupEndOffsetHours: 20,
      },
    ],
  },
  {
    firstName: 'Karim',
    lastName: 'Mansouri',
    email: 'market@demo.lastcall.tn',
    phone: '+216 71 961 304',
    business: {
      name: 'Primeur Carthage Bio Market',
      description:
        'Independent local grocer curating Cap Bon organic fruits, farm vegetables, artisanal cheeses, and short-dated pantry essentials.',
      phone: '+216 71 961 304',
      address: 'Immeuble Le Lac, Rue du Lac Victoria, Les Berges du Lac',
      city: 'Tunis',
      imageUrl:
        'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1200&q=80',
    },
    offers: [
      {
        title: 'Cap Bon Seasonal Produce Rescue Crate (4 kg)',
        description:
          'Fresh ripe tomatoes, sweet citrus, leafy greens, zucchini, and aromatic herbs from local farms that deserve a kitchen tonight.',
        category: 'GROCERIES',
        imageUrl:
          'https://images.unsplash.com/photo-1610348725531-843dff563e2c?auto=format&fit=crop&w=1200&q=80',
        originalPriceMillimes: 24000,
        discountedPriceMillimes: 9000,
        totalQuantity: 12,
        pickupStartOffsetHours: 1,
        pickupEndOffsetHours: 22,
      },
      {
        title: 'Artisan Cheese, Cold-Pressed Juice & Deli Surprise Bag',
        description:
          'Curated chilled selection of short-dated local ricotta, pressed orange-ginger juice, olives, and specialty crackers.',
        category: 'OTHER',
        imageUrl:
          'https://images.unsplash.com/photo-1506617420156-8e4536971650?auto=format&fit=crop&w=1200&q=80',
        originalPriceMillimes: 32000,
        discountedPriceMillimes: 14000,
        totalQuantity: 7,
        pickupStartOffsetHours: 2,
        pickupEndOffsetHours: 24,
      },
    ],
  },
];

function hashPartnerPassword(plainPassword: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(plainPassword, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function hoursFromNow(hours: number): Date {
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}

@Injectable()
export class DatabaseBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DatabaseBootstrapService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap(): Promise<void> {
    if (
      process.env.NODE_ENV === 'test' ||
      Boolean(process.env.VITEST) ||
      process.env.DB_BOOTSTRAP_PARTNERS === 'false'
    ) {
      return;
    }

    await this.bootstrapInitialPartners();
  }

  /**
   * Executes idempotent SQL inserts right after database initialization to populate
   * realistic Partner businesses and their surplus food offers directly in PostgreSQL.
   * No fake customer accounts are created; users register their own Customer and custom Partner accounts.
   */
  async bootstrapInitialPartners(): Promise<void> {
    const defaultPasswordHash = hashPartnerPassword('DemoPass123!');
    let partnersEnsured = 0;
    let offersInserted = 0;
    let offersWindowRefreshed = 0;

    await this.prisma.$transaction(async (tx) => {
      for (const partner of INITIAL_PARTNERS) {
        const candidateUserId = randomUUID();

        await tx.$executeRaw`
          INSERT INTO "User" (
            "id", "firstName", "lastName", "email", "passwordHash", "phone", "role", "createdAt", "updatedAt"
          )
          VALUES (
            ${candidateUserId},
            ${partner.firstName},
            ${partner.lastName},
            ${partner.email},
            ${defaultPasswordHash},
            ${partner.phone},
            CAST('PARTNER' AS "Role"),
            NOW(),
            NOW()
          )
          ON CONFLICT ("email") DO NOTHING
        `;

        const userRows = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "User" WHERE "email" = ${partner.email} LIMIT 1
        `;
        const ownerId = userRows[0]?.id;
        if (!ownerId) {
          continue;
        }

        const candidateBusinessId = randomUUID();
        await tx.$executeRaw`
          INSERT INTO "Business" (
            "id", "ownerId", "name", "description", "phone", "address", "city", "imageUrl", "createdAt", "updatedAt"
          )
          VALUES (
            ${candidateBusinessId},
            ${ownerId},
            ${partner.business.name},
            ${partner.business.description},
            ${partner.business.phone},
            ${partner.business.address},
            ${partner.business.city},
            ${partner.business.imageUrl},
            NOW(),
            NOW()
          )
          ON CONFLICT ("ownerId") DO NOTHING
        `;

        const businessRows = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "Business" WHERE "ownerId" = ${ownerId} LIMIT 1
        `;
        const businessId = businessRows[0]?.id;
        if (!businessId) {
          continue;
        }

        partnersEnsured += 1;

        for (const offer of partner.offers) {
          const pickupStartAt = hoursFromNow(offer.pickupStartOffsetHours);
          const pickupEndAt = hoursFromNow(offer.pickupEndOffsetHours);
          const candidateOfferId = randomUUID();

          const inserted = await tx.$executeRaw`
            INSERT INTO "Offer" (
              "id",
              "businessId",
              "title",
              "description",
              "category",
              "imageUrl",
              "originalPriceMillimes",
              "discountedPriceMillimes",
              "totalQuantity",
              "availableQuantity",
              "pickupStartAt",
              "pickupEndAt",
              "status",
              "createdAt",
              "updatedAt"
            )
            SELECT
              ${candidateOfferId},
              ${businessId},
              ${offer.title},
              ${offer.description},
              CAST(${offer.category} AS "OfferCategory"),
              ${offer.imageUrl},
              ${offer.originalPriceMillimes},
              ${offer.discountedPriceMillimes},
              ${offer.totalQuantity},
              ${offer.totalQuantity},
              ${pickupStartAt},
              ${pickupEndAt},
              CAST('ACTIVE' AS "OfferStatus"),
              NOW(),
              NOW()
            WHERE NOT EXISTS (
              SELECT 1 FROM "Offer" WHERE "businessId" = ${businessId} AND "title" = ${offer.title}
            )
          `;

          if (inserted > 0) {
            offersInserted += Number(inserted);
          } else {
            // Only extend expired pickup windows for initial partner offers; never overwrite edits or stock
            const refreshed = await tx.$executeRaw`
              UPDATE "Offer"
              SET "pickupStartAt" = ${pickupStartAt},
                  "pickupEndAt" = ${pickupEndAt},
                  "updatedAt" = NOW()
              WHERE "businessId" = ${businessId}
                AND "title" = ${offer.title}
                AND "pickupEndAt" <= NOW()
            `;
            offersWindowRefreshed += Number(refreshed);
          }
        }
      }
    });

    this.logger.log('Initial partner data verified/bootstrapped in PostgreSQL', {
      partnersEnsured,
      offersInserted,
      offersWindowRefreshed,
    });
  }
}
