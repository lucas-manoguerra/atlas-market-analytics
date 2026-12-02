import { describe, expect, it } from "vitest";
import { createMarketSnapshot } from "./mock-market-data";
import { isBinanceSupportedSymbol } from "./market.types";
import { isMarketSnapshot, isMarketSymbol, isTimeframe } from "./market.types";

describe("market domain validators", () => {
  it("marks only supported crypto spot aliases for Binance", () => {
    expect(isBinanceSupportedSymbol("BTCUSD")).toBe(true);
    expect(isBinanceSupportedSymbol("ETHUSD")).toBe(true);
    expect(isBinanceSupportedSymbol("SOLUSD")).toBe(true);
    expect(isBinanceSupportedSymbol("AAPL")).toBe(false);
    expect(isBinanceSupportedSymbol("EURUSD")).toBe(false);
  });

  it("accepts safe provider-native symbols without accepting query injection", () => {
    expect(isMarketSymbol("BTCUSD")).toBe(true);
    expect(isMarketSymbol("EURUSD")).toBe(true);
    expect(isMarketSymbol("BTC")).toBe(true);
    expect(isMarketSymbol("QQQ")).toBe(true);
    expect(isMarketSymbol("AAPL:NASDAQ")).toBe(true);
    expect(isMarketSymbol("AAPL&apikey=secret")).toBe(false);
    expect(isMarketSymbol(null)).toBe(false);
  });

  it("accepts only supported timeframes", () => {
    expect(isTimeframe("1H")).toBe(true);
    expect(isTimeframe("1D")).toBe(true);
    expect(isTimeframe("30m")).toBe(false);
    expect(isTimeframe(null)).toBe(false);
  });

  it("validates a complete market snapshot", () => {
    const snapshot = createMarketSnapshot("BTCUSD", "1D", Date.UTC(2026, 11, 2));
    expect(isMarketSnapshot(snapshot)).toBe(true);
    expect(isMarketSnapshot(null)).toBe(false);
    expect(isMarketSnapshot("not an object")).toBe(false);
  });

  it("rejects snapshots with invalid fields or candle data", () => {
    const snapshot = createMarketSnapshot("ETHUSD", "4H", Date.UTC(2026, 11, 2));
    const invalidSymbol: unknown = { ...snapshot, symbol: "BAD%SYMBOL" };
    const invalidPrice: unknown = { ...snapshot, price: "not-a-number" };
    const invalidCandle: unknown = {
      ...snapshot,
      candles: [{ ...snapshot.candles[0], close: "not-a-number" }],
    };

    expect(isMarketSnapshot(invalidSymbol)).toBe(false);
    expect(isMarketSnapshot(invalidPrice)).toBe(false);
    expect(isMarketSnapshot(invalidCandle)).toBe(false);
  });
});
