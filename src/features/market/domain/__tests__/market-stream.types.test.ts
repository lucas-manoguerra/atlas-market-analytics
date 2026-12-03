import { describe, expect, it } from "vitest";
import { applyMarketStreamQuote, isMarketStreamQuote, type MarketStreamQuote } from "../market-stream.types";
import type { Candle } from "../market.types";

const candles: Candle[] = [
  { time: 1_796_169_600, open: 100, high: 105, low: 98, close: 103, volume: 12 },
];
const quote: MarketStreamQuote = {
  providerId: "capital-com",
  symbol: "AAPL_CFD",
  bid: 105,
  ask: 107,
  price: 106,
  timestamp: 1_796_169_630_000,
};

describe("market stream domain", () => {
  it("updates the current candle without changing its open or volume", () => {
    expect(applyMarketStreamQuote(candles, quote, "1m")).toEqual({
      time: 1_796_169_600, open: 100, high: 106, low: 98, close: 106, volume: 12,
    });
  });

  it("creates the next candle when the stream crosses the timeframe boundary", () => {
    const nextQuote = { ...quote, timestamp: 1_796_169_660_000, price: 108 };
    expect(applyMarketStreamQuote(candles, nextQuote, "1m")).toEqual({
      time: 1_796_169_660, open: 108, high: 108, low: 108, close: 108, volume: 0,
    });
  });

  it("ignores out-of-order quotes and missing candle history", () => {
    expect(applyMarketStreamQuote(candles, { ...quote, timestamp: 1_796_169_590_000 }, "1m")).toBeNull();
    expect(applyMarketStreamQuote([], quote, "1m")).toBeNull();
  });

  it("aligns weekly candles to Monday UTC", () => {
    const friday = Date.parse("2026-12-04T14:00:00Z");
    const monday = Math.floor(Date.parse("2026-11-30T00:00:00Z") / 1_000);
    const result = applyMarketStreamQuote(
      [{ time: monday, open: 1, high: 1, low: 1, close: 1, volume: 0 }],
      { ...quote, timestamp: friday, price: 2 },
      "1W",
    );
    expect(result?.time).toBe(monday);
  });

  it("validates stream quotes before applying them", () => {
    expect(isMarketStreamQuote(quote)).toBe(true);
    expect(isMarketStreamQuote({ ...quote, providerId: "binance-spot", symbol: "BTCUSDT" })).toBe(true);
    expect(isMarketStreamQuote({ ...quote, providerId: "bingx-swap", symbol: "BTC-USDT" })).toBe(true);
    expect(isMarketStreamQuote({ ...quote, ask: 100 })).toBe(false);
    expect(isMarketStreamQuote({ ...quote, providerId: "unknown" })).toBe(false);
  });
});
