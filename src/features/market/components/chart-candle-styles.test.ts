import { describe, expect, it } from "vitest";
import { createDefaultChartSettings } from "@/features/market/domain/chart-settings/chart-settings.defaults";
import type { Candle } from "@/features/market/domain/market.types";
import { createCandlestickData, createCandlestickPoint, previousCloseForLiveCandle } from "./chart-candle-styles";

const candles: Candle[] = [
  { time: 1, open: 100, high: 112, low: 98, close: 110, volume: 10 },
  { time: 2, open: 110, high: 115, low: 105, close: 108, volume: 12 },
  { time: 3, open: 108, high: 118, low: 107, close: 116, volume: 14 },
];

describe("candlestick style mapping", () => {
  it("preserves OHLC and applies independent bullish/bearish body, border and wick colors", () => {
    const settings = createDefaultChartSettings().symbol;
    settings.candles.body = { enabled: true, colors: { up: "#112233", down: "#445566" } };
    settings.candles.borders = { enabled: true, colors: { up: "#223344", down: "#556677" } };
    settings.candles.wicks = { enabled: true, colors: { up: "#334455", down: "#667788" } };

    const points = createCandlestickData(candles, settings);
    expect(points[0]).toMatchObject({ open: 100, high: 112, low: 98, close: 110, color: "#112233", borderColor: "#223344", wickColor: "#334455" });
    expect(points[1]).toMatchObject({ open: 110, high: 115, low: 105, close: 108, color: "#445566", borderColor: "#556677", wickColor: "#667788" });
    expect(points[2]).toMatchObject({ open: 108, high: 118, low: 107, close: 116, color: "#112233" });
  });

  it("colors bars against previous close only when enabled", () => {
    const settings = createDefaultChartSettings().symbol;
    settings.colorBarsByPreviousClose = true;
    const point = createCandlestickPoint(candles[1]!, settings, candles[0]!.close);
    expect(point.color).toBe("#f23645");
    expect(point.open).toBe(110);
    expect(point.close).toBe(108);
  });

  it("leaves native directional defaults intact when custom styling is disabled", () => {
    const point = createCandlestickData(candles, createDefaultChartSettings().symbol)[0];
    expect(point).not.toHaveProperty("color");
    expect(point).not.toHaveProperty("borderColor");
    expect(point).not.toHaveProperty("wickColor");
  });

  it("finds the preceding candle close for a live update without mutating source data", () => {
    const before = structuredClone(candles);
    expect(previousCloseForLiveCandle(candles, { ...candles[2]!, close: 117 })).toBe(108);
    expect(previousCloseForLiveCandle(candles, { ...candles[2]!, time: 4 })).toBe(116);
    expect(candles).toEqual(before);
  });
});
