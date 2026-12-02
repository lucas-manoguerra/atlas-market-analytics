"use client";

import useSWR from "swr";
import { useDashboardStore } from "@/store/dashboard-store";
import { fetchMarketSnapshot } from "@/features/market/infrastructure/market-api";
import type { MarketSnapshot } from "@/features/market/domain/market.types";

export function useMarketData() {
  const selectedSymbol = useDashboardStore((state) => state.selectedSymbol);
  const selectedInstrument = useDashboardStore((state) => state.selectedInstrument);
  const timeframe = useDashboardStore((state) => state.timeframe);
  const providerId = useDashboardStore((state) => state.providerId);
  const params = new URLSearchParams({ symbol: selectedSymbol, timeframe, provider: providerId });
  if (selectedInstrument.exchange) params.set("exchange", selectedInstrument.exchange);
  if (selectedInstrument.productType) params.set("productType", selectedInstrument.productType);
  if (selectedInstrument.name) params.set("name", selectedInstrument.name);
  if (selectedInstrument.providerSymbol) params.set("providerSymbol", selectedInstrument.providerSymbol);
  if (selectedInstrument.marketRegion) params.set("marketRegion", selectedInstrument.marketRegion);
  if (selectedInstrument.quoteCurrency) params.set("quoteCurrency", selectedInstrument.quoteCurrency);
  const key = `/api/market?${params.toString()}`;

  return useSWR<MarketSnapshot, Error>(key, fetchMarketSnapshot, {
    refreshInterval: providerId === "capital-com" || providerId === "oanda-v20" ? 0 : providerId === "mock" ? 30_000 : providerId === "twelve-data" ? 60_000 : providerId === "alpha-vantage" ? 21_600_000 : 15_000,
    revalidateOnFocus: true,
    keepPreviousData: true,
    shouldRetryOnError: false,
  });
}
