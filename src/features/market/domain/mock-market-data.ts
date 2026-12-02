import { MARKET_CATALOG, type Candle, type MarketSnapshot, type MarketSymbol, type Timeframe } from "./market.types";

const CANDLE_COUNT = 160;
const TIMEFRAME_SECONDS: Record<Timeframe, number> = {
  "1m": 60,
  "5m": 5 * 60,
  "15m": 15 * 60,
  "1H": 60 * 60,
  "4H": 4 * 60 * 60,
  "1D": 24 * 60 * 60,
  "1W": 7 * 24 * 60 * 60,
};

function roundPrice(value: number): number {
  return Number(value.toFixed(value < 10 ? 5 : 2));
}

export function createMockCandles(symbol: MarketSymbol, timeframe: Timeframe, now = Date.now()): Candle[] {
  const instrument = MARKET_CATALOG.find((item) => item.symbol === symbol);
  if (!instrument) throw new Error(`Unsupported market symbol: ${symbol}`);

  const interval = TIMEFRAME_SECONDS[timeframe];
  const alignedNow = Math.floor(now / 1_000 / interval) * interval;
  const firstTimestamp = alignedNow - (CANDLE_COUNT - 1) * interval;
  const seed = symbol.split("").reduce((total, character) => total + character.charCodeAt(0), 0);
  let previousClose = instrument.price * 0.94;

  const candles = Array.from({ length: CANDLE_COUNT }, (_, index) => {
    const wave = Math.sin(index * 0.19 + seed) * 0.0017 + Math.cos(index * 0.071 + seed * 0.4) * 0.0011;
    const reversion = ((instrument.price - previousClose) / instrument.price) * 0.012;
    const open = previousClose;
    const close = Math.max(0.00001, open * (1 + wave + reversion));
    const spread = open * (0.0012 + Math.abs(Math.sin(index + seed)) * 0.0013);
    const high = Math.max(open, close) + spread;
    const low = Math.max(0.00001, Math.min(open, close) - spread);
    const volume = instrument.volume24h / CANDLE_COUNT * (0.55 + Math.abs(Math.sin(index * 0.37 + seed)));
    previousClose = close;

    return {
      time: firstTimestamp + index * interval,
      open: roundPrice(open),
      high: roundPrice(high),
      low: roundPrice(low),
      close: roundPrice(close),
      volume: Math.round(volume),
    };
  });

  const lastCandle = candles.at(-1);
  if (lastCandle) {
    const close = instrument.price;
    const spread = close * 0.0012;
    lastCandle.close = roundPrice(close);
    lastCandle.high = roundPrice(Math.max(lastCandle.open, close) + spread);
    lastCandle.low = roundPrice(Math.max(0.00001, Math.min(lastCandle.open, close) - spread));
  }

  return candles;
}

export function createMarketSnapshot(symbol: MarketSymbol, timeframe: Timeframe, now = Date.now()): MarketSnapshot {
  const instrument = MARKET_CATALOG.find((item) => item.symbol === symbol);
  if (!instrument) throw new Error(`Unsupported market symbol: ${symbol}`);

  return { ...instrument, providerId: "mock", candles: createMockCandles(symbol, timeframe, now) };
}
