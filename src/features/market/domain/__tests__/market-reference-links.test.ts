import { describe, expect, it } from "vitest";
import { buildMarketReferenceLinks } from "../market-reference-links";
import type { MarketInstrument } from "../market.types";

const equity: MarketInstrument = {
  symbol: "AAPL", ticker: "AAPL", name: "Apple Inc.", category: "Equity", productType: "equity",
  quoteCurrency: "USD", volumeCurrency: "USD", price: 0, changePercent: 0, volume24h: 0, marketCap: 0,
  exchange: "NASDAQ", providerSymbol: "AAPL",
};

describe("market reference links", () => {
  it("builds a Google Finance quote page and Yahoo Finance lookup page for listed equities", () => {
    expect(buildMarketReferenceLinks(equity)).toEqual([
      { id: "google-finance", label: "Google Finance", href: "https://www.google.com/finance/quote/AAPL:NASDAQ" },
      { id: "yahoo-finance", label: "Yahoo Finance", href: "https://finance.yahoo.com/lookup/?s=AAPL" },
    ]);
  });

  it("uses the provider-native symbol and a safe Google Finance fallback for unknown exchanges", () => {
    const links = buildMarketReferenceLinks({ ...equity, ticker: "AAPL", providerSymbol: "BRK.B", exchange: "United States" });
    expect(links[0]?.href).toBe("https://www.google.com/finance/");
    expect(links[1]?.href).toBe("https://finance.yahoo.com/lookup/?s=BRK.B");
  });

  it("does not present Google or Yahoo as data providers for CFDs, crypto or FX", () => {
    expect(buildMarketReferenceLinks({ ...equity, productType: "cfd", category: "CFD" })).toEqual([]);
    expect(buildMarketReferenceLinks({ ...equity, productType: "spot", category: "Crypto" })).toEqual([]);
    expect(buildMarketReferenceLinks({ ...equity, productType: "forex", category: "Forex" })).toEqual([]);
  });

  it("supports ETF reference pages", () => {
    expect(buildMarketReferenceLinks({ ...equity, symbol: "SPY", ticker: "SPY", productType: "etf" })).toHaveLength(2);
  });
});
