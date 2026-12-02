"use client";

import useSWR from "swr";
import { useDashboardStore } from "@/store/dashboard-store";
import { fetchMarketSnapshot } from "@/features/market/infrastructure/market-api";
import type { MarketSnapshot } from "@/features/market/domain/market.types";

export function useMarketData() {
  const selectedSymbol = useDashboardStore((state) => state.selectedSymbol);
  const timeframe = useDashboardStore((state) => state.timeframe);
  const key = `/api/market?symbol=${selectedSymbol}&timeframe=${timeframe}`;

  return useSWR<MarketSnapshot, Error>(key, fetchMarketSnapshot, {
    refreshInterval: 30_000,
    revalidateOnFocus: false,
    keepPreviousData: true,
  });
}
