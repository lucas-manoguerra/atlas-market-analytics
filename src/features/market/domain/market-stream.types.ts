import type { Candle } from "./market.types";

export type StreamingProviderId =
  | "capital-com" | "oanda-v20"
  | "binance-spot" | "binance-usdm-futures"
  | "bybit-spot" | "bybit-linear"
  | "okx-spot" | "okx-swap"
  | "bingx-spot" | "bingx-swap" | "bitunix-futures";

export type MarketStreamConnectionStatus = "connecting" | "live" | "reconnecting" | "error";

export interface MarketStreamQuote {
  providerId: StreamingProviderId;
  symbol: string;
  bid: number;
  ask: number;
  price: number;
  timestamp: number;
}

const TIMEFRAME_SECONDS: Record<string, number> = {
  "1m": 60,
  "5m": 300,
  "15m": 900,
  "1H": 3_600,
  "4H": 14_400,
  "1D": 86_400,
};

export function applyMarketStreamQuote(
  candles: readonly Candle[],
  quote: MarketStreamQuote,
  timeframe: string,
): Candle | null {
  const last = candles.at(-1);
  if (!last || !Number.isFinite(quote.timestamp) || quote.timestamp <= 0 || quote.price <= 0) return null;
  const interval = TIMEFRAME_SECONDS[timeframe] ?? 604_800;
  const timestampSeconds = Math.floor(quote.timestamp / 1_000);
  const elapsed = timestampSeconds - last.time;
  if (elapsed < 0) return null;
  const bucket = last.time + Math.floor(elapsed / interval) * interval;
  if (bucket === last.time) {
    return {
      ...last,
      high: Math.max(last.high, quote.price),
      low: Math.min(last.low, quote.price),
      close: quote.price,
    };
  }
  return {
    time: bucket,
    open: quote.price,
    high: quote.price,
    low: quote.price,
    close: quote.price,
    volume: 0,
  };
}

export function isMarketStreamQuote(value: unknown): value is MarketStreamQuote {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (candidate.providerId === "capital-com" || candidate.providerId === "oanda-v20" ||
    candidate.providerId === "binance-spot" || candidate.providerId === "binance-usdm-futures" ||
    candidate.providerId === "bybit-spot" || candidate.providerId === "bybit-linear" ||
    candidate.providerId === "okx-spot" || candidate.providerId === "okx-swap" ||
    candidate.providerId === "bingx-spot" || candidate.providerId === "bingx-swap" || candidate.providerId === "bitunix-futures") &&
    typeof candidate.symbol === "string" &&
    typeof candidate.bid === "number" && Number.isFinite(candidate.bid) && candidate.bid > 0 &&
    typeof candidate.ask === "number" && Number.isFinite(candidate.ask) && candidate.ask >= candidate.bid &&
    typeof candidate.price === "number" && Number.isFinite(candidate.price) && candidate.price > 0 &&
    typeof candidate.timestamp === "number" && Number.isFinite(candidate.timestamp) && candidate.timestamp > 0;
}
