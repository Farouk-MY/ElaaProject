export type UserRole = "CUSTOMER" | "PARTNER";

export type OfferCategory =
  | "BAKERY"
  | "MEALS"
  | "PASTRIES"
  | "GROCERIES"
  | "OTHER";

export type OfferStatus = "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED";

export type ReservationStatus = "RESERVED" | "PICKED_UP" | "CANCELLED";

export interface BusinessSummary {
  id: string;
  name: string;
  description: string;
  phone: string;
  address: string;
  city: string;
  imageUrl: string | null;
}

export interface AuthUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  createdAt: string;
  business: BusinessSummary | null;
}

export interface OfferItem {
  id: string;
  businessId: string;
  title: string;
  description: string;
  category: OfferCategory;
  imageUrl: string | null;
  originalPriceMillimes: number;
  discountedPriceMillimes: number;
  totalQuantity: number;
  availableQuantity: number;
  pickupStartAt: string;
  pickupEndAt: string;
  status: OfferStatus;
  createdAt: string;
  updatedAt: string;
  discountPercent: number;
  isExpired: boolean;
  isReservable: boolean;
  reservationsCount?: number;
  business: BusinessSummary;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginatedOffersResponse {
  items: OfferItem[];
  meta: PaginationMeta;
}

export interface ReservationCustomerSummary {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
}

export interface ReservationItem {
  id: string;
  customerId: string;
  offerId: string;
  quantity: number;
  totalPriceMillimes: number;
  pickupCode: string;
  status: ReservationStatus;
  pickedUpAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  customer: ReservationCustomerSummary;
  offer: {
    id: string;
    title: string;
    description: string;
    category: OfferCategory;
    imageUrl: string | null;
    originalPriceMillimes: number;
    discountedPriceMillimes: number;
    pickupStartAt: string;
    pickupEndAt: string;
    status: OfferStatus;
    business: {
      id: string;
      name: string;
      address: string;
      city: string;
      phone: string;
      imageUrl: string | null;
    };
  };
}

export interface PartnerDashboardStats {
  activeOffers: number;
  pausedOffers: number;
  draftOffers: number;
  archivedOffers: number;
  availableSurplusUnits: number;
  totalReservations: number;
  pendingPickups: number;
  completedPickups: number;
  cancelledReservations: number;
  rescuedUnits: number;
  realizedRevenueMillimes: number;
  pendingRevenueMillimes: number;
}

export interface PartnerDashboardResponse {
  business: BusinessSummary;
  stats: PartnerDashboardStats;
  recentReservations: Array<{
    id: string;
    quantity: number;
    totalPriceMillimes: number;
    pickupCode: string;
    status: ReservationStatus;
    createdAt: string;
    pickedUpAt: string | null;
    customer: ReservationCustomerSummary;
    offer: {
      id: string;
      title: string;
      category: OfferCategory;
      pickupStartAt: string;
      pickupEndAt: string;
    };
  }>;
}
