import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MarketWatchlist } from "./market-watchlist";
import { useDashboardStore } from "@/store/dashboard-store";

vi.mock("@/features/market/hooks/use-market-data", () => ({
  useMarketData: () => ({
    data: {
      symbol: "BTCUSD",
      ticker: "BTCUSDT",
      name: "Bitcoin / Tether (USDT)",
      category: "Crypto",
      productType: "spot",
      providerId: "binance-spot",
      quoteCurrency: "USDT",
      volumeCurrency: "USDT",
      price: 59_731.97,
      changePercent: -1.77,
      volume24h: 123_456_789,
      marketCap: 0,
      candles: [],
    },
  }),
}));

describe("MarketWatchlist live data labels", () => {
  beforeEach(() => {
    useDashboardStore.setState({
      selectedSymbol: "BTCUSD",
      timeframe: "1D",
      providerId: "binance-spot",
    });
  });

  it("labels only the selected Binance-backed symbol as live", () => {
    render(<MarketWatchlist />);

    expect(screen.getByText("BTCUSDT")).toBeInTheDocument();
    expect(screen.getByText("BINANCE SPOT")).toBeInTheDocument();
    expect(screen.getAllByText("ATLAS DEMO")).toHaveLength(5);
    expect(screen.getByText("Public spot data · Quote USDT · Volume USDT")).toBeInTheDocument();
    expect(screen.getByText("USDT 59,731.97")).toBeInTheDocument();
  });

  it("does not reuse a previous symbol snapshot for the selected instrument", () => {
    useDashboardStore.setState({ selectedSymbol: "ETHUSD" });

    render(<MarketWatchlist />);

    expect(screen.getByText("ETHUSD")).toBeInTheDocument();
    expect(screen.queryByText("Public spot data · Quote USDT · Volume USDT")).not.toBeInTheDocument();
    expect(screen.getByText("Atlas Demo fallback · Connecting to Binance Spot")).toBeInTheDocument();
    expect(screen.getAllByText("ATLAS DEMO")).toHaveLength(6);
  });
});
