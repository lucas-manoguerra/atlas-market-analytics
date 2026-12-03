"use client";

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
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
  CandlestickChart: ({ onPriceScaleContextMenu }: { onPriceScaleContextMenu?: (position: { x: number; y: number }) => void }) => (
    <button type="button" aria-label="Test price axis" onContextMenu={(event) => { event.preventDefault(); onPriceScaleContextMenu?.({ x: 500, y: 200 }); }} />
  ),
}));

describe("TradingWorkspace provider selection", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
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

  it("switches the workspace theme and persists the selected appearance", async () => {
    const user = userEvent.setup();
    render(<TradingWorkspace />);

    expect(document.querySelector(".trading-terminal")).toHaveAttribute("data-theme", "dark");
    await user.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(document.querySelector(".trading-terminal")).toHaveAttribute("data-theme", "light");
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(localStorage.getItem("atlas.theme")).toBe("light");
    expect(screen.getByRole("button", { name: "Switch to dark theme" })).toBeInTheDocument();
  });

  it("restores the saved light theme on a fresh workspace mount", () => {
    localStorage.setItem("atlas.theme", "light");
    render(<TradingWorkspace />);

    expect(document.querySelector(".trading-terminal")).toHaveAttribute("data-theme", "light");
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(screen.getByRole("button", { name: "Switch to dark theme" })).toBeInTheDocument();
  });

  it("opens chart settings from the chart toolbar and closes without applying", async () => {
    const user = userEvent.setup();
    render(<TradingWorkspace />);

    const settingsButton = screen.getByRole("button", { name: "Chart settings" });
    await user.click(settingsButton);
    expect(screen.getByRole("dialog", { name: "Chart settings" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog", { name: "Chart settings" })).not.toBeInTheDocument();
    expect(settingsButton).toHaveFocus();
  });

  it("persists price-axis context actions and opens the Scales settings category", async () => {
    const user = userEvent.setup();
    render(<TradingWorkspace />);

    fireEvent.contextMenu(screen.getByRole("button", { name: "Test price axis" }));
    expect(screen.getByRole("menu", { name: "Price scale options" })).toBeInTheDocument();
    await user.click(screen.getByRole("menuitemradio", { name: /Percentage/ }));
    expect(JSON.parse(localStorage.getItem("atlas.chart-settings") ?? "{}")).toMatchObject({
      scales: { price: { mode: "percentage" } },
    });

    fireEvent.contextMenu(screen.getByRole("button", { name: "Test price axis" }));
    await user.click(screen.getByRole("menuitem", { name: /More settings/ }));
    expect(screen.getByRole("dialog", { name: "Chart settings" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Price scale" })).toBeInTheDocument();
  });

  it("applies Status Line visibility preferences to live chart header fields", async () => {
    const user = userEvent.setup();
    render(<TradingWorkspace />);

    await user.click(screen.getByRole("button", { name: "Indicators" }));
    await user.click(screen.getByRole("checkbox", { name: /Moving average/ }));
    expect(screen.getByText("SMA 20")).toBeInTheDocument();
    expect(screen.getByText("VOL 24H")).toBeInTheDocument();
    expect(document.querySelector(".terminal-ohlc")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Chart settings" }));
    await user.click(screen.getByRole("button", { name: "Status line" }));
    await user.click(screen.getByRole("checkbox", { name: "OHLC values" }));
    await user.click(screen.getByRole("checkbox", { name: "24-hour volume" }));
    await user.click(screen.getByRole("checkbox", { name: "Active indicator values" }));
    await user.click(screen.getByRole("button", { name: "Apply" }));

    expect(document.querySelector(".terminal-ohlc")).not.toBeInTheDocument();
    expect(screen.queryByText("VOL 24H")).not.toBeInTheDocument();
    expect(screen.queryByText("SMA 20")).not.toBeInTheDocument();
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

  it("restricts Alpha Vantage chart controls to daily and weekly intervals", () => {
    useDashboardStore.setState({
      selectedSymbol: "SPY",
      selectedInstrument: {
        symbol: "SPY", ticker: "SPY", name: "SPDR S&P 500 ETF Trust", category: "Equity", productType: "etf",
        quoteCurrency: "USD", volumeCurrency: "USD", price: 0, changePercent: 0, volume24h: 0, marketCap: 0,
        marketRegion: "United States", providerSymbol: "SPY",
      },
      providerId: "alpha-vantage",
      timeframe: "1D",
    });
    render(<TradingWorkspace />);
    const timeframeNav = within(screen.getByRole("navigation", { name: "Chart timeframe" }));
    expect(timeframeNav.getByRole("button", { name: "1D" })).not.toBeDisabled();
    expect(timeframeNav.getByRole("button", { name: "1W" })).not.toBeDisabled();
    expect(timeframeNav.getByRole("button", { name: "15m" })).toBeDisabled();
    expect(timeframeNav.getByRole("button", { name: "1H" })).toBeDisabled();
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
