"use client";

import { useCallback, useEffect, useState } from "react";
import { businessesApi, offersApi } from "@/lib/api";
import { useMarketplaceSync } from "@/lib/live-sync";

export function HeroLiveStats() {
  const [liveOffers, setLiveOffers] = useState<number | null>(null);
  const [avgDiscount, setAvgDiscount] = useState<number | null>(null);
  const [citiesCount, setCitiesCount] = useState<number | null>(null);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => {
    setNonce((n) => n + 1);
  }, []);

  useMarketplaceSync(refresh);

  useEffect(() => {
    let active = true;
    Promise.all([
      offersApi.listPublic({ availableOnly: true, limit: 50 }),
      businessesApi.listCities(),
    ])
      .then(([offersRes, citiesRes]) => {
        if (!active) return;
        setLiveOffers(offersRes.meta.total);
        setCitiesCount(citiesRes.cities.length);
        if (offersRes.items.length > 0) {
          const avg = Math.round(
            offersRes.items.reduce((sum, item) => sum + item.discountPercent, 0) /
              offersRes.items.length,
          );
          setAvgDiscount(avg);
        } else {
          setAvgDiscount(0);
        }
      })
      .catch(() => {
        // Keep graceful fallback when API is unreachable
      });

    return () => {
      active = false;
    };
  }, [nonce]);

  return (
    <div className="mt-5 grid grid-cols-3 gap-3">
      <div className="rounded-2xl bg-white/10 p-3.5">
        <p className="font-mono-tabular text-xl font-bold text-[#8FBF70]">
          {avgDiscount !== null ? (avgDiscount > 0 ? `-${avgDiscount}%` : "0%") : "—"}
        </p>
        <p className="mt-0.5 text-[11px] text-[#E7F2DF]/85">Live avg. savings</p>
      </div>
      <div className="rounded-2xl bg-white/10 p-3.5">
        <p className="font-mono-tabular text-xl font-bold text-[#F28B62]">
          {liveOffers !== null ? liveOffers : "—"}
        </p>
        <p className="mt-0.5 text-[11px] text-[#E7F2DF]/85">Active offers now</p>
      </div>
      <div className="rounded-2xl bg-white/10 p-3.5">
        <p className="font-mono-tabular text-xl font-bold text-white">
          {citiesCount !== null ? `${citiesCount} ${citiesCount === 1 ? "City" : "Cities"}` : "—"}
        </p>
        <p className="mt-0.5 text-[11px] text-[#E7F2DF]/85">Local partners</p>
      </div>
    </div>
  );
}
