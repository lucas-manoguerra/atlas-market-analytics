import { create } from "zustand";
import type { MarketSymbol, Timeframe } from "@/features/market/domain/market.types";

interface DashboardState {
  selectedSymbol: MarketSymbol;
  timeframe: Timeframe;
  setSelectedSymbol: (symbol: MarketSymbol) => void;
  setTimeframe: (timeframe: Timeframe) => void;
}

export const useDashboardStore = create<DashboardState>((set) => ({
  selectedSymbol: "BTCUSD",
  timeframe: "1D",
  setSelectedSymbol: (selectedSymbol) => set({ selectedSymbol }),
  setTimeframe: (timeframe) => set({ timeframe }),
}));
