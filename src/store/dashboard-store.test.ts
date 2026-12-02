import { beforeEach, describe, expect, it } from "vitest";
import { useDashboardStore } from "./dashboard-store";
import { MARKET_CATALOG } from "@/features/market/domain/market.types";

describe("dashboard store", () => {
  beforeEach(() => {
    useDashboardStore.setState({
      selectedSymbol: "BTCUSD",
      selectedInstrument: MARKET_CATALOG[0],
      timeframe: "1D",
      providerId: "binance-spot",
    });
  });

  it("starts with Binance public data selected for the default crypto symbol", () => {
    expect(useDashboardStore.getState().providerId).toBe("binance-spot");
  });

  it("keeps the active Binance provider when selecting another supported crypto market", () => {
    useDashboardStore.getState().setSelectedSymbol("ETHUSD");

    expect(useDashboardStore.getState().selectedSymbol).toBe("ETHUSD");
    expect(useDashboardStore.getState().providerId).toBe("binance-spot");
  });

  it("falls back to the demo provider for unsupported asset classes", () => {
    useDashboardStore.getState().setSelectedSymbol("AAPL");

    expect(useDashboardStore.getState().selectedSymbol).toBe("AAPL");
    expect(useDashboardStore.getState().providerId).toBe("mock");
  });

  it("returns to a compatible crypto provider when selecting a crypto alias from equities", () => {
    useDashboardStore.getState().setSelectedInstrument({
      symbol: "QQQ", ticker: "QQQ", name: "Invesco QQQ Trust", category: "Equity", productType: "etf",
      quoteCurrency: "USD", volumeCurrency: "USD", price: 0, changePercent: 0, volume24h: 0, marketCap: 0,
      exchange: "NASDAQ", providerSymbol: "QQQ",
    }, "twelve-data");
    useDashboardStore.getState().setSelectedSymbol("BTCUSD");
    expect(useDashboardStore.getState().providerId).toBe("binance-spot");
    expect(useDashboardStore.getState().selectedInstrument.symbol).toBe("BTCUSD");
  });

  it("stores a provider-native instrument without mapping it to a crypto alias", () => {
    useDashboardStore.getState().setSelectedInstrument({
      symbol: "QQQ", ticker: "QQQ", name: "Invesco QQQ Trust", category: "Equity", productType: "etf",
      quoteCurrency: "USD", volumeCurrency: "USD", price: 0, changePercent: 0, volume24h: 0, marketCap: 0,
      exchange: "NASDAQ", providerSymbol: "QQQ",
    }, "twelve-data");
    expect(useDashboardStore.getState().selectedSymbol).toBe("QQQ");
    expect(useDashboardStore.getState().selectedInstrument.productType).toBe("etf");
    expect(useDashboardStore.getState().providerId).toBe("twelve-data");
  });

  it("resets to a supported daily timeframe when selecting Alpha Vantage", () => {
    useDashboardStore.getState().setTimeframe("15m");
    useDashboardStore.getState().setSelectedInstrument({
      symbol: "SPY", ticker: "SPY", name: "SPDR S&P 500 ETF Trust", category: "Equity", productType: "etf",
      quoteCurrency: "USD", volumeCurrency: "USD", price: 0, changePercent: 0, volume24h: 0, marketCap: 0,
      marketRegion: "United States", providerSymbol: "SPY",
    }, "alpha-vantage");
    expect(useDashboardStore.getState().timeframe).toBe("1D");
    expect(useDashboardStore.getState().providerId).toBe("alpha-vantage");
  });

  it("allows switching providers explicitly", () => {
    useDashboardStore.getState().setProviderId("mock");

    expect(useDashboardStore.getState().providerId).toBe("mock");
  });
});
