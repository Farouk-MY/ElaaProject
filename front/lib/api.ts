import type {
  AuthUser,
  OfferCategory,
  OfferItem,
  OfferStatus,
  PaginatedOffersResponse,
  PartnerDashboardResponse,
  ReservationItem,
  ReservationStatus,
  UserRole,
} from "./types";

export class ApiError extends Error {
  statusCode: number;
  details: string[];

  constructor(statusCode: number, message: string, details: string[] = []) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function getPublicApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001").replace(/\/+$/, "");
}

export function getServerApiBaseUrl(): string {
  return (
    process.env.INTERNAL_API_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    "http://localhost:3001"
  ).replace(/\/+$/, "");
}

function getBaseUrl(): string {
  return typeof window === "undefined" ? getServerApiBaseUrl() : getPublicApiBaseUrl();
}

async function parseResponse<T>(response: Response): Promise<T> {
  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    if (typeof payload === "object" && payload !== null) {
      const errObj = payload as { message?: string | string[]; error?: string };
      const messages = Array.isArray(errObj.message)
        ? errObj.message
        : errObj.message
          ? [errObj.message]
          : [errObj.error ?? `Request failed (${response.status})`];
      throw new ApiError(response.status, messages[0], messages);
    }
    throw new ApiError(response.status, `Request failed with status ${response.status}`);
  }

  return payload as T;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const url = `${getBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
    cache: options.cache ?? "no-store",
  });

  return parseResponse<T>(response);
}

// --- Auth API ---
export interface RegisterPayload {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  phone?: string;
  role: UserRole;
  business?: {
    name: string;
    description: string;
    phone: string;
    address: string;
    city: string;
    imageUrl?: string;
  };
}

export const authApi = {
  me: () => apiRequest<{ user: AuthUser }>("/api/v1/auth/me"),
  login: (email: string, password: string) =>
    apiRequest<{ user: AuthUser }>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: RegisterPayload) =>
    apiRequest<{ user: AuthUser }>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  logout: () =>
    apiRequest<{ message: string }>("/api/v1/auth/logout", {
      method: "POST",
    }),
};

// --- Businesses API ---
export interface UpdateBusinessPayload {
  name?: string;
  description?: string;
  phone?: string;
  address?: string;
  city?: string;
  imageUrl?: string | null;
}

export const businessesApi = {
  listCities: () => apiRequest<{ cities: string[] }>("/api/v1/businesses/cities"),
  getMyDashboard: () => apiRequest<PartnerDashboardResponse>("/api/v1/businesses/me"),
  updateMyBusiness: (payload: UpdateBusinessPayload) =>
    apiRequest<{ business: PartnerDashboardResponse["business"] }>("/api/v1/businesses/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};

// --- Offers API ---
export interface OffersFilterParams {
  search?: string;
  category?: OfferCategory | "";
  city?: string;
  maxPriceMillimes?: number;
  availableOnly?: boolean;
  sortBy?: "pickupSoon" | "priceAsc" | "discountDesc" | "newest";
  page?: number;
  limit?: number;
}

export interface SaveOfferPayload {
  title: string;
  description: string;
  category: OfferCategory;
  imageUrl?: string;
  originalPriceMillimes: number;
  discountedPriceMillimes: number;
  totalQuantity: number;
  pickupStartAt: string;
  pickupEndAt: string;
  status?: "ACTIVE" | "DRAFT";
}

export const offersApi = {
  listPublic: (params: OffersFilterParams = {}) => {
    const sp = new URLSearchParams();
    if (params.search) sp.set("search", params.search);
    if (params.category) sp.set("category", params.category);
    if (params.city) sp.set("city", params.city);
    if (params.maxPriceMillimes) sp.set("maxPriceMillimes", String(params.maxPriceMillimes));
    if (params.availableOnly) sp.set("availableOnly", "true");
    if (params.sortBy) sp.set("sortBy", params.sortBy);
    if (params.page) sp.set("page", String(params.page));
    if (params.limit) sp.set("limit", String(params.limit));
    const qs = sp.toString();
    return apiRequest<PaginatedOffersResponse>(`/api/v1/offers${qs ? `?${qs}` : ""}`);
  },
  listPartnerMine: (status?: OfferStatus | "") => {
    const sp = new URLSearchParams();
    if (status) sp.set("status", status);
    sp.set("limit", "50");
    return apiRequest<PaginatedOffersResponse>(`/api/v1/offers/partner/me?${sp.toString()}`);
  },
  getById: (id: string) => apiRequest<{ offer: OfferItem }>(`/api/v1/offers/${id}`),
  create: (payload: SaveOfferPayload) =>
    apiRequest<{ offer: OfferItem }>("/api/v1/offers", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (id: string, payload: Partial<SaveOfferPayload> & { status?: OfferStatus }) =>
    apiRequest<{ offer: OfferItem }>(`/api/v1/offers/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  updateStatus: (id: string, status: OfferStatus) =>
    apiRequest<{ offer: OfferItem }>(`/api/v1/offers/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
};

// --- Reservations API ---
export const reservationsApi = {
  create: (offerId: string, quantity: number) =>
    apiRequest<{ reservation: ReservationItem }>("/api/v1/reservations", {
      method: "POST",
      body: JSON.stringify({ offerId, quantity }),
    }),
  listMine: (status?: ReservationStatus | "") => {
    const qs = status ? `?status=${status}` : "";
    return apiRequest<{ items: ReservationItem[] }>(`/api/v1/reservations/my${qs}`);
  },
  listPartner: (params: { status?: ReservationStatus | ""; search?: string } = {}) => {
    const sp = new URLSearchParams();
    if (params.status) sp.set("status", params.status);
    if (params.search) sp.set("search", params.search);
    const qs = sp.toString();
    return apiRequest<{ items: ReservationItem[] }>(
      `/api/v1/reservations/partner${qs ? `?${qs}` : ""}`,
    );
  },
  updateStatus: (id: string, status: "CANCELLED" | "PICKED_UP") =>
    apiRequest<{ reservation: ReservationItem }>(`/api/v1/reservations/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
};
