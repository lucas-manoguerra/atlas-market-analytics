import type { CandlestickData, UTCTimestamp } from "lightweight-charts";
import type { Candle } from "@/features/market/domain/market.types";
import type { SymbolChartSettings } from "@/features/market/domain/chart-settings/chart-settings.types";

export type CandlestickStyleSettings = Pick<SymbolChartSettings, "candles" | "colorBarsByPreviousClose">;

export const DEFAULT_CANDLE_COLORS = {
  up: "#089981",
  down: "#f23645",
} as const;

function candleDirection(candle: Candle, previousClose: number | null, compareWithPreviousClose: boolean): "up" | "down" {
  const comparison = compareWithPreviousClose && previousClose !== null ? previousClose : candle.open;
  return candle.close >= comparison ? "up" : "down";
}

export function createCandlestickPoint(
  candle: Candle,
  settings: CandlestickStyleSettings,
  previousClose: number | null,
): CandlestickData<UTCTimestamp> {
  const direction = candleDirection(candle, previousClose, settings.colorBarsByPreviousClose);
  const hasCustomColors = settings.candles.body.enabled || settings.candles.borders.enabled || settings.candles.wicks.enabled;
  const shouldSetPointColors = hasCustomColors || settings.colorBarsByPreviousClose;
  const colors = {
    body: settings.candles.body.enabled ? settings.candles.body.colors[direction] : DEFAULT_CANDLE_COLORS[direction],
    border: settings.candles.borders.enabled ? settings.candles.borders.colors[direction] : DEFAULT_CANDLE_COLORS[direction],
    wick: settings.candles.wicks.enabled ? settings.candles.wicks.colors[direction] : DEFAULT_CANDLE_COLORS[direction],
  };

  return {
    time: candle.time as UTCTimestamp,
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
    ...(shouldSetPointColors ? { color: colors.body, borderColor: colors.border, wickColor: colors.wick } : {}),
  };
}

export function createCandlestickData(candles: readonly Candle[], settings: CandlestickStyleSettings): CandlestickData<UTCTimestamp>[] {
  return candles.map((candle, index) => createCandlestickPoint(candle, settings, index > 0 ? candles[index - 1]?.close ?? null : null));
}

export function previousCloseForLiveCandle(candles: readonly Candle[], liveCandle: Candle): number | null {
  for (let index = candles.length - 1; index >= 0; index -= 1) {
    const candle = candles[index];
    if (candle && candle.time < liveCandle.time) return candle.close;
    if (candle && candle.time === liveCandle.time && index > 0) return candles[index - 1]?.close ?? null;
  }
  return null;
}
