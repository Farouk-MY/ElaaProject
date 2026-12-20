import { describe, expect, it } from 'vitest';
import { loadInitialPartners } from './database-bootstrap.service.js';

describe('loadInitialPartners', () => {
  it('loads the initial partner dataset from prisma/initial-partners.json', async () => {
    const partners = await loadInitialPartners();

    expect(partners).toHaveLength(4);
    expect(partners.flatMap((partner) => partner.offers)).toHaveLength(10);

    const altinFirin = partners.find((partner) => partner.email === 'bakery@demo.lastcall.com.tr');
    expect(altinFirin?.business.name).toBe('Altın Fırın');
  });

  it('contains only valid offers', async () => {
    const partners = await loadInitialPartners();

    for (const offer of partners.flatMap((partner) => partner.offers)) {
      expect(offer.discountedPriceKurus).toBeLessThan(offer.originalPriceKurus);
      expect(offer.totalQuantity).toBeGreaterThan(0);
      expect(offer.pickupStartOffsetHours).toBeLessThan(offer.pickupEndOffsetHours);
    }
  });
});
