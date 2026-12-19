import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { OfferStatus, ReservationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdateBusinessDto } from './dto/update-business.dto.js';

@Injectable()
export class BusinessesService {
  private readonly logger = new Logger(BusinessesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getAvailableCities(): Promise<string[]> {
    const businesses = await this.prisma.business.findMany({
      select: { city: true },
      distinct: ['city'],
      orderBy: { city: 'asc' },
    });
    return businesses.map((b) => b.city);
  }

  async getMyBusinessDashboard(ownerId: string) {
    const business = await this.prisma.business.findUnique({
      where: { ownerId },
    });

    if (!business) {
      throw new NotFoundException('Business profile not found for this partner account');
    }

    const now = new Date();
    const [offers, reservations] = await Promise.all([
      this.prisma.offer.findMany({
        where: { businessId: business.id },
        select: {
          id: true,
          status: true,
          availableQuantity: true,
          totalQuantity: true,
          pickupEndAt: true,
        },
      }),
      this.prisma.reservation.findMany({
        where: { offer: { businessId: business.id } },
        include: {
          customer: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              phone: true,
            },
          },
          offer: {
            select: {
              id: true,
              title: true,
              category: true,
              pickupStartAt: true,
              pickupEndAt: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    let activeOffers = 0;
    let pausedOffers = 0;
    let draftOffers = 0;
    let archivedOffers = 0;
    let availableSurplusUnits = 0;

    for (const offer of offers) {
      if (offer.status === OfferStatus.ACTIVE) {
        activeOffers += 1;
        if (offer.pickupEndAt > now) {
          availableSurplusUnits += offer.availableQuantity;
        }
      } else if (offer.status === OfferStatus.PAUSED) {
        pausedOffers += 1;
      } else if (offer.status === OfferStatus.DRAFT) {
        draftOffers += 1;
      } else if (offer.status === OfferStatus.ARCHIVED) {
        archivedOffers += 1;
      }
    }

    let pendingPickups = 0;
    let completedPickups = 0;
    let cancelledReservations = 0;
    let realizedRevenueMillimes = 0;
    let pendingRevenueMillimes = 0;
    let rescuedUnits = 0;

    for (const reservation of reservations) {
      if (reservation.status === ReservationStatus.RESERVED) {
        pendingPickups += 1;
        pendingRevenueMillimes += reservation.totalPriceMillimes;
      } else if (reservation.status === ReservationStatus.PICKED_UP) {
        completedPickups += 1;
        realizedRevenueMillimes += reservation.totalPriceMillimes;
        rescuedUnits += reservation.quantity;
      } else if (reservation.status === ReservationStatus.CANCELLED) {
        cancelledReservations += 1;
      }
    }

    return {
      business,
      stats: {
        activeOffers,
        pausedOffers,
        draftOffers,
        archivedOffers,
        availableSurplusUnits,
        totalReservations: reservations.length,
        pendingPickups,
        completedPickups,
        cancelledReservations,
        rescuedUnits,
        realizedRevenueMillimes,
        pendingRevenueMillimes,
      },
      recentReservations: reservations.slice(0, 6),
    };
  }

  async updateMyBusiness(ownerId: string, dto: UpdateBusinessDto) {
    const existing = await this.prisma.business.findUnique({
      where: { ownerId },
    });

    if (!existing) {
      throw new NotFoundException('Business profile not found for this partner account');
    }

    const updated = await this.prisma.business.update({
      where: { id: existing.id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.address !== undefined ? { address: dto.address } : {}),
        ...(dto.city !== undefined ? { city: dto.city } : {}),
        ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl } : {}),
      },
    });

    this.logger.log('BUSINESS_UPDATED', {
      businessId: updated.id,
      ownerId,
    });

    return { business: updated };
  }
}
