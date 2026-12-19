import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { OfferStatus, Prisma, ReservationStatus, Role } from '@prisma/client';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateReservationDto } from './dto/create-reservation.dto.js';
import { QueryReservationsDto } from './dto/query-reservations.dto.js';
import { UpdateReservationStatusDto } from './dto/update-reservation-status.dto.js';

const PICKUP_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

const RESERVATION_INCLUDE = {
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
    include: {
      business: {
        select: {
          id: true,
          name: true,
          address: true,
          city: true,
          phone: true,
          imageUrl: true,
        },
      },
    },
  },
} as const;

@Injectable()
export class ReservationsService {
  private readonly logger = new Logger(ReservationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createReservation(customer: AuthenticatedUser, dto: CreateReservationDto) {
    if (customer.role !== Role.CUSTOMER) {
      throw new ForbiddenException('Only customer accounts can reserve surplus offers');
    }

    const now = new Date();

    const reservation = await this.prisma.$transaction(async (tx) => {
      const offer = await tx.offer.findUnique({
        where: { id: dto.offerId },
      });

      if (!offer) {
        throw new NotFoundException('Offer not found');
      }

      if (offer.status !== OfferStatus.ACTIVE) {
        throw new BadRequestException('This offer is not currently active for reservations');
      }

      if (offer.pickupEndAt <= now) {
        throw new BadRequestException('The pickup window for this offer has already ended');
      }

      if (offer.availableQuantity < dto.quantity) {
        throw new BadRequestException(
          offer.availableQuantity === 0
            ? 'This offer is currently sold out'
            : `Only ${offer.availableQuantity} unit(s) remaining for this offer`,
        );
      }

      // Atomic conditional decrement prevents overselling under concurrent requests
      const updated = await tx.offer.updateMany({
        where: {
          id: offer.id,
          status: OfferStatus.ACTIVE,
          pickupEndAt: { gt: now },
          availableQuantity: { gte: dto.quantity },
        },
        data: {
          availableQuantity: { decrement: dto.quantity },
        },
      });

      if (updated.count !== 1) {
        throw new ConflictException(
          'Offer availability changed concurrently. Please refresh and try again.',
        );
      }

      const totalPriceMillimes = offer.discountedPriceMillimes * dto.quantity;

      // Retry pickup code generation in the unlikely case of a unique collision
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const pickupCode = this.generatePickupCode();
        try {
          return await tx.reservation.create({
            data: {
              customerId: customer.id,
              offerId: offer.id,
              quantity: dto.quantity,
              totalPriceMillimes,
              pickupCode,
              status: ReservationStatus.RESERVED,
            },
            include: RESERVATION_INCLUDE,
          });
        } catch (error) {
          if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === 'P2002' &&
            attempt < 4
          ) {
            continue;
          }
          throw error;
        }
      }

      throw new ConflictException('Could not allocate a unique pickup code');
    });

    this.logger.log('RESERVATION_CREATED', {
      reservationId: reservation.id,
      customerId: customer.id,
      offerId: reservation.offerId,
      quantity: reservation.quantity,
      totalPriceMillimes: reservation.totalPriceMillimes,
      pickupCode: reservation.pickupCode,
    });

