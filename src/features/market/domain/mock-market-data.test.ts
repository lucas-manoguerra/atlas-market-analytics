import { describe, expect, it } from "vitest";
import { createMarketSnapshot, createMockCandles } from "./mock-market-data";

const FIXED_NOW = Date.UTC(2026, 11, 2, 15, 0, 0);

describe("mock market data", () => {
  it("creates a deterministic candle series with valid OHLC values", () => {
    const first = createMockCandles("BTCUSD", "1H", FIXED_NOW);
    const second = createMockCandles("BTCUSD", "1H", FIXED_NOW);

    expect(first).toHaveLength(160);
    expect(first).toEqual(second);

    for (const candle of first) {
      expect(candle.high).toBeGreaterThanOrEqual(Math.max(candle.open, candle.close));
      expect(candle.low).toBeLessThanOrEqual(Math.min(candle.open, candle.close));
      expect(candle.volume).toBeGreaterThan(0);
    }
  });

  it("spaces candles according to the selected timeframe", () => {
    const hourly = createMockCandles("ETHUSD", "1H", FIXED_NOW);
    const daily = createMockCandles("ETHUSD", "1D", FIXED_NOW);

    expect(hourly[1]!.time - hourly[0]!.time).toBe(60 * 60);
    expect(daily[1]!.time - daily[0]!.time).toBe(24 * 60 * 60);
  });

  it("returns market metadata alongside its candles", () => {
    const snapshot = createMarketSnapshot("NVDA", "4H", FIXED_NOW);

    expect(snapshot.name).toBe("NVIDIA Corporation");
    expect(snapshot.symbol).toBe("NVDA");
    expect(snapshot.candles).toHaveLength(160);
    expect(snapshot.candles.at(-1)?.close).toBe(snapshot.price);
  });
});
