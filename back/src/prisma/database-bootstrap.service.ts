import { randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import type { OfferCategory } from '@prisma/client';
import { PrismaService } from './prisma.service.js';

export interface InitialOfferSpec {
  title: string;
  description: string;
  category: OfferCategory;
  imageUrl: string;
  originalPriceKurus: number;
  discountedPriceKurus: number;
  totalQuantity: number;
  pickupStartOffsetHours: number;
  pickupEndOffsetHours: number;
}

export interface InitialPartnerSpec {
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

function resolveInitialPartnersPath(): string {
  const candidates = [
    resolve(import.meta.dirname, '../../prisma/initial-partners.json'),
    resolve(process.cwd(), 'prisma/initial-partners.json'),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Unable to locate initial-partners.json. Checked: ${candidates.join(', ')}`,
  );
}

export async function loadInitialPartners(): Promise<InitialPartnerSpec[]> {
  const filePath = resolveInitialPartnersPath();
  const raw = await readFile(filePath, 'utf8');
  const parsed = JSON.parse(raw) as unknown;

  if (!Array.isArray(parsed)) {
    throw new Error(`Expected an array of initial partners in ${filePath}`);
  }

  return parsed as InitialPartnerSpec[];
}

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
    const initialPartners = await loadInitialPartners();
    const defaultPasswordHash = hashPartnerPassword('DemoPass123!');
    let partnersEnsured = 0;
    let offersInserted = 0;
    let offersWindowRefreshed = 0;

    await this.prisma.$transaction(async (tx) => {
      for (const partner of initialPartners) {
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
                "originalPriceKurus",
                "discountedPriceKurus",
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
                ${offer.originalPriceKurus},
                ${offer.discountedPriceKurus},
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
