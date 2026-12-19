import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { OfferStatus, Prisma } from '@prisma/client';
import type { AuthenticatedUser } from '../common/types/authenticated-user.type.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateOfferDto } from './dto/create-offer.dto.js';
import { QueryOffersDto, QueryPartnerOffersDto } from './dto/query-offers.dto.js';
import { UpdateOfferStatusDto } from './dto/update-offer-status.dto.js';
import { UpdateOfferDto } from './dto/update-offer.dto.js';

const OFFER_INCLUDE = {
  business: {
    select: {
      id: true,
      name: true,
      description: true,
      phone: true,
      address: true,
      city: true,
      imageUrl: true,
    },
  },
} as const;

type OfferWithBusiness = Prisma.OfferGetPayload<{ include: typeof OFFER_INCLUDE }>;

@Injectable()
export class OffersService {
  private readonly logger = new Logger(OffersService.name);

  constructor(private readonly prisma: PrismaService) {}

  async listPublicOffers(query: QueryOffersDto) {
    const now = new Date();
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const skip = (page - 1) * limit;

    const where: Prisma.OfferWhereInput = {
      status: OfferStatus.ACTIVE,
      pickupEndAt: { gt: now },
      ...(query.category ? { category: query.category } : {}),
      ...(query.maxPriceMillimes !== undefined
        ? { discountedPriceMillimes: { lte: query.maxPriceMillimes } }
        : {}),
      ...(query.availableOnly ? { availableQuantity: { gt: 0 } } : {}),
      ...(query.city
        ? {
            business: {
              OR: [
                { city: { contains: query.city, mode: 'insensitive' } },
                { address: { contains: query.city, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
              { business: { name: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const sortBy = query.sortBy ?? 'pickupSoon';

    if (sortBy === 'discountDesc') {
      const allMatching = await this.prisma.offer.findMany({
        where,
        include: OFFER_INCLUDE,
      });

      const sorted = allMatching
        .map((offer) => this.formatOffer(offer, now))
        .sort((a, b) => b.discountPercent - a.discountPercent || a.discountedPriceMillimes - b.discountedPriceMillimes);

      const total = sorted.length;
      const items = sorted.slice(skip, skip + limit);

      return {
        items,
        meta: this.buildPaginationMeta(page, limit, total),
      };
    }

    const orderBy: Prisma.OfferOrderByWithRelationInput =
      sortBy === 'priceAsc'
        ? { discountedPriceMillimes: 'asc' }
        : sortBy === 'newest'
          ? { createdAt: 'desc' }
          : { pickupStartAt: 'asc' };

    const [rows, total] = await Promise.all([
      this.prisma.offer.findMany({
        where,
        include: OFFER_INCLUDE,
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.offer.count({ where }),
    ]);

    return {
      items: rows.map((offer) => this.formatOffer(offer, now)),
      meta: this.buildPaginationMeta(page, limit, total),
    };
  }

  async listPartnerOffers(user: AuthenticatedUser, query: QueryPartnerOffersDto) {
    const business = await this.requirePartnerBusiness(user.id);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const now = new Date();

    const where: Prisma.OfferWhereInput = {
      businessId: business.id,
      ...(query.status ? { status: query.status } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.offer.findMany({
        where,
        include: {
          ...OFFER_INCLUDE,
          _count: {
            select: { reservations: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.offer.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        ...this.formatOffer(row, now),
        reservationsCount: row._count.reservations,
      })),
      meta: this.buildPaginationMeta(page, limit, total),
    };
  }

  async getOfferById(id: string, viewer?: AuthenticatedUser) {
    const offer = await this.prisma.offer.findUnique({
      where: { id },
      include: OFFER_INCLUDE,
    });

    if (!offer) {
      throw new NotFoundException('Offer not found');
    }

    const isOwner = Boolean(viewer?.business && viewer.business.id === offer.businessId);
    if (offer.status === OfferStatus.DRAFT && !isOwner) {
      throw new NotFoundException('Offer not found');
    }

    return {
      offer: this.formatOffer(offer, new Date()),
    };
  }

  async createOffer(user: AuthenticatedUser, dto: CreateOfferDto) {
    const business = await this.requirePartnerBusiness(user.id);

    const pickupStartAt = new Date(dto.pickupStartAt);
    const pickupEndAt = new Date(dto.pickupEndAt);
    const now = new Date();

    this.validatePricing(dto.originalPriceMillimes, dto.discountedPriceMillimes);
    this.validatePickupWindow(pickupStartAt, pickupEndAt, now);

    const status = dto.status ?? OfferStatus.ACTIVE;

    const created = await this.prisma.offer.create({
      data: {
        businessId: business.id,
        title: dto.title,
        description: dto.description,
        category: dto.category,
        imageUrl: dto.imageUrl ?? null,
        originalPriceMillimes: dto.originalPriceMillimes,
        discountedPriceMillimes: dto.discountedPriceMillimes,
        totalQuantity: dto.totalQuantity,
        availableQuantity: dto.totalQuantity,
        pickupStartAt,
        pickupEndAt,
        status,
      },
      include: OFFER_INCLUDE,
    });

    this.logger.log('OFFER_CREATED', {
      offerId: created.id,
      businessId: business.id,
      status: created.status,
      totalQuantity: created.totalQuantity,
      discountedPriceMillimes: created.discountedPriceMillimes,
    });

    return {
      offer: this.formatOffer(created, now),
    };
  }

  async updateOffer(user: AuthenticatedUser, offerId: string, dto: UpdateOfferDto) {
    const business = await this.requirePartnerBusiness(user.id);
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.offer.findUnique({
        where: { id: offerId },
      });

      if (!existing) {
        throw new NotFoundException('Offer not found');
      }

      if (existing.businessId !== business.id) {
        throw new ForbiddenException('You can only modify offers belonging to your own business');
      }

      const nextOriginalPrice = dto.originalPriceMillimes ?? existing.originalPriceMillimes;
      const nextDiscountedPrice = dto.discountedPriceMillimes ?? existing.discountedPriceMillimes;
      this.validatePricing(nextOriginalPrice, nextDiscountedPrice);

      const nextPickupStart = dto.pickupStartAt ? new Date(dto.pickupStartAt) : existing.pickupStartAt;
      const nextPickupEnd = dto.pickupEndAt ? new Date(dto.pickupEndAt) : existing.pickupEndAt;
      const nextStatus = dto.status ?? existing.status;

      if (nextPickupStart >= nextPickupEnd) {
        throw new BadRequestException('Pickup start time must be strictly before pickup end time');
      }

      if (nextStatus === OfferStatus.ACTIVE && nextPickupEnd <= now) {
        throw new BadRequestException('Cannot keep or publish an offer whose pickup window has ended');
      }

      let nextAvailableQuantity = existing.availableQuantity;
      if (dto.totalQuantity !== undefined) {
        const reservedQuantity = Math.max(0, existing.totalQuantity - existing.availableQuantity);
        if (dto.totalQuantity < reservedQuantity) {
          throw new BadRequestException(
            `Total quantity cannot be lower than already reserved quantity (${reservedQuantity})`,
          );
        }
        nextAvailableQuantity = dto.totalQuantity - reservedQuantity;
      }

      return tx.offer.update({
        where: { id: existing.id },
        data: {
          ...(dto.title !== undefined ? { title: dto.title } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          ...(dto.category !== undefined ? { category: dto.category } : {}),
          ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl } : {}),
          originalPriceMillimes: nextOriginalPrice,
          discountedPriceMillimes: nextDiscountedPrice,
          ...(dto.totalQuantity !== undefined
            ? {
                totalQuantity: dto.totalQuantity,
                availableQuantity: nextAvailableQuantity,
              }
            : {}),
          pickupStartAt: nextPickupStart,
          pickupEndAt: nextPickupEnd,
          status: nextStatus,
        },
        include: OFFER_INCLUDE,
      });
    });

    this.logger.log('OFFER_UPDATED', {
      offerId: updated.id,
      businessId: business.id,
      status: updated.status,
    });

    return {
      offer: this.formatOffer(updated, now),
    };
  }

  async updateOfferStatus(
    user: AuthenticatedUser,
    offerId: string,
    dto: UpdateOfferStatusDto,
  ) {
    const business = await this.requirePartnerBusiness(user.id);
    const existing = await this.prisma.offer.findUnique({
      where: { id: offerId },
    });

    if (!existing) {
      throw new NotFoundException('Offer not found');
    }

    if (existing.businessId !== business.id) {
      throw new ForbiddenException('You can only manage offers belonging to your own business');
    }

    const now = new Date();
    if (dto.status === OfferStatus.ACTIVE && existing.pickupEndAt <= now) {
      throw new BadRequestException(
        'Pickup window has already ended. Update pickup times before publishing this offer.',
      );
    }

    const updated = await this.prisma.offer.update({
      where: { id: existing.id },
      data: { status: dto.status },
      include: OFFER_INCLUDE,
    });

    this.logger.log('OFFER_STATUS_CHANGED', {
      offerId: updated.id,
      businessId: business.id,
      previousStatus: existing.status,
      newStatus: updated.status,
    });

    return {
      offer: this.formatOffer(updated, now),
    };
  }

  validatePricing(originalPriceMillimes: number, discountedPriceMillimes: number): void {
    if (originalPriceMillimes <= 0 || discountedPriceMillimes <= 0) {
      throw new BadRequestException('Prices must be positive integer millime values');
    }
    if (discountedPriceMillimes >= originalPriceMillimes) {
      throw new BadRequestException('Discounted price must be lower than the original price');
    }
  }

  validatePickupWindow(pickupStartAt: Date, pickupEndAt: Date, now: Date): void {
    if (Number.isNaN(pickupStartAt.getTime()) || Number.isNaN(pickupEndAt.getTime())) {
      throw new BadRequestException('Pickup start and end times must be valid dates');
    }
    if (pickupStartAt >= pickupEndAt) {
      throw new BadRequestException('Pickup start time must be strictly before pickup end time');
    }
    if (pickupEndAt <= now) {
      throw new BadRequestException('Pickup end time must be in the future');
    }
  }

  private async requirePartnerBusiness(ownerId: string) {
    const business = await this.prisma.business.findUnique({
      where: { ownerId },
      select: { id: true, name: true },
    });

    if (!business) {
      throw new ForbiddenException('A registered business profile is required to manage offers');
    }
    return business;
  }

  private formatOffer(offer: OfferWithBusiness, now: Date) {
    const discountPercent = Math.round(
      ((offer.originalPriceMillimes - offer.discountedPriceMillimes) /
        offer.originalPriceMillimes) *
        100,
    );
    const isExpired = offer.pickupEndAt <= now;
    const isReservable =
      offer.status === OfferStatus.ACTIVE && !isExpired && offer.availableQuantity > 0;

    return {
      ...offer,
      discountPercent,
      isExpired,
      isReservable,
    };
  }

  private buildPaginationMeta(page: number, limit: number, total: number) {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    };
  }
}
