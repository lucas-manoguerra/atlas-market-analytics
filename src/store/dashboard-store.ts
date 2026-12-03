import { create } from "zustand";
import type { MarketInstrument, MarketSymbol, Timeframe } from "@/features/market/domain/market.types";
import { MARKET_CATALOG, isBinanceSupportedSymbol } from "@/features/market/domain/market.types";
import type { MarketDataProviderId } from "@/features/market/domain/market-data-provider";

const CRYPTO_MARKET_PROVIDER_IDS: readonly MarketDataProviderId[] = [
  "binance-spot",
  "bybit-spot",
  "okx-spot",
  "bingx-spot",
  "binance-usdm-futures",
  "bybit-linear",
  "okx-swap",
  "bingx-swap",
];

interface DashboardState {
  selectedSymbol: MarketSymbol;
  selectedInstrument: MarketInstrument;
  timeframe: Timeframe;
  providerId: MarketDataProviderId;
  setSelectedSymbol: (symbol: MarketSymbol) => void;
  setSelectedInstrument: (instrument: MarketInstrument, providerId: MarketDataProviderId) => void;
  setTimeframe: (timeframe: Timeframe) => void;
  setProviderId: (providerId: MarketDataProviderId) => void;
}

export const useDashboardStore = create<DashboardState>((set, get) => ({
  selectedSymbol: "BTCUSD",
  selectedInstrument: MARKET_CATALOG[0],
  timeframe: "1D",
  providerId: "binance-spot",
  setSelectedSymbol: (selectedSymbol) => {
    const instrument = MARKET_CATALOG.find((item) => item.symbol === selectedSymbol);
    set({
      selectedSymbol,
      ...(instrument ? { selectedInstrument: instrument } : {}),
      providerId: isBinanceSupportedSymbol(selectedSymbol)
        ? CRYPTO_MARKET_PROVIDER_IDS.includes(get().providerId) ? get().providerId : "binance-spot"
        : "mock",
    });
  },
  setSelectedInstrument: (selectedInstrument, providerId) => set({
    selectedSymbol: selectedInstrument.symbol,
    selectedInstrument,
    providerId,
    ...(providerId === "alpha-vantage" ? { timeframe: "1D" as const } : {}),
  }),
  setTimeframe: (timeframe) => set({ timeframe }),
  setProviderId: (providerId) => set({ providerId, ...(providerId === "alpha-vantage" ? { timeframe: "1D" as const } : {}) }),
}));