    return { reservation };
  }

  async listCustomerReservations(customer: AuthenticatedUser, query: QueryReservationsDto) {
    const items = await this.prisma.reservation.findMany({
      where: {
        customerId: customer.id,
        ...(query.status ? { status: query.status } : {}),
      },
      include: RESERVATION_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });

    return { items };
  }

  async listPartnerReservations(partner: AuthenticatedUser, query: QueryReservationsDto) {
    const business = await this.prisma.business.findUnique({
      where: { ownerId: partner.id },
      select: { id: true },
    });

    if (!business) {
      throw new ForbiddenException('A business profile is required to view partner reservations');
    }

    const items = await this.prisma.reservation.findMany({
      where: {
        offer: { businessId: business.id },
        ...(query.status ? { status: query.status } : {}),
        ...(query.offerId ? { offerId: query.offerId } : {}),
        ...(query.search
          ? {
              OR: [
                { pickupCode: { contains: query.search, mode: 'insensitive' } },
                { customer: { firstName: { contains: query.search, mode: 'insensitive' } } },
                { customer: { lastName: { contains: query.search, mode: 'insensitive' } } },
                { customer: { email: { contains: query.search, mode: 'insensitive' } } },
                { offer: { title: { contains: query.search, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: RESERVATION_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });

    return { items };
  }

  async updateReservationStatus(
    actor: AuthenticatedUser,
    reservationId: string,
    dto: UpdateReservationStatusDto,
  ) {
    if (dto.status === ReservationStatus.CANCELLED) {
      return this.cancelReservation(actor, reservationId);
    }

    if (dto.status === ReservationStatus.PICKED_UP) {
      return this.markAsPickedUp(actor, reservationId);
    }

    throw new BadRequestException('Unsupported reservation status transition');
  }

  private async cancelReservation(actor: AuthenticatedUser, reservationId: string) {
    if (actor.role !== Role.CUSTOMER) {
      throw new ForbiddenException('Only customers can cancel their own reservations');
    }

    const now = new Date();

    const cancelled = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.reservation.findUnique({
        where: { id: reservationId },
        include: {
          offer: {
            select: { id: true, pickupEndAt: true },
          },
        },
      });

      if (!existing) {
        throw new NotFoundException('Reservation not found');
      }

      if (existing.customerId !== actor.id) {
        throw new ForbiddenException('You can only cancel your own reservations');
      }

      if (existing.status === ReservationStatus.PICKED_UP) {
        throw new BadRequestException('Cannot cancel a reservation that has already been picked up');
      }

      if (existing.status === ReservationStatus.CANCELLED) {
        throw new BadRequestException('This reservation has already been cancelled');
      }

      if (now >= existing.offer.pickupEndAt) {
        throw new BadRequestException(
          'Cannot cancel a reservation after the pickup window has ended',
        );
      }

      // Atomic guard prevents double-cancellation & double stock restoration
      const transition = await tx.reservation.updateMany({
        where: {
          id: existing.id,
          status: ReservationStatus.RESERVED,
        },
        data: {
          status: ReservationStatus.CANCELLED,
          cancelledAt: now,
        },
      });

      if (transition.count !== 1) {
        throw new ConflictException('Reservation status changed concurrently');
      }

      await tx.offer.update({
        where: { id: existing.offerId },
        data: {
          availableQuantity: { increment: existing.quantity },
        },
      });

      return tx.reservation.findUniqueOrThrow({
        where: { id: existing.id },
        include: RESERVATION_INCLUDE,
      });
    });

    this.logger.log('RESERVATION_CANCELLED', {
      reservationId: cancelled.id,
      customerId: actor.id,
      offerId: cancelled.offerId,
      restoredQuantity: cancelled.quantity,
    });

    return { reservation: cancelled };
  }

  private async markAsPickedUp(actor: AuthenticatedUser, reservationId: string) {
    if (actor.role !== Role.PARTNER) {
      throw new ForbiddenException('Only partner businesses can confirm order pickup');
    }

    const business = await this.prisma.business.findUnique({
      where: { ownerId: actor.id },
      select: { id: true },
    });

    if (!business) {
      throw new ForbiddenException('Business profile not found for this partner account');
    }

    const now = new Date();

    const pickedUp = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.reservation.findUnique({
        where: { id: reservationId },
        include: {
          offer: {
            select: { id: true, businessId: true },
          },
        },
      });

      if (!existing) {
        throw new NotFoundException('Reservation not found');
      }

      if (existing.offer.businessId !== business.id) {
        throw new ForbiddenException(
          'You can only confirm pickups for reservations belonging to your own business',
        );
      }

      if (existing.status === ReservationStatus.PICKED_UP) {
        throw new ConflictException('This reservation has already been marked as picked up');
      }

      if (existing.status === ReservationStatus.CANCELLED) {
        throw new BadRequestException('Cannot mark a cancelled reservation as picked up');
      }

      const transition = await tx.reservation.updateMany({
        where: {
          id: existing.id,
          status: ReservationStatus.RESERVED,
        },
        data: {
          status: ReservationStatus.PICKED_UP,
          pickedUpAt: now,
        },
      });

      if (transition.count !== 1) {
        throw new ConflictException('Reservation has already been processed');
      }

      return tx.reservation.findUniqueOrThrow({
        where: { id: existing.id },
        include: RESERVATION_INCLUDE,
      });
    });

    this.logger.log('RESERVATION_PICKED_UP', {
      reservationId: pickedUp.id,
      partnerId: actor.id,
      businessId: business.id,
      pickupCode: pickedUp.pickupCode,
    });

    return { reservation: pickedUp };
  }

  generatePickupCode(): string {
    const bytes = randomBytes(6);
    let suffix = '';
    for (let i = 0; i < 6; i += 1) {
      suffix += PICKUP_CODE_ALPHABET[bytes[i] % PICKUP_CODE_ALPHABET.length];
    }
    return `LC-${suffix}`;
  }
}
