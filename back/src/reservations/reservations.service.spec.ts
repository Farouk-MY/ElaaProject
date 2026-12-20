import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { OfferStatus, ReservationStatus, Role } from '@prisma/client';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ReservationsService } from './reservations.service.js';

const mockCustomer: AuthenticatedUser = {
  id: 'cust-1',
  firstName: 'Elif',
  lastName: 'Ben Salem',
  email: 'elif@demo.lastcall.com.tr',
  phone: '+90 532 410 33 00',
  role: Role.CUSTOMER,
  createdAt: new Date(),
  business: null,
};

const mockPartner: AuthenticatedUser = {
  id: 'partner-1',
  firstName: 'Youssef',
  lastName: 'Gharbi',
  email: 'bakery@demo.lastcall.com.tr',
  phone: '+90 212 245 11 20',
  role: Role.PARTNER,
  createdAt: new Date(),
  business: {
    id: 'biz-1',
    name: 'Maison Dorée',
    city: 'Istanbul',
    address: 'Beyoğlu',
    phone: '+90 212 245 11 20',
    description: 'Bakery',
    imageUrl: null,
  },
};

describe('ReservationsService (unit)', () => {
  const futureEnd = new Date(Date.now() + 3 * 60 * 60 * 1000);

  function buildService() {
    const prismaMock = {
      business: { findUnique: vi.fn() },
      $transaction: vi.fn(),
    };
    const service = new ReservationsService(prismaMock as unknown as PrismaService);
    return { service, prismaMock };
  }

  it('generates formatted unique-style pickup codes starting with LC-', () => {
    const { service } = buildService();
    const code = service.generatePickupCode();
    expect(code).toMatch(/^LC-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
  });

  it('rejects reservation when requested quantity exceeds availableQuantity', async () => {
    const { service, prismaMock } = buildService();
    const txMock = {
      offer: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'offer-1',
          status: OfferStatus.ACTIVE,
          pickupEndAt: futureEnd,
          availableQuantity: 2,
          discountedPriceKurus: 7500,
        }),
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
      offer: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'offer-1',
          status: OfferStatus.PAUSED,
          pickupEndAt: futureEnd,
          availableQuantity: 5,
          discountedPriceKurus: 7500,
        }),
      },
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
      offer: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'offer-1',
          status: OfferStatus.ACTIVE,
          pickupEndAt: futureEnd,
          availableQuantity: 2,
          discountedPriceKurus: 7500,
        }),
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

  it('prevents marking an already PICKED_UP reservation as picked up again', async () => {
    const { service, prismaMock } = buildService();
    prismaMock.business.findUnique.mockResolvedValue({ id: 'biz-1' });
    const txMock = {
      reservation: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'res-1',
          status: ReservationStatus.PICKED_UP,
          offer: { id: 'offer-1', businessId: 'biz-1' },
        }),
      },
    };
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof txMock) => Promise<unknown>) =>
      fn(txMock),
    );

    await expect(
      service.updateReservationStatus(mockPartner, 'res-1', {
        status: ReservationStatus.PICKED_UP,
      }),
    ).rejects.toThrow(ConflictException);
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
