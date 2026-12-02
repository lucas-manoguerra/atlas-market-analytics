import { describe, expect, it } from "vitest";
import { createMarketSnapshot } from "./mock-market-data";
import { isMarketSnapshot, isMarketSymbol, isTimeframe } from "./market.types";

describe("market domain validators", () => {
  it("accepts only supported market symbols", () => {
    expect(isMarketSymbol("BTCUSD")).toBe(true);
    expect(isMarketSymbol("EURUSD")).toBe(true);
    expect(isMarketSymbol("BTC")).toBe(false);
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
    const invalidSymbol: unknown = { ...snapshot, symbol: "UNKNOWN" };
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
