import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MarketWatchlist } from "./market-watchlist";
import { useDashboardStore } from "@/store/dashboard-store";
import { MARKET_CATALOG } from "@/features/market/domain/market.types";
import type { MarketStreamQuote } from "@/features/market/domain/market-stream.types";

type StreamState = { quote: MarketStreamQuote | null; status: "disabled" | "connecting" | "live" | "reconnecting" | "error"; error: string | null };

const { useMarketStreamMock } = vi.hoisted(() => ({ useMarketStreamMock: vi.fn<() => StreamState>(() => ({ quote: null, status: "disabled", error: null })) }));
vi.mock("@/features/market/hooks/use-market-stream", () => ({ useMarketStream: useMarketStreamMock }));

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
    useMarketStreamMock.mockReturnValue({ quote: null, status: "disabled", error: null });
    useDashboardStore.setState({
      selectedSymbol: "BTCUSD",
      selectedInstrument: MARKET_CATALOG[0],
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
    useDashboardStore.setState({ selectedSymbol: "ETHUSD", selectedInstrument: MARKET_CATALOG[1] });

    render(<MarketWatchlist />);

    expect(screen.getByText("ETHUSD")).toBeInTheDocument();
    expect(screen.queryByText("Public spot data · Quote USDT · Volume USDT")).not.toBeInTheDocument();
    expect(screen.getByText("Awaiting Binance Spot · No live snapshot for this instrument")).toBeInTheDocument();
    expect(screen.getByText("CONNECTING BINANCE SPOT")).toBeInTheDocument();
    expect(screen.getAllByText("ATLAS DEMO")).toHaveLength(5);
  });

  it("renders the selected CFD quote from the live broker stream", () => {
    const cfdInstrument = {
      symbol: "AAPL_CFD", ticker: "AAPL_CFD", name: "Apple CFD", category: "CFD" as const,
      productType: "cfd" as const, quoteCurrency: "USD", volumeCurrency: "USD",
      price: 0, changePercent: 0, volume24h: 0, marketCap: 0,
      exchange: "CAPITAL.COM", providerSymbol: "AAPL_CFD",
    };
    useDashboardStore.setState({
      selectedSymbol: "AAPL_CFD",
      selectedInstrument: cfdInstrument,
      providerId: "capital-com",
    });
    useMarketStreamMock.mockReturnValue({
      quote: {
        providerId: "capital-com", symbol: "AAPL_CFD", bid: 202, ask: 204,
        price: 203, timestamp: 1_796_169_600_000,
      },
      status: "live",
      error: null,
    });

    render(<MarketWatchlist />);

    expect(screen.getByText("LIVE STREAM")).toBeInTheDocument();
    expect(screen.getByText("Live broker stream · Quote USD")).toBeInTheDocument();
    expect(screen.queryByText("Awaiting Capital.com · No live snapshot for this instrument")).not.toBeInTheDocument();
  });


  it("shows Google Finance and Yahoo Finance as external references for equities", () => {
    useDashboardStore.setState({
      selectedSymbol: "AAPL",
      selectedInstrument: {
        symbol: "AAPL", ticker: "AAPL", name: "Apple Inc.", category: "Equity", productType: "equity",
        quoteCurrency: "USD", volumeCurrency: "USD", price: 0, changePercent: 0, volume24h: 0, marketCap: 0,
        exchange: "NASDAQ", providerSymbol: "AAPL",
      },
      providerId: "twelve-data",
    });

    render(<MarketWatchlist />);

    expect(screen.getByRole("link", { name: /Google Finance/ })).toHaveAttribute(
      "href", "https://www.google.com/finance/quote/AAPL:NASDAQ",
    );
    expect(screen.getByRole("link", { name: /Yahoo Finance/ })).toHaveAttribute(
      "href", "https://finance.yahoo.com/lookup/?s=AAPL",
    );
    expect(screen.getByText("REFERENCE PAGES · NOT DATA FEEDS")).toBeInTheDocument();
  });

});
