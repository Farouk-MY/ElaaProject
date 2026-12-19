"use client";

import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  MapPin,
  RefreshCw,
  Search,
  SlidersHorizontal,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { OfferCard } from "@/components/offers/offer-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { OfferGridSkeleton } from "@/components/ui/skeletons";
import { businessesApi, offersApi, type OffersFilterParams } from "@/lib/api";
import { UI_COPY } from "@/lib/copy";
import { useMarketplaceSync } from "@/lib/live-sync";
import type { OfferCategory, OfferItem, PaginationMeta } from "@/lib/types";

const CATEGORIES: Array<{ value: OfferCategory | ""; label: string }> = [
  { value: "", label: "All Categories" },
  { value: "BAKERY", label: UI_COPY.categories.BAKERY.label },
  { value: "MEALS", label: UI_COPY.categories.MEALS.label },
  { value: "PASTRIES", label: UI_COPY.categories.PASTRIES.label },
  { value: "GROCERIES", label: UI_COPY.categories.GROCERIES.label },
  { value: "OTHER", label: UI_COPY.categories.OTHER.label },
];

export function ExploreOffersClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialSearch = searchParams.get("search") ?? "";
  const initialCategory = (searchParams.get("category") ?? "") as OfferCategory | "";
  const initialCity = searchParams.get("city") ?? "";
  const initialSort = (searchParams.get("sortBy") ?? "newest") as NonNullable<
    OffersFilterParams["sortBy"]
  >;
  const initialAvailableOnly = searchParams.get("availableOnly") === "true";
  const initialMaxPrice = searchParams.get("maxPriceMillimes") ?? "";
  const initialPage = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);

  const [searchInput, setSearchInput] = useState(initialSearch);
  const [cityInput, setCityInput] = useState(initialCity);
  const [category, setCategory] = useState<OfferCategory | "">(initialCategory);
  const [sortBy, setSortBy] = useState<NonNullable<OffersFilterParams["sortBy"]>>(initialSort);
  const [availableOnly, setAvailableOnly] = useState(initialAvailableOnly);
  const [maxPriceMillimes, setMaxPriceMillimes] = useState(initialMaxPrice);
  const [page, setPage] = useState(initialPage);

  const [cities, setCities] = useState<string[]>([]);
  const [offers, setOffers] = useState<OfferItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    businessesApi
      .listCities()
      .then((res) => setCities(res.cities))
      .catch(() => setCities([]));
  }, []);

  const syncUrl = useCallback(
    (next: {
      search: string;
      category: OfferCategory | "";
      city: string;
      sortBy: NonNullable<OffersFilterParams["sortBy"]>;
      availableOnly: boolean;
      maxPriceMillimes: string;
      page: number;
    }) => {
      const sp = new URLSearchParams();
      if (next.search.trim()) sp.set("search", next.search.trim());
      if (next.category) sp.set("category", next.category);
      if (next.city.trim()) sp.set("city", next.city.trim());
      if (next.sortBy !== "newest") sp.set("sortBy", next.sortBy);
      if (next.availableOnly) sp.set("availableOnly", "true");
      if (next.maxPriceMillimes) sp.set("maxPriceMillimes", next.maxPriceMillimes);
      if (next.page > 1) sp.set("page", String(next.page));
      const qs = sp.toString();
      router.replace(`/offers${qs ? `?${qs}` : ""}`, { scroll: false });
    },
    [router],
  );

  const [reloadNonce, setReloadNonce] = useState(0);

  const fetchOffers = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  useMarketplaceSync(fetchOffers);

  useEffect(() => {
    let active = true;
    offersApi
      .listPublic({
        search: searchInput.trim() || undefined,
        category: category || undefined,
        city: cityInput.trim() || undefined,
        maxPriceMillimes: maxPriceMillimes ? Number(maxPriceMillimes) : undefined,
        availableOnly,
        sortBy,
        page,
        limit: 12,
      })
      .then((res) => {
        if (active) {
          setOffers(res.items);
          setMeta(res.meta);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load surplus food offers");
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [searchInput, category, cityInput, maxPriceMillimes, availableOnly, sortBy, page, reloadNonce]);

  function applyFilters(
    overrides: Partial<{
      search: string;
      category: OfferCategory | "";
      city: string;
      sortBy: NonNullable<OffersFilterParams["sortBy"]>;
      availableOnly: boolean;
      maxPriceMillimes: string;
      page: number;
    }>,
  ) {
    const next = {
      search: overrides.search ?? searchInput,
      category: overrides.category ?? category,
      city: overrides.city ?? cityInput,
      sortBy: overrides.sortBy ?? sortBy,
      availableOnly: overrides.availableOnly ?? availableOnly,
      maxPriceMillimes: overrides.maxPriceMillimes ?? maxPriceMillimes,
      page: overrides.page ?? 1,
    };

    setSearchInput(next.search);
    setCategory(next.category);
    setCityInput(next.city);
    setSortBy(next.sortBy);
    setAvailableOnly(next.availableOnly);
    setMaxPriceMillimes(next.maxPriceMillimes);
    setPage(next.page);
    syncUrl(next);
  }

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    applyFilters({ page: 1 });
  }

  function clearAllFilters() {
    applyFilters({
      search: "",
      category: "",
      city: "",
      sortBy: "newest",
      availableOnly: false,
      maxPriceMillimes: "",
      page: 1,
    });
  }

  const hasActiveFilters = Boolean(
    searchInput || category || cityInput || availableOnly || maxPriceMillimes,
  );

  return (
    <div className="space-y-8">
      {/* Search & Filter Control Panel */}
      <section
        aria-label="Filter surplus offers"
        className="rounded-2xl border border-[#DCD9CC] bg-white p-5 shadow-xs space-y-5"
      >
        <form
          onSubmit={handleSearchSubmit}
          className="grid grid-cols-1 gap-3 md:grid-cols-12"
        >
          <div className="relative md:col-span-5">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4E5C53]"
              aria-hidden="true"
            />
            <label htmlFor="explore-search" className="sr-only">
              Search by offer or business name
            </label>
            <input
              id="explore-search"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search bakery, pastry box, meal, business..."
              className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] pl-10 pr-4 text-sm text-[#202923] placeholder:text-[#4E5C53]/80 focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
            />
          </div>

          <div className="relative md:col-span-3">
            <MapPin
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4E5C53]"
              aria-hidden="true"
            />
            <label htmlFor="explore-city" className="sr-only">
              Filter by city or location
            </label>
            <input
              id="explore-city"
              list="lastcall-cities-list"
              type="text"
              value={cityInput}
              onChange={(e) => applyFilters({ city: e.target.value, page: 1 })}
              placeholder="All locations (Tunis, Sousse...)"
              className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] pl-10 pr-4 text-sm text-[#202923] placeholder:text-[#4E5C53]/80 focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
            />
            <datalist id="lastcall-cities-list">
              {cities.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <div className="relative md:col-span-2">
            <ArrowDownUp
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4E5C53]"
              aria-hidden="true"
            />
            <label htmlFor="explore-sort" className="sr-only">
              Sort offers
            </label>
            <select
              id="explore-sort"
              value={sortBy}
              onChange={(e) =>
                applyFilters({
                  sortBy: e.target.value as NonNullable<OffersFilterParams["sortBy"]>,
                  page: 1,
                })
              }
              className="h-11 w-full appearance-none rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] pl-9 pr-3 text-sm font-medium text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35] cursor-pointer"
            >
              <option value="newest">Newest posted</option>
              <option value="pickupSoon">Pickup soonest</option>
              <option value="discountDesc">Biggest discount</option>
              <option value="priceAsc">Lowest price (TND)</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <Button type="submit" className="w-full h-11">
              Search
            </Button>
          </div>
        </form>

        {/* Category chips + Secondary filters */}
        <div className="flex flex-col gap-4 border-t border-[#EFECE1] pt-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
            {CATEGORIES.map((item) => {
              const active = category === item.value;
              return (
                <button
                  key={item.value || "ALL"}
                  type="button"
                  aria-pressed={active}
                  onClick={() => applyFilters({ category: item.value, page: 1 })}
                  className={`h-9 rounded-full px-4 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35] focus-visible:ring-offset-2 ${
                    active
                      ? "bg-[#173F35] text-white"
                      : "bg-[#EFECE1] text-[#202923] hover:bg-[#e3dfd0]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#4E5C53]" aria-hidden="true" />
              <label htmlFor="explore-max-price" className="text-xs font-semibold text-[#4E5C53]">
                Max price:
              </label>
              <select
                id="explore-max-price"
                value={maxPriceMillimes}
                onChange={(e) => applyFilters({ maxPriceMillimes: e.target.value, page: 1 })}
                className="h-9 rounded-lg border border-[#DCD9CC] bg-[#F8F6EF] px-2.5 text-xs font-semibold text-[#202923] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
              >
                <option value="">Any price</option>
                <option value="8000">Up to 8.000 TND</option>
                <option value="12000">Up to 12.000 TND</option>
                <option value="20000">Up to 20.000 TND</option>
              </select>
            </div>

            <button
              type="button"
              aria-pressed={availableOnly}
              onClick={() => applyFilters({ availableOnly: !availableOnly, page: 1 })}
              className={`h-9 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35] ${
                availableOnly
                  ? "border-[#173F35] bg-[#E7F2DF] text-[#173F35]"
                  : "border-[#DCD9CC] bg-white text-[#4E5C53] hover:bg-[#F8F6EF]"
              }`}
            >
              In stock only
            </button>

            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#C84B20] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Results Header */}
      <div className="flex items-center justify-between text-sm text-[#4E5C53]">
        <p aria-live="polite">
          {isLoading
            ? "Searching active surplus offers..."
            : meta
              ? `Showing ${offers.length} of ${meta.total} active offer${meta.total === 1 ? "" : "s"}`
              : ""}
        </p>
      </div>

      {/* Results Body */}
      {isLoading ? (
        <OfferGridSkeleton count={6} />
      ) : error ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#B91C1C]/30 bg-white p-8 text-center space-y-4"
        >
          <p className="font-semibold text-[#991B1B]">{error}</p>
          <Button variant="secondary" size="sm" onClick={() => void fetchOffers()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Try again
          </Button>
        </div>
      ) : offers.length === 0 ? (
        <EmptyState
          icon={<UtensilsCrossed className="h-6 w-6" aria-hidden="true" />}
          title={UI_COPY.explore.emptyTitle}
          description={UI_COPY.explore.emptyBody}
          action={
            hasActiveFilters ? (
              <Button variant="primary" onClick={clearAllFilters}>
                {UI_COPY.explore.clearFilters}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {offers.map((offer) => (
              <OfferCard key={offer.id} offer={offer} />
            ))}
          </div>

          {meta && meta.totalPages > 1 ? (
            <nav
              aria-label="Offers pagination"
              className="flex items-center justify-center gap-3 pt-4"
            >
              <Button
                variant="secondary"
                size="sm"
                disabled={!meta.hasPrevPage}
                onClick={() => applyFilters({ page: meta.page - 1 })}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </Button>
              <span className="font-mono-tabular text-sm font-medium text-[#4E5C53]">
                Page {meta.page} of {meta.totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={!meta.hasNextPage}
                onClick={() => applyFilters({ page: meta.page + 1 })}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
