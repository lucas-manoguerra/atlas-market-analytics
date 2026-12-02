"use client";

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TradingWorkspace } from "./trading-workspace";
import { useDashboardStore } from "@/store/dashboard-store";
import { MARKET_CATALOG } from "@/features/market/domain/market.types";

vi.mock("@/features/market/hooks/use-market-data", () => ({
  useMarketData: () => ({
    data: {
      symbol: "BTCUSD",
      ticker: "BTCUSDT",
      name: "Bitcoin / U.S. Dollar",
      category: "Crypto",
      productType: "spot",
      providerId: "binance-spot",
      quoteCurrency: "USDT",
      volumeCurrency: "USDT",
      price: 59_731.97,
      changePercent: -1.77,
      volume24h: 123_456_789,
      marketCap: 0,
      candles: [{
        time: 1_796_169_600,
        open: 59_000,
        high: 60_000,
        low: 58_000,
        close: 59_731.97,
        volume: 120,
      }],
    },
    error: undefined,
    isLoading: false,
  }),
}));

vi.mock("@/features/market/components/candlestick-chart", () => ({
  CandlestickChart: () => null,
}));

describe("TradingWorkspace provider selection", () => {
  beforeEach(() => {
    useDashboardStore.setState({
      selectedSymbol: "BTCUSD",
      selectedInstrument: MARKET_CATALOG[0],
      timeframe: "1D",
      providerId: "binance-spot",
    });
  });

  it("starts with Binance Spot and labels the USDT quote currency explicitly", () => {
    render(<TradingWorkspace />);

    expect(screen.getByRole("combobox", { name: "Market data provider" })).toHaveValue("binance-spot");
    expect(screen.getAllByText("BTCUSDT").length).toBeGreaterThan(0);
    expect(screen.getByText("PUBLIC MARKET DATA")).toBeInTheDocument();
    expect(screen.getAllByText("USDT 59,731.97").length).toBeGreaterThan(0);
    expect(screen.getByText("QUOTE: USDT")).toBeInTheDocument();
  });

  it("allows switching to the deterministic Atlas Demo feed", async () => {
    const user = userEvent.setup();
    render(<TradingWorkspace />);

    const providerSelect = screen.getByRole("combobox", { name: "Market data provider" });
    await user.selectOptions(providerSelect, "mock");

    expect(providerSelect).toHaveValue("mock");
    expect(useDashboardStore.getState().providerId).toBe("mock");
    expect(screen.getAllByText("SIMULATED DATA").length).toBeGreaterThan(0);
  });

  it("selects the Twelve Data provider for a provider-native ETF and avoids demo prices", () => {
    useDashboardStore.setState({
      selectedSymbol: "QQQ",
      selectedInstrument: {
        symbol: "QQQ", ticker: "QQQ", name: "Invesco QQQ Trust", category: "Equity", productType: "etf",
        quoteCurrency: "USD", volumeCurrency: "USD", price: 0, changePercent: 0, volume24h: 0, marketCap: 0,
        exchange: "NASDAQ", providerSymbol: "QQQ",
      },
      providerId: "twelve-data",
    });
    render(<TradingWorkspace />);

    const providerSelect = screen.getByRole("combobox", { name: "Market data provider" });
    expect(providerSelect).toHaveValue("twelve-data");
    expect(screen.getByRole("option", { name: /Twelve Data/ })).not.toBeDisabled();
    expect(screen.getByRole("option", { name: "Binance Spot" })).toBeDisabled();
    expect(screen.getAllByText("Invesco QQQ Trust")).toHaveLength(2);
  });

  it("keeps Binance disabled for symbols outside its supported spot coverage", () => {
    act(() => {
      useDashboardStore.getState().setSelectedSymbol("AAPL");
    });

    render(<TradingWorkspace />);

    expect(screen.getByRole("combobox", { name: "Market data provider" })).toHaveValue("mock");
    expect(screen.getByRole("option", { name: "Binance Spot" })).toBeDisabled();
  });
});
