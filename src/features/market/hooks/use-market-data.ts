"use client";

import useSWR from "swr";
import { useDashboardStore } from "@/store/dashboard-store";
import { fetchMarketSnapshot } from "@/features/market/infrastructure/market-api";
import type { MarketSnapshot } from "@/features/market/domain/market.types";

export function useMarketData() {
  const selectedSymbol = useDashboardStore((state) => state.selectedSymbol);
  const timeframe = useDashboardStore((state) => state.timeframe);
  const providerId = useDashboardStore((state) => state.providerId);
  const key = `/api/market?symbol=${selectedSymbol}&timeframe=${timeframe}&provider=${providerId}`;

  return useSWR<MarketSnapshot, Error>(key, fetchMarketSnapshot, {
    refreshInterval: providerId === "binance-spot" ? 15_000 : 30_000,
    revalidateOnFocus: true,
    keepPreviousData: true,
    shouldRetryOnError: false,
  });
}
