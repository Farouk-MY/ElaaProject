import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { OfferStatus, ReservationStatus, Role } from '@prisma/client';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { normalizePickupCode } from './dto/verify-pickup-code.dto.js';
import { maskPartnerPickupCode, ReservationsService } from './reservations.service.js';

const mockCustomer: AuthenticatedUser = {
  id: 'cust-1',
  firstName: 'Elif',
  lastName: 'Yılmaz',
  email: 'elif@demo.lastcall.com.tr',
  phone: '+90 532 410 33 00',
  role: Role.CUSTOMER,
  createdAt: new Date(),
  business: null,
};

const mockPartner: AuthenticatedUser = {
  id: 'partner-1',
  firstName: 'Mehmet',
  lastName: 'Yılmaz',
  email: 'bakery@demo.lastcall.com.tr',
  phone: '+90 216 345 11 20',
  role: Role.PARTNER,
  createdAt: new Date(),
  business: {
    id: 'biz-1',
    name: 'Altın Fırın',
    city: 'Istanbul',
    address: 'Moda Caddesi No:42, Kadıköy',
    phone: '+90 216 345 11 20',
    description: 'Bakery',
    imageUrl: null,
  },
};

describe('ReservationsService (unit)', () => {
  const futureEnd = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const pastEnd = new Date(Date.now() - 60 * 1000);

  function buildService() {
    const prismaMock = {
      business: { findUnique: vi.fn() },
      $transaction: vi.fn(),
      $executeRaw: vi.fn(),
    };
    const service = new ReservationsService(prismaMock as unknown as PrismaService);
    return { service, prismaMock };
  }

  it('generates formatted pickup codes and normalizes user input safely', () => {
    const { service } = buildService();
    const code = service.generatePickupCode();
    expect(code).toMatch(/^LC-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
    expect(normalizePickupCode('  lc - 7k4m9p ')).toBe('LC-7K4M9P');
    expect(normalizePickupCode('lc7k4m9p')).toBe('LC-7K4M9P');
  });

  it('masks uncollected partner pickup codes until PICKED_UP', () => {
    expect(maskPartnerPickupCode('LC-7K4M9P', ReservationStatus.RESERVED)).toBe('LC-••••••');
    expect(maskPartnerPickupCode('LC-7K4M9P', ReservationStatus.CANCELLED)).toBe('LC-••••••');
    expect(maskPartnerPickupCode('LC-7K4M9P', ReservationStatus.EXPIRED)).toBe('LC-••••••');
    expect(maskPartnerPickupCode('LC-7K4M9P', ReservationStatus.PICKED_UP)).toBe('LC-7K4M9P');
  });

  it('rejects reservation when requested quantity exceeds availableQuantity', async () => {
    const { service, prismaMock } = buildService();
    const txMock = {
      $queryRaw: vi.fn().mockResolvedValue([
        {
          id: 'offer-1',
          status: OfferStatus.ACTIVE,
          pickupEndAt: futureEnd,
          availableQuantity: 2,
          originalPriceKurus: 18000,
          discountedPriceKurus: 7500,
        },
      ]),
      offer: {
        updateMany: vi.fn(),
      },
    };
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof txMock) => Promise<unknown>) =>
      fn(txMock),
    );

    await expect(
      service.createReservation(mockCustomer, { offerId: 'offer-1', quantity: 3 }),
    ).rejects.toThrow(BadRequestException);
    expect(txMock.offer.updateMany).not.toHaveBeenCalled();
  });

  it('rejects reservation when offer is paused', async () => {
    const { service, prismaMock } = buildService();
    const txMock = {
      $queryRaw: vi.fn().mockResolvedValue([
        {
          id: 'offer-1',
          status: OfferStatus.PAUSED,
          pickupEndAt: futureEnd,
          availableQuantity: 5,
          originalPriceKurus: 18000,
          discountedPriceKurus: 7500,
        },
      ]),
    };
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof txMock) => Promise<unknown>) =>
      fn(txMock),
    );

    await expect(
      service.createReservation(mockCustomer, { offerId: 'offer-1', quantity: 1 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws ConflictException when atomic stock decrement loses a race', async () => {
    const { service, prismaMock } = buildService();
    const txMock = {
      $queryRaw: vi.fn().mockResolvedValue([
        {
          id: 'offer-1',
          status: OfferStatus.ACTIVE,
          pickupEndAt: futureEnd,
          availableQuantity: 2,
          originalPriceKurus: 18000,
          discountedPriceKurus: 7500,
        },
      ]),
      offer: {
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
    };
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof txMock) => Promise<unknown>) =>
      fn(txMock),
    );

    await expect(
      service.createReservation(mockCustomer, { offerId: 'offer-1', quantity: 2 }),
    ).rejects.toThrow(ConflictException);
  });

  it('blocks UUID-based PICKED_UP updates on updateReservationStatus', async () => {
    const { service } = buildService();
    await expect(
      service.updateReservationStatus(mockPartner, 'res-1', {
        status: ReservationStatus.PICKED_UP,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('returns uniform NotFoundException for wrong-business or unknown pickup codes', async () => {
    const { service, prismaMock } = buildService();
    prismaMock.business.findUnique.mockResolvedValue({ id: 'biz-1' });
    const txMock = {
      reservation: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'res-other',
          status: ReservationStatus.RESERVED,
          offer: { id: 'offer-other', businessId: 'biz-other', pickupEndAt: futureEnd },
        }),
      },
    };
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof txMock) => Promise<unknown>) =>
      fn(txMock),
    );

    await expect(
      service.verifyPickupByCode(mockPartner, { pickupCode: 'LC-7K4M9P' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('prevents verifying an already PICKED_UP code again', async () => {
    const { service, prismaMock } = buildService();
    prismaMock.business.findUnique.mockResolvedValue({ id: 'biz-1' });
    const txMock = {
      reservation: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'res-1',
          status: ReservationStatus.PICKED_UP,
          offer: { id: 'offer-1', businessId: 'biz-1', pickupEndAt: futureEnd },
        }),
      },
    };
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof txMock) => Promise<unknown>) =>
      fn(txMock),
    );

    await expect(
      service.verifyPickupByCode(mockPartner, { pickupCode: 'LC-7K4M9P' }),
    ).rejects.toThrow(ConflictException);
  });

  it('transitions an overdue reservation to EXPIRED and rejects pickup verification', async () => {
    const { service, prismaMock } = buildService();
    prismaMock.business.findUnique.mockResolvedValue({ id: 'biz-1' });
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const txMock = {
      reservation: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'res-old',
          status: ReservationStatus.RESERVED,
          offer: { id: 'offer-1', businessId: 'biz-1', pickupEndAt: pastEnd },
        }),
        updateMany,
      },
    };
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof txMock) => Promise<unknown>) =>
      fn(txMock),
    );

    await expect(
      service.verifyPickupByCode(mockPartner, { pickupCode: 'LC-7K4M9P' }),
    ).rejects.toThrow(BadRequestException);
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'res-old', status: ReservationStatus.RESERVED },
        data: expect.objectContaining({ status: ReservationStatus.EXPIRED }),
      }),
    );
  });

  it('prevents a customer from cancelling another customer reservation', async () => {
    const { service, prismaMock } = buildService();
    const txMock = {
      reservation: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'res-2',
          customerId: 'other-customer',
          status: ReservationStatus.RESERVED,
          offer: { id: 'offer-1', pickupEndAt: futureEnd },
        }),
      },
    };
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof txMock) => Promise<unknown>) =>
      fn(txMock),
    );

    await expect(
      service.updateReservationStatus(mockCustomer, 'res-2', {
        status: ReservationStatus.CANCELLED,
      }),
    ).rejects.toThrow(ForbiddenException);
  });
});
