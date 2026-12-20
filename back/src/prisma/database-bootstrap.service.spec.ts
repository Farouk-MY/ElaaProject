import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from './prisma.service.js';
import {
  DatabaseBootstrapService,
  loadInitialPartners,
  validateInitialPartners,
} from './database-bootstrap.service.js';

describe('DatabaseBootstrapService & initial-partners.json validation', () => {
  it('loads and validates the 4 Turkish partner businesses and 10 offers from prisma/initial-partners.json', async () => {
    const partners = await loadInitialPartners();

    expect(partners).toHaveLength(4);
    expect(partners.flatMap((partner) => partner.offers)).toHaveLength(10);

    const altinFirin = partners.find((partner) => partner.email === 'bakery@demo.lastcall.com.tr');
    expect(altinFirin?.business.name).toBe('Altın Fırın');
    expect(altinFirin?.business.city).toBe('Istanbul');

    for (const offer of partners.flatMap((partner) => partner.offers)) {
      expect(offer.discountedPriceKurus).toBeLessThan(offer.originalPriceKurus);
      expect(offer.totalQuantity).toBeGreaterThan(0);
      expect(offer.pickupStartOffsetHours).toBeLessThan(offer.pickupEndOffsetHours);
    }
  });

  it('rejects corrupt JSON, duplicate emails, invalid prices, and bad categories', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'lastcall-seed-test-'));
    try {
      const corruptFile = join(tempDir, 'corrupt.json');
      writeFileSync(corruptFile, '{ not valid json', 'utf8');
      await expect(loadInitialPartners(corruptFile)).rejects.toThrow(/Failed to parse JSON/);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }

    expect(() => validateInitialPartners([], 'empty.json')).toThrow(/non-empty array/);

    const valid = await loadInitialPartners();
    expect(() => validateInitialPartners([valid[0], valid[0]], 'dup.json')).toThrow(
      /duplicate partner email/,
    );

    const badPrice = structuredClone(valid[0]);
    badPrice.offers[0].discountedPriceKurus = badPrice.offers[0].originalPriceKurus;
    expect(() => validateInitialPartners([badPrice], 'bad-price.json')).toThrow(
      /strictly lower than originalPriceKurus/,
    );

    const badCategory = structuredClone(valid[0]) as unknown as Record<string, unknown>;
    (badCategory.offers as Array<Record<string, unknown>>)[0].category = 'INVALID_CAT';
    expect(() => validateInitialPartners([badCategory], 'bad-cat.json')).toThrow(
      /valid OfferCategory/,
    );
  });

  it('only runs automatic bootstrap on startup when DB_BOOTSTRAP_PARTNERS === "true"', async () => {
    const prismaMock = {} as unknown as PrismaService;
    const service = new DatabaseBootstrapService(prismaMock);
    const spy = vi.spyOn(service, 'bootstrapInitialPartners').mockResolvedValue({
      partnersEnsured: 0,
      partnersSkippedRoleMismatch: 0,
      offersInserted: 0,
    });

    const prevNodeEnv = process.env.NODE_ENV;
    const prevVitest = process.env.VITEST;
    const prevFlag = process.env.DB_BOOTSTRAP_PARTNERS;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.VITEST;
      delete process.env.DB_BOOTSTRAP_PARTNERS;

      await service.onApplicationBootstrap();
      expect(spy).not.toHaveBeenCalled();

      process.env.DB_BOOTSTRAP_PARTNERS = 'true';
      await service.onApplicationBootstrap();
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      if (prevVitest !== undefined) process.env.VITEST = prevVitest;
      if (prevFlag !== undefined) {
        process.env.DB_BOOTSTRAP_PARTNERS = prevFlag;
      } else {
        delete process.env.DB_BOOTSTRAP_PARTNERS;
      }
    }
  });
});
