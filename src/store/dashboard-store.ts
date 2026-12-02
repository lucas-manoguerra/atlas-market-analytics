import { create } from "zustand";
import type { MarketSymbol, Timeframe } from "@/features/market/domain/market.types";
import { isBinanceSupportedSymbol } from "@/features/market/domain/market.types";
import type { MarketDataProviderId } from "@/features/market/domain/market-data-provider";

interface DashboardState {
  selectedSymbol: MarketSymbol;
  timeframe: Timeframe;
  providerId: MarketDataProviderId;
  setSelectedSymbol: (symbol: MarketSymbol) => void;
  setTimeframe: (timeframe: Timeframe) => void;
  setProviderId: (providerId: MarketDataProviderId) => void;
}

export const useDashboardStore = create<DashboardState>((set, get) => ({
  selectedSymbol: "BTCUSD",
  timeframe: "1D",
  providerId: "binance-spot",
  setSelectedSymbol: (selectedSymbol) => set({
    selectedSymbol,
    providerId: isBinanceSupportedSymbol(selectedSymbol) ? get().providerId : "mock",
  }),
  setTimeframe: (timeframe) => set({ timeframe }),
  setProviderId: (providerId) => set({ providerId }),
}));
