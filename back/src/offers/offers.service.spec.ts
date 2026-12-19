import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { OfferCategory, OfferStatus, Role } from '@prisma/client';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { OffersService } from './offers.service.js';

function createMockPartner(businessId = 'biz-1'): AuthenticatedUser {
  return {
    id: 'user-partner-1',
    firstName: 'Youssef',
    lastName: 'Gharbi',
    email: 'bakery@demo.lastcall.tn',
    phone: '+216 71 740 112',
    role: Role.PARTNER,
    createdAt: new Date(),
    business: {
      id: businessId,
      name: 'Maison Dorée',
      city: 'Tunis',
      address: '14 Av Habib Bourguiba',
      phone: '+216 71 740 112',
      description: 'Artisanal bakery',
      imageUrl: null,
    },
  };
}

describe('OffersService (unit)', () => {
  const futureStart = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const futureEnd = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();

  function buildService() {
    const prismaMock = {
      business: {
        findUnique: vi.fn().mockResolvedValue({ id: 'biz-1', name: 'Maison Dorée' }),
      },
      offer: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      $transaction: vi.fn(),
    };

    const service = new OffersService(prismaMock as unknown as PrismaService);
    return { service, prismaMock };
  }

  it('rejects offer when discounted price is equal to or higher than original price', async () => {
    const { service } = buildService();

    await expect(
      service.createOffer(createMockPartner(), {
        title: 'Pastry Box',
        description: 'Fresh assorted pastries baked this morning.',
        category: OfferCategory.PASTRIES,
        originalPriceMillimes: 12000,
        discountedPriceMillimes: 12000,
        totalQuantity: 5,
        pickupStartAt: futureStart,
        pickupEndAt: futureEnd,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects offer when pickup start is not before pickup end', async () => {
    const { service } = buildService();

    await expect(
      service.createOffer(createMockPartner(), {
        title: 'Pastry Box',
        description: 'Fresh assorted pastries baked this morning.',
        category: OfferCategory.PASTRIES,
        originalPriceMillimes: 15000,
        discountedPriceMillimes: 7000,
        totalQuantity: 5,
        pickupStartAt: futureEnd,
        pickupEndAt: futureStart,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks partner from changing status of another business offer', async () => {
    const { service, prismaMock } = buildService();
    prismaMock.offer.findUnique.mockResolvedValue({
      id: 'offer-other',
      businessId: 'biz-other',
      status: OfferStatus.ACTIVE,
      pickupEndAt: new Date(futureEnd),
    });

    await expect(
      service.updateOfferStatus(createMockPartner('biz-1'), 'offer-other', {
        status: OfferStatus.PAUSED,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects reducing totalQuantity below already reserved quantity', async () => {
    const { service, prismaMock } = buildService();
    const txMock = {
      offer: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'offer-1',
          businessId: 'biz-1',
          originalPriceMillimes: 15000,
          discountedPriceMillimes: 7000,
          totalQuantity: 10,
          availableQuantity: 4, // 6 already reserved
          pickupStartAt: new Date(futureStart),
          pickupEndAt: new Date(futureEnd),
          status: OfferStatus.ACTIVE,
        }),
        update: vi.fn(),
      },
    };
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof txMock) => Promise<unknown>) =>
      fn(txMock),
    );

    await expect(
      service.updateOffer(createMockPartner('biz-1'), 'offer-1', {
        totalQuantity: 5,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(txMock.offer.update).not.toHaveBeenCalled();
  });
});
