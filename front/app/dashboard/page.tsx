"use client";

import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  MapPin,
  PackageCheck,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PickupCodeBadge } from "@/components/reservations/pickup-code-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { OfferImage } from "@/components/ui/offer-image";
import { DashboardSkeleton } from "@/components/ui/skeletons";
import { useAuth } from "@/context/auth-context";
import { reservationsApi } from "@/lib/api";
import { UI_COPY } from "@/lib/copy";
import { formatDateTimeShort, formatPickupWindow, formatTnd } from "@/lib/format";
import { notifyMarketplaceChanged, useMarketplaceSync } from "@/lib/live-sync";
import type { ReservationItem } from "@/lib/types";

export default function CustomerDashboardPage() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();

  const [reservations, setReservations] = useState<ReservationItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login?next=/dashboard");
    } else if (!authLoading && user && user.role === "PARTNER") {
      router.replace("/partner");
    }
  }, [authLoading, user, router]);

  const [reloadNonce, setReloadNonce] = useState(0);

  const loadReservations = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  useMarketplaceSync(loadReservations);

  useEffect(() => {
    if (user?.role !== "CUSTOMER") return;
    let active = true;
    reservationsApi
      .listMine()
      .then((res) => {
        if (active) {
          setReservations(res.items);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load your reservations.");
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, reloadNonce]);

  async function handleCancel(reservationId: string) {
    setBusyId(reservationId);
    setFeedback(null);
    try {
      await reservationsApi.updateStatus(reservationId, "CANCELLED");
      setConfirmCancelId(null);
      notifyMarketplaceChanged();
      setFeedback({
        type: "success",
        text: "Reservation cancelled. The reserved baskets have been released back to the marketplace.",
      });
      loadReservations();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Could not cancel reservation.",
      });
    } finally {
      setBusyId(null);
    }
  }

  if (authLoading || !user || user.role !== "CUSTOMER") {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <DashboardSkeleton />
      </div>
    );
  }

  const activeReservations = reservations.filter((r) => r.status === "RESERVED");
  const historyReservations = reservations.filter((r) => r.status !== "RESERVED");
  const completedReservations = reservations.filter((r) => r.status === "PICKED_UP");

  const totalSavedMillimes = reservations
    .filter((r) => r.status !== "CANCELLED")
    .reduce(
      (sum, r) =>
        sum +
        Math.max(0, r.offer.originalPriceMillimes - r.offer.discountedPriceMillimes) * r.quantity,
      0,
    );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#173F35]">
            Welcome back, {user.firstName}
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl text-[#202923]">
            {UI_COPY.dashboard.customerTitle}
          </h1>
          <p className="mt-1 text-sm text-[#4E5C53]">{UI_COPY.dashboard.customerSubtitle}</p>
        </div>

        <Link
          href="/offers"
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#173F35] px-5 text-sm font-semibold text-white hover:bg-[#102D25] transition-colors self-start sm:self-auto"
        >
          Browse Surplus Offers
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {/* Feedback Banner */}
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

      {/* KPI Cards */}
      <section aria-label="Customer overview statistics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#DCD9CC] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#4E5C53]">
            <span>Active Pickups</span>
            <CalendarClock className="h-4 w-4 text-[#173F35]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono-tabular text-3xl font-bold text-[#173F35]">
            {activeReservations.length}
          </p>
          <p className="mt-1 text-xs text-[#4E5C53]">Ready to collect in store</p>
        </div>

        <div className="rounded-2xl border border-[#DCD9CC] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#4E5C53]">
            <span>Orders Collected</span>
            <PackageCheck className="h-4 w-4 text-[#173F35]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono-tabular text-3xl font-bold text-[#202923]">
            {completedReservations.length}
          </p>
          <p className="mt-1 text-xs text-[#4E5C53]">Completed food rescues</p>
        </div>

        <div className="rounded-2xl border border-[#DCD9CC] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#4E5C53]">
            <span>Estimated Savings</span>
            <Sparkles className="h-4 w-4 text-[#C84B20]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono-tabular text-3xl font-bold text-[#173F35]">
            {formatTnd(totalSavedMillimes)}
          </p>
          <p className="mt-1 text-xs text-[#4E5C53]">Saved vs original retail prices</p>
        </div>

        <div className="rounded-2xl border border-[#DCD9CC] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#4E5C53]">
            <span>Total Reservations</span>
            <ShoppingBag className="h-4 w-4 text-[#173F35]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono-tabular text-3xl font-bold text-[#202923]">
            {reservations.length}
          </p>
          <p className="mt-1 text-xs text-[#4E5C53]">Across local LastCall partners</p>
        </div>
      </section>

      {isLoading ? (
        <DashboardSkeleton />
      ) : error ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#B91C1C]/35 bg-white p-8 text-center space-y-4"
        >
          <p className="font-semibold text-[#991B1B]">{error}</p>
          <Button variant="secondary" size="sm" onClick={() => void loadReservations()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : reservations.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" aria-hidden="true" />}
          title="No reservations yet"
          description="Explore fresh surplus bread, meals, and pastry boxes from local Tunisian businesses and reserve your first basket."
          action={
            <Link
              href="/offers"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#173F35] px-5 text-sm font-semibold text-white hover:bg-[#102D25] transition-colors"
            >
              Explore Offers
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          }
        />
      ) : (
        <div className="space-y-10">
          {/* ACTIVE RESERVATIONS */}
          <section aria-labelledby="active-reservations-heading" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="active-reservations-heading" className="font-display text-2xl text-[#202923]">
                Active Reservations ({activeReservations.length})
              </h2>
            </div>

            {activeReservations.length === 0 ? (
              <div className="rounded-2xl border border-[#DCD9CC] bg-white p-6 text-sm text-[#4E5C53]">
                You have no active pickups right now.{" "}
                <Link href="/offers" className="font-semibold text-[#173F35] underline">
                  Find something fresh to rescue today
                </Link>
                .
              </div>
            ) : (
              <div className="space-y-4">
                {activeReservations.map((res) => {
                  const windowPassed = new Date(res.offer.pickupEndAt) <= new Date();
                  return (
                    <article
                      key={res.id}
                      className="overflow-hidden rounded-2xl border border-[#DCD9CC] bg-white shadow-xs"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-12">
                        <div className="md:col-span-3 aspect-[16/10] md:aspect-auto bg-[#EFECE1]">
                          <OfferImage
                            src={res.offer.imageUrl}
                            alt={res.offer.title}
                            category={res.offer.category}
                            className="h-full w-full"
                          />
                        </div>

                        <div className="md:col-span-9 p-5 sm:p-6 flex flex-col justify-between gap-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge tone="fresh">
                                  {UI_COPY.reservationStatus[res.status]}
                                </Badge>
                                <span className="text-xs font-semibold text-[#4E5C53]">
                                  Qty: {res.quantity} basket{res.quantity > 1 ? "s" : ""}
                                </span>
                              </div>
                              <Link
                                href={`/offers/${res.offer.id}`}
                                className="mt-2 block font-display text-xl text-[#202923] hover:text-[#173F35] transition-colors"
                              >
                                {res.offer.title}
                              </Link>
                              <p className="mt-1 text-sm font-medium text-[#173F35]">
                                {res.offer.business.name}
                              </p>
                            </div>

                            <div className="text-left sm:text-right">
                              <p className="text-xs font-semibold uppercase tracking-wider text-[#4E5C53]">
                                Pay at pickup
                              </p>
                              <p className="font-mono-tabular text-xl font-bold text-[#173F35]">
                                {formatTnd(res.totalPriceMillimes)}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-2 rounded-xl bg-[#F8F6EF] p-3.5 text-xs text-[#4E5C53] sm:grid-cols-2">
                            <div className="flex items-center gap-2">
                              <Clock className="h-4 w-4 shrink-0 text-[#173F35]" aria-hidden="true" />
                              <span>
                                {formatPickupWindow(res.offer.pickupStartAt, res.offer.pickupEndAt)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <MapPin className="h-4 w-4 shrink-0 text-[#173F35]" aria-hidden="true" />
                              <span>
                                {res.offer.business.address}, {res.offer.business.city}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <PickupCodeBadge code={res.pickupCode} />

                            {!windowPassed ? (
                              confirmCancelId === res.id ? (
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-semibold text-[#991B1B]">
                                    Cancel this order?
                                  </span>
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    disabled={busyId === res.id}
                                    onClick={() => void handleCancel(res.id)}
                                  >
                                    {busyId === res.id ? "Cancelling..." : "Confirm cancel"}
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={busyId === res.id}
                                    onClick={() => setConfirmCancelId(null)}
                                  >
                                    Keep
                                  </Button>
                                </div>
                              ) : (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setConfirmCancelId(res.id)}
                                >
                                  Cancel reservation
                                </Button>
                              )
                            ) : (
                              <span className="text-xs text-[#4E5C53]">
                                Pickup window ended
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* RESERVATION HISTORY */}
          <section aria-labelledby="history-heading" className="space-y-4">
            <h2 id="history-heading" className="font-display text-2xl text-[#202923]">
              Reservation History ({historyReservations.length})
            </h2>

            {historyReservations.length === 0 ? (
              <p className="text-sm text-[#4E5C53]">
                Completed pickups and cancelled reservations will appear here.
              </p>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-[#DCD9CC] bg-white">
                <div className="divide-y divide-[#EFECE1]">
                  {historyReservations.map((res) => (
                    <div
                      key={res.id}
                      className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={res.status === "PICKED_UP" ? "forest" : "neutral"}>
                            {UI_COPY.reservationStatus[res.status]}
                          </Badge>
                          <span className="font-mono-tabular text-xs font-semibold text-[#4E5C53]">
                            {res.pickupCode}
                          </span>
                          <span className="text-xs text-[#4E5C53]">
                            • {formatDateTimeShort(res.createdAt)}
                          </span>
                        </div>
                        <p className="font-semibold text-sm text-[#202923]">{res.offer.title}</p>
                        <p className="text-xs text-[#4E5C53]">
                          {res.offer.business.name} ({res.offer.business.city}) • {res.quantity}{" "}
                          basket{res.quantity > 1 ? "s" : ""}
                        </p>
                      </div>

                      <div className="font-mono-tabular text-base font-bold text-[#173F35]">
                        {formatTnd(res.totalPriceMillimes)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
