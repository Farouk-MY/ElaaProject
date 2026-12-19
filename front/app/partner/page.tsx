"use client";

import {
  Archive,
  CheckCircle2,
  ClipboardList,
  Edit3,
  LayoutDashboard,
  Package,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Store,
  TrendingUp,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { OfferImage } from "@/components/ui/offer-image";
import { DashboardSkeleton } from "@/components/ui/skeletons";
import { useAuth } from "@/context/auth-context";
import { businessesApi, offersApi, reservationsApi } from "@/lib/api";
import { UI_COPY } from "@/lib/copy";
import { formatDateTimeShort, formatPickupWindow, formatTnd } from "@/lib/format";
import { notifyMarketplaceChanged, useMarketplaceSync } from "@/lib/live-sync";
import type {
  OfferItem,
  OfferStatus,
  PartnerDashboardResponse,
  ReservationItem,
  ReservationStatus,
} from "@/lib/types";

type PartnerTab = "overview" | "offers" | "reservations" | "profile";

function PartnerDashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const noticeParam = searchParams.get("notice");
  const { user, isLoading: authLoading, refreshUser } = useAuth();

  const [tabState, setTabState] = useState<{ noticeKey: string | null; tab: PartnerTab }>({
    noticeKey: noticeParam,
    tab:
      noticeParam === "published" || noticeParam === "draft" || noticeParam === "updated"
        ? "offers"
        : "overview",
  });
  const activeTab: PartnerTab =
    tabState.noticeKey === noticeParam
      ? tabState.tab
      : noticeParam === "published" || noticeParam === "draft" || noticeParam === "updated"
        ? "offers"
        : "overview";
  const setActiveTab = useCallback(
    (tab: PartnerTab) => {
      setTabState({ noticeKey: noticeParam, tab });
    },
    [noticeParam],
  );
  const [dashboard, setDashboard] = useState<PartnerDashboardResponse | null>(null);
  const [offers, setOffers] = useState<OfferItem[]>([]);
  const [reservations, setReservations] = useState<ReservationItem[]>([]);
  const [offerFilter, setOfferFilter] = useState<OfferStatus | "">("");
  const [resFilter, setResFilter] = useState<ReservationStatus | "">("");
  const [resSearch, setResSearch] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  // Business profile form state
  const [bizName, setBizName] = useState("");
  const [bizCity, setBizCity] = useState("");
  const [bizAddress, setBizAddress] = useState("");
  const [bizPhone, setBizPhone] = useState("");
  const [bizDescription, setBizDescription] = useState("");
  const [bizImageUrl, setBizImageUrl] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login?next=/partner");
    } else if (!authLoading && user && user.role !== "PARTNER") {
      router.replace("/dashboard");
    }
  }, [authLoading, user, router]);

  const [reloadNonce, setReloadNonce] = useState(0);

  const loadAll = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  useMarketplaceSync(loadAll);

  useEffect(() => {
    if (user?.role !== "PARTNER") return;
    let active = true;
    Promise.all([
      businessesApi.getMyDashboard(),
      offersApi.listPartnerMine(),
      reservationsApi.listPartner(),
    ])
      .then(([dashRes, offersRes, resList]) => {
        if (!active) return;
        setDashboard(dashRes);
        setOffers(offersRes.items);
        setReservations(resList.items);
        setError(null);

        setBizName(dashRes.business.name);
        setBizCity(dashRes.business.city);
        setBizAddress(dashRes.business.address);
        setBizPhone(dashRes.business.phone);
        setBizDescription(dashRes.business.description);
        setBizImageUrl(dashRes.business.imageUrl ?? "");
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load partner studio data.");
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, reloadNonce]);

  async function handleOfferStatusChange(offerId: string, nextStatus: OfferStatus) {
    setBusyId(offerId);
    setFeedback(null);
    try {
      await offersApi.updateStatus(offerId, nextStatus);
      notifyMarketplaceChanged();
      setFeedback({
        type: "success",
        text: `Offer status updated to ${UI_COPY.offerStatus[nextStatus]}.`,
      });
      loadAll();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not update offer status.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmPickup(reservationId: string) {
    setBusyId(reservationId);
    setFeedback(null);
    try {
      await reservationsApi.updateStatus(reservationId, "PICKED_UP");
      notifyMarketplaceChanged();
      setFeedback({
        type: "success",
        text: "Reservation confirmed as picked up.",
      });
      loadAll();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not confirm pickup.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setFeedback(null);
    try {
      await businessesApi.updateMyBusiness({
        name: bizName.trim(),
        city: bizCity.trim(),
        address: bizAddress.trim(),
        phone: bizPhone.trim(),
        description: bizDescription.trim(),
        imageUrl: bizImageUrl.trim() || null,
      });
      notifyMarketplaceChanged();
      loadAll();
      await refreshUser();
      setFeedback({
        type: "success",
        text: "Business profile updated successfully.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not update business profile.",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  if (authLoading || !user || user.role !== "PARTNER") {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <DashboardSkeleton />
      </div>
    );
  }

  const filteredOffers = offerFilter
    ? offers.filter((o) => o.status === offerFilter)
    : offers;

  const filteredReservations = reservations.filter((r) => {
    if (resFilter && r.status !== resFilter) return false;
    if (resSearch.trim()) {
      const needle = resSearch.trim().toLowerCase();
      const hay = `${r.pickupCode} ${r.customer.firstName} ${r.customer.lastName} ${r.customer.email} ${r.offer.title}`.toLowerCase();
      return hay.includes(needle);
    }
    return true;
  });

  const stats = dashboard?.stats;

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#F8F6EF]">
      {/* Distinct Partner Studio Banner */}
      <div className="border-b border-[#102D25] bg-[#173F35] text-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8FBF70]">
                {dashboard?.business.city ?? user.business?.city ?? "Tunisia"} • Partner Operations
              </p>
              <h1 className="mt-1 font-display text-3xl text-white">
                {dashboard?.business.name ?? user.business?.name ?? UI_COPY.dashboard.partnerTitle}
              </h1>
              <p className="mt-1 text-sm text-[#E7F2DF]/80">
                {UI_COPY.dashboard.partnerSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void loadAll()}
                className="bg-white/10 text-white border-white/25 hover:bg-white/20 hover:text-white"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Refresh
              </Button>
              <Link
                href="/partner/offers/new"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#F28B62] px-5 text-sm font-bold text-[#202923] hover:bg-[#e77b51] transition-colors"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create Surplus Offer
              </Link>
            </div>
          </div>

          {/* Partner Studio Sub-navigation Tabs */}
          <div
            role="tablist"
            aria-label="Partner Studio sections"
            className="mt-7 flex flex-wrap gap-2"
          >
            {(
              [
                { id: "overview", label: "Overview", icon: LayoutDashboard },
                { id: "offers", label: `Offers (${offers.length})`, icon: Package },
                {
                  id: "reservations",
                  label: `Reservations (${reservations.length})`,
                  icon: ClipboardList,
                },
                { id: "profile", label: "Business Profile", icon: Store },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const selected = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8FBF70] ${
                    selected
                      ? "bg-[#F8F6EF] text-[#173F35]"
                      : "bg-white/10 text-[#E7F2DF] hover:bg-white/15"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        {noticeParam && !feedback ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#8FBF70] bg-[#E7F2DF] p-4 text-sm font-medium text-[#173F35]"
          >
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>
                {noticeParam === "published"
                  ? "Offer published! It is now live on the public marketplace."
                  : noticeParam === "draft"
                    ? "Offer saved as a draft. Publish it anytime from the Offers tab."
                    : "Offer updated and synced with the live marketplace."}
              </span>
            </div>
            {noticeParam === "published" ? (
              <Link
                href="/offers"
                className="inline-flex h-9 items-center rounded-lg bg-[#173F35] px-3.5 text-xs font-semibold text-white hover:bg-[#102D25] transition-colors"
              >
                View in Marketplace
              </Link>
            ) : null}
          </div>
        ) : null}

        {feedback ? (
          <div
            role={feedback.type === "error" ? "alert" : "status"}
            className={`flex items-center gap-3 rounded-xl border p-4 text-sm font-medium ${
              feedback.type === "success"
                ? "border-[#8FBF70] bg-[#E7F2DF] text-[#173F35]"
                : "border-[#B91C1C]/35 bg-[#FEF2F2] text-[#991B1B]"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            ) : (
              <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
        ) : null}

        {isLoading ? (
          <DashboardSkeleton />
        ) : error ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#B91C1C]/35 bg-white p-8 text-center space-y-4"
          >
            <p className="font-semibold text-[#991B1B]">{error}</p>
            <Button variant="secondary" size="sm" onClick={() => void loadAll()}>
              Retry loading studio
            </Button>
          </div>
        ) : (
          <>
            {/* OVERVIEW TAB */}
            {activeTab === "overview" && stats ? (
              <div className="space-y-8">
                <section
                  aria-label="Business performance KPIs"
                  className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
                >
                  <div className="rounded-2xl border border-[#DCD9CC] bg-white p-5">
                    <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#4E5C53]">
                      <span>Active Offers</span>
                      <Package className="h-4 w-4 text-[#173F35]" aria-hidden="true" />
                    </div>
                    <p className="mt-3 font-mono-tabular text-3xl font-bold text-[#173F35]">
                      {stats.activeOffers}
                    </p>
                    <p className="mt-1 text-xs text-[#4E5C53]">
                      {stats.pausedOffers} paused • {stats.draftOffers} draft
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#DCD9CC] bg-white p-5">
                    <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#4E5C53]">
                      <span>Available Surplus</span>
                      <Store className="h-4 w-4 text-[#173F35]" aria-hidden="true" />
                    </div>
                    <p className="mt-3 font-mono-tabular text-3xl font-bold text-[#202923]">
                      {stats.availableSurplusUnits}
                    </p>
                    <p className="mt-1 text-xs text-[#4E5C53]">Live baskets remaining today</p>
                  </div>

                  <div className="rounded-2xl border border-[#DCD9CC] bg-white p-5">
                    <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#4E5C53]">
                      <span>Reservations</span>
                      <ClipboardList className="h-4 w-4 text-[#C84B20]" aria-hidden="true" />
                    </div>
                    <p className="mt-3 font-mono-tabular text-3xl font-bold text-[#202923]">
                      {stats.totalReservations}
                    </p>
                    <p className="mt-1 text-xs text-[#4E5C53]">
                      {stats.pendingPickups} awaiting pickup • {stats.completedPickups} collected
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#DCD9CC] bg-white p-5">
                    <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#4E5C53]">
                      <span>Recovered Revenue</span>
                      <TrendingUp className="h-4 w-4 text-[#173F35]" aria-hidden="true" />
                    </div>
                    <p className="mt-3 font-mono-tabular text-3xl font-bold text-[#173F35]">
                      {formatTnd(stats.realizedRevenueMillimes)}
                    </p>
                    <p className="mt-1 text-xs text-[#4E5C53]">
                      +{formatTnd(stats.pendingRevenueMillimes)} pending pickup
                    </p>
                  </div>
                </section>

                {/* Recent Reservations Quick Action Table */}
                <section className="rounded-2xl border border-[#DCD9CC] bg-white overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE1] px-6 py-4">
                    <div>
                      <h2 className="font-display text-xl text-[#202923]">Recent Reservations</h2>
                      <p className="text-xs text-[#4E5C53]">
                        Verify customer pickup codes and confirm collection at the counter.
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setActiveTab("reservations")}
                    >
                      View all reservations
                    </Button>
                  </div>

                  {dashboard && dashboard.recentReservations.length > 0 ? (
                    <div className="divide-y divide-[#EFECE1]">
                      {dashboard.recentReservations.map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-tabular rounded-lg bg-[#EFECE1] px-2.5 py-0.5 text-xs font-bold text-[#173F35]">
                                {item.pickupCode}
                              </span>
                              <Badge
                                tone={
                                  item.status === "RESERVED"
                                    ? "amber"
                                    : item.status === "PICKED_UP"
                                      ? "fresh"
                                      : "neutral"
                                }
                              >
                                {UI_COPY.reservationStatus[item.status]}
                              </Badge>
                              <span className="text-xs text-[#4E5C53]">
                                {formatDateTimeShort(item.createdAt)}
                              </span>
                            </div>
                            <p className="text-sm font-semibold text-[#202923]">
                              {item.offer.title} × {item.quantity}
                            </p>
                            <p className="text-xs text-[#4E5C53]">
                              {item.customer.firstName} {item.customer.lastName} (
                              {item.customer.email})
                            </p>
                          </div>

                          <div className="flex items-center gap-4">
                            <span className="font-mono-tabular text-sm font-bold text-[#173F35]">
                              {formatTnd(item.totalPriceMillimes)}
                            </span>
                            {item.status === "RESERVED" ? (
                              <Button
                                size="sm"
                                variant="primary"
                                disabled={busyId === item.id}
                                onClick={() => void handleConfirmPickup(item.id)}
                              >
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                {busyId === item.id ? "Confirming..." : "Mark Picked Up"}
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-8 text-center text-sm text-[#4E5C53]">
                      No reservations received yet. Publish an active offer to start receiving
                      customer pickups.
                    </div>
                  )}
                </section>
              </div>
            ) : null}

            {/* OFFERS MANAGEMENT TAB */}
            {activeTab === "offers" ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Filter offers by status">
                    {(["", "ACTIVE", "DRAFT", "PAUSED", "ARCHIVED"] as const).map((status) => (
                      <button
                        key={status || "ALL"}
                        type="button"
                        aria-pressed={offerFilter === status}
                        onClick={() => setOfferFilter(status)}
                        className={`h-9 rounded-full px-4 text-xs font-semibold transition-colors cursor-pointer ${
                          offerFilter === status
                            ? "bg-[#173F35] text-white"
                            : "bg-white border border-[#DCD9CC] text-[#202923] hover:bg-[#EFECE1]"
                        }`}
                      >
                        {status ? UI_COPY.offerStatus[status] : "All Offers"}
                      </button>
                    ))}
                  </div>

                  <Link
                    href="/partner/offers/new"
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#173F35] px-4 text-sm font-semibold text-white hover:bg-[#102D25] transition-colors"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    New Offer
                  </Link>
                </div>

                {filteredOffers.length === 0 ? (
                  <EmptyState
                    icon={<Package className="h-6 w-6" aria-hidden="true" />}
                    title="No offers in this view"
                    description="Create a new discounted surplus offer so local customers can reserve and collect unsold food."
                    action={
                      <Link
                        href="/partner/offers/new"
                        className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#173F35] px-5 text-sm font-semibold text-white hover:bg-[#102D25]"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Create Offer
                      </Link>
                    }
                  />
                ) : (
                  <div className="space-y-4">
                    {filteredOffers.map((offer) => {
                      const reservedCount = Math.max(
                        0,
                        offer.totalQuantity - offer.availableQuantity,
                      );
                      const pctSold = Math.round((reservedCount / offer.totalQuantity) * 100);
                      return (
                        <article
                          key={offer.id}
                          className="overflow-hidden rounded-2xl border border-[#DCD9CC] bg-white shadow-xs"
                        >
                          <div className="grid grid-cols-1 md:grid-cols-12">
                            <div className="md:col-span-3 aspect-[16/10] md:aspect-auto bg-[#EFECE1]">
                              <OfferImage
                                src={offer.imageUrl}
                                alt={offer.title}
                                category={offer.category}
                                className="h-full w-full"
                              />
                            </div>
                            <div className="md:col-span-9 p-5 flex flex-col justify-between gap-4">
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Badge
                                      tone={
                                        offer.status === "ACTIVE"
                                          ? "fresh"
                                          : offer.status === "PAUSED"
                                            ? "amber"
                                            : offer.status === "DRAFT"
                                              ? "neutral"
                                              : "danger"
                                      }
                                    >
                                      {UI_COPY.offerStatus[offer.status]}
                                    </Badge>
                                    <Badge tone="neutral">
                                      {UI_COPY.categories[offer.category].label}
                                    </Badge>
                                    <span className="font-mono-tabular text-xs font-bold text-[#C84B20]">
                                      -{offer.discountPercent}%
                                    </span>
                                  </div>
                                  <h3 className="font-display text-xl text-[#202923]">
                                    {offer.title}
                                  </h3>
                                  <p className="text-xs text-[#4E5C53]">
                                    Pickup:{" "}
                                    {formatPickupWindow(offer.pickupStartAt, offer.pickupEndAt)}
                                  </p>
                                </div>

                                <div className="text-left sm:text-right">
                                  <span className="font-mono-tabular block text-xs text-[#4E5C53] line-through">
                                    {formatTnd(offer.originalPriceMillimes)}
                                  </span>
                                  <span className="font-mono-tabular text-lg font-bold text-[#173F35]">
                                    {formatTnd(offer.discountedPriceMillimes)}
                                  </span>
                                </div>
                              </div>

                              {/* Stock bar */}
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between text-xs text-[#4E5C53]">
                                  <span>
                                    <strong className="text-[#202923]">
                                      {offer.availableQuantity}
                                    </strong>{" "}
                                    available of {offer.totalQuantity} total ({reservedCount}{" "}
                                    reserved)
                                  </span>
                                  <span className="font-mono-tabular">{pctSold}% reserved</span>
                                </div>
                                <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFECE1]">
                                  <div
                                    className="h-full rounded-full bg-[#8FBF70]"
                                    style={{ width: `${pctSold}%` }}
                                  />
                                </div>
                              </div>

                              {/* Actions */}
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <Link
                                  href={`/partner/offers/${offer.id}/edit`}
                                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DCD9CC] bg-white px-3.5 text-xs font-semibold text-[#202923] hover:bg-[#EFECE1] transition-colors"
                                >
                                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Edit
                                </Link>

                                {offer.status !== "ACTIVE" ? (
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    disabled={busyId === offer.id}
                                    onClick={() => void handleOfferStatusChange(offer.id, "ACTIVE")}
                                  >
                                    <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                    Publish
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    disabled={busyId === offer.id}
                                    onClick={() => void handleOfferStatusChange(offer.id, "PAUSED")}
                                  >
                                    <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                    Pause
                                  </Button>
                                )}

                                {offer.status !== "ARCHIVED" ? (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={busyId === offer.id}
                                    onClick={() =>
                                      void handleOfferStatusChange(offer.id, "ARCHIVED")
                                    }
                                  >
                                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                                    Archive
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}

            {/* RESERVATIONS MANAGEMENT TAB */}
            {activeTab === "reservations" ? (
              <div className="space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative flex-1 max-w-md">
                    <Search
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4E5C53]"
                      aria-hidden="true"
                    />
                    <label htmlFor="partner-res-search" className="sr-only">
                      Search by pickup code or customer
                    </label>
                    <input
                      id="partner-res-search"
                      type="text"
                      value={resSearch}
                      onChange={(e) => setResSearch(e.target.value)}
                      placeholder="Lookup pickup code (LC-...) or customer name..."
                      className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-white pl-10 pr-4 text-sm text-[#202923] focus:border-[#173F35] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2" role="group" aria-label="Filter reservations">
                    {(["", "RESERVED", "PICKED_UP", "CANCELLED"] as const).map((st) => (
                      <button
                        key={st || "ALL"}
                        type="button"
                        aria-pressed={resFilter === st}
                        onClick={() => setResFilter(st)}
                        className={`h-9 rounded-full px-4 text-xs font-semibold transition-colors cursor-pointer ${
                          resFilter === st
                            ? "bg-[#173F35] text-white"
                            : "bg-white border border-[#DCD9CC] text-[#202923] hover:bg-[#EFECE1]"
                        }`}
                      >
                        {st ? UI_COPY.reservationStatus[st] : "All"}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredReservations.length === 0 ? (
                  <EmptyState
                    icon={<ClipboardList className="h-6 w-6" aria-hidden="true" />}
                    title="No matching reservations"
                    description="Customer orders matching your filter or pickup code search will appear here."
                  />
                ) : (
                  <div className="overflow-hidden rounded-2xl border border-[#DCD9CC] bg-white">
                    <div className="divide-y divide-[#EFECE1]">
                      {filteredReservations.map((res) => (
                        <div
                          key={res.id}
                          className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-tabular rounded-lg bg-[#173F35] px-2.5 py-1 text-xs font-bold text-white">
                                {res.pickupCode}
                              </span>
                              <Badge
                                tone={
                                  res.status === "RESERVED"
                                    ? "amber"
                                    : res.status === "PICKED_UP"
                                      ? "fresh"
                                      : "neutral"
                                }
                              >
                                {UI_COPY.reservationStatus[res.status]}
                              </Badge>
                              <span className="text-xs text-[#4E5C53]">
                                Ordered {formatDateTimeShort(res.createdAt)}
                              </span>
                            </div>

                            <p className="font-semibold text-sm text-[#202923]">
                              {res.offer.title} — {res.quantity} basket
                              {res.quantity > 1 ? "s" : ""}
                            </p>
                            <p className="text-xs text-[#4E5C53]">
                              Customer:{" "}
                              <strong className="text-[#202923]">
                                {res.customer.firstName} {res.customer.lastName}
                              </strong>{" "}
                              • {res.customer.email}
                              {res.customer.phone ? ` • ${res.customer.phone}` : ""}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-4">
                            <div className="text-left sm:text-right">
                              <span className="block text-[11px] uppercase tracking-wider text-[#4E5C53]">
                                Collect at counter
                              </span>
                              <span className="font-mono-tabular text-base font-bold text-[#173F35]">
                                {formatTnd(res.totalPriceMillimes)}
                              </span>
                            </div>

                            {res.status === "RESERVED" ? (
                              <Button
                                size="sm"
                                variant="primary"
                                disabled={busyId === res.id}
                                onClick={() => void handleConfirmPickup(res.id)}
                              >
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                {busyId === res.id ? "Updating..." : "Mark Picked Up"}
                              </Button>
                            ) : res.status === "PICKED_UP" && res.pickedUpAt ? (
                              <span className="text-xs font-medium text-[#173F35]">
                                Collected {formatDateTimeShort(res.pickedUpAt)}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}

            {/* BUSINESS PROFILE TAB */}
            {activeTab === "profile" ? (
              <form
                onSubmit={handleSaveProfile}
                className="max-w-3xl rounded-2xl border border-[#DCD9CC] bg-white p-6 sm:p-8 shadow-xs space-y-5"
              >
                <div>
                  <h2 className="font-display text-2xl text-[#202923]">Business Profile</h2>
                  <p className="mt-1 text-sm text-[#4E5C53]">
                    Keep your pickup address, phone number, and description up to date for
                    customers.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="prof-name" className="block text-sm font-semibold text-[#202923]">
                      Business name
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      required
                      minLength={2}
                      value={bizName}
                      onChange={(e) => setBizName(e.target.value)}
                      className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] px-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="prof-city" className="block text-sm font-semibold text-[#202923]">
                      City
                    </label>
                    <input
                      id="prof-city"
                      type="text"
                      required
                      minLength={2}
                      value={bizCity}
                      onChange={(e) => setBizCity(e.target.value)}
                      className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] px-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="prof-address"
                      className="block text-sm font-semibold text-[#202923]"
                    >
                      Pickup street address
                    </label>
                    <input
                      id="prof-address"
                      type="text"
                      required
                      minLength={5}
                      value={bizAddress}
                      onChange={(e) => setBizAddress(e.target.value)}
                      className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] px-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="prof-phone" className="block text-sm font-semibold text-[#202923]">
                      Business phone
                    </label>
                    <input
                      id="prof-phone"
                      type="tel"
                      required
                      minLength={6}
                      value={bizPhone}
                      onChange={(e) => setBizPhone(e.target.value)}
                      className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] px-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="prof-desc" className="block text-sm font-semibold text-[#202923]">
                    Description
                  </label>
                  <textarea
                    id="prof-desc"
                    rows={3}
                    required
                    minLength={10}
                    value={bizDescription}
                    onChange={(e) => setBizDescription(e.target.value)}
                    className="w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] p-3.5 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="prof-image" className="block text-sm font-semibold text-[#202923]">
                    Storefront image URL
                  </label>
                  <input
                    id="prof-image"
                    type="url"
                    value={bizImageUrl}
                    onChange={(e) => setBizImageUrl(e.target.value)}
                    placeholder="https://images.unsplash.com/..."
                    className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] px-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
                  />
                </div>

                <div className="pt-2">
                  <Button type="submit" disabled={savingProfile}>
                    {savingProfile ? "Saving changes..." : "Save Business Profile"}
                  </Button>
                </div>
              </form>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

export default function PartnerDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <DashboardSkeleton />
        </div>
      }
    >
      <PartnerDashboardContent />
    </Suspense>
  );
}
