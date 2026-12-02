import type { MarketDataProvider, MarketDataRequest } from "../domain/market-data-provider";
import {
  BINANCE_SUPPORTED_SYMBOLS,
  MARKET_CATALOG,
  type Candle,
  type MarketSnapshot,
  type Timeframe,
} from "../domain/market.types";

const BINANCE_BASE_URL = "https://data-api.binance.vision";
const DEFAULT_CANDLE_LIMIT = 160;
const MAX_CANDLE_LIMIT = 500;
const REQUEST_TIMEOUT_MS = 8_000;

const BINANCE_SYMBOLS: Record<(typeof BINANCE_SUPPORTED_SYMBOLS)[number], string> = {
  BTCUSD: "BTCUSDT",
  ETHUSD: "ETHUSDT",
  SOLUSD: "SOLUSDT",
};

const BINANCE_INTERVALS: Record<Timeframe, string> = {
  "1m": "1m",
  "5m": "5m",
  "15m": "15m",
  "1H": "1h",
  "4H": "4h",
  "1D": "1d",
  "1W": "1w",
};

export class BinanceSpotApiError extends Error {
  constructor(
    message: string,
    public readonly upstreamStatus: number,
    public readonly retryAfter: string | null = null,
  ) {
    super(message);
    this.name = "BinanceSpotApiError";
  }
}

type Fetcher = typeof fetch;

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new BinanceSpotApiError("Binance returned an unexpected JSON object", 502);
  }

  return value as Record<string, unknown>;
}

function readFiniteNumber(value: unknown, field: string): number {
  const parsed = typeof value === "number"
    ? value
    : typeof value === "string" && value.trim().length > 0
      ? Number(value)
      : Number.NaN;

  if (!Number.isFinite(parsed)) {
    throw new BinanceSpotApiError(`Binance returned an invalid ${field}`, 502);
  }

  return parsed;
}

function parseTicker(payload: unknown, expectedSymbol: string): {
  price: number;
  changePercent: number;
  quoteVolume: number;
} {
  const record = asRecord(payload);

  if (record.symbol !== expectedSymbol) {
    throw new BinanceSpotApiError("Binance ticker symbol did not match the requested market", 502);
  }

  const price = readFiniteNumber(record.lastPrice, "last price");
  const changePercent = readFiniteNumber(record.priceChangePercent, "24h percentage change");
  const quoteVolume = readFiniteNumber(record.quoteVolume, "24h quote volume");

  if (price <= 0 || quoteVolume < 0) {
    throw new BinanceSpotApiError("Binance returned out-of-range ticker values", 502);
  }

  return { price, changePercent, quoteVolume };
}

function parseCandles(payload: unknown): Candle[] {
  if (!Array.isArray(payload) || payload.length === 0) {
    throw new BinanceSpotApiError("Binance returned no candlestick data", 502);
  }

  const candles = payload.map((row, index): Candle => {
    if (!Array.isArray(row) || row.length < 6) {
      throw new BinanceSpotApiError(`Binance returned an invalid candle at index ${index}`, 502);
    }

    const openTimeMs = readFiniteNumber(row[0], "candle timestamp");
    const open = readFiniteNumber(row[1], "candle open");
    const high = readFiniteNumber(row[2], "candle high");
    const low = readFiniteNumber(row[3], "candle low");
    const close = readFiniteNumber(row[4], "candle close");
    const volume = readFiniteNumber(row[5], "candle volume");

    if (
      openTimeMs <= 0 ||
      open <= 0 ||
      high < Math.max(open, close) ||
      low > Math.min(open, close) ||
      low <= 0 ||
      volume < 0
    ) {
      throw new BinanceSpotApiError(`Binance returned invalid OHLCV values at index ${index}`, 502);
    }

    return {
      time: Math.floor(openTimeMs / 1_000),
      open,
      high,
      low,
      close,
      volume,
    };
  });

  for (let index = 1; index < candles.length; index += 1) {
    const previous = candles[index - 1];
    const current = candles[index];

    if (!previous || !current || current.time <= previous.time) {
      throw new BinanceSpotApiError("Binance candles are not in chronological order", 502);
    }
  }

  return candles;
}

async function requestJson(fetcher: Fetcher, path: string, params: URLSearchParams): Promise<unknown> {
  const url = new URL(path, BINANCE_BASE_URL);
  url.search = params.toString();

  let response: Response;
  try {
    response = await fetcher(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error: unknown) {
    const message = error instanceof Error && error.name === "TimeoutError"
      ? "Binance market data request timed out"
      : "Unable to reach the Binance public market data API";

    throw new BinanceSpotApiError(message, 502);
  }

  if (!response.ok) {
    const retryAfter = response.headers.get("retry-after");
    const message = response.status === 429 || response.status === 418
      ? "Binance market data rate limit reached. Requests have been paused; retry later."
      : `Binance public API returned HTTP ${response.status}`;

    throw new BinanceSpotApiError(message, response.status, retryAfter);
  }

  try {
    const payload: unknown = await response.json();
    return payload;
  } catch {
    throw new BinanceSpotApiError("Binance returned an unreadable JSON response", 502);
  }
}

export function createBinanceSpotAdapter(fetcher: Fetcher = fetch): MarketDataProvider {
  return {
    id: "binance-spot",
    displayName: "Binance Spot",
    assetClasses: ["crypto"],
    capabilities: ["rest", "historical", "snapshots"],
    supportedSymbols: BINANCE_SUPPORTED_SYMBOLS,
    async getSnapshot(request: MarketDataRequest): Promise<MarketSnapshot> {
      const providerSymbol = BINANCE_SYMBOLS[request.symbol as keyof typeof BINANCE_SYMBOLS];

      if (!providerSymbol) {
        throw new BinanceSpotApiError(`Binance Spot does not support ${request.symbol}`, 422);
      }

      const instrument = MARKET_CATALOG.find((item) => item.symbol === request.symbol);
      if (!instrument) {
        throw new BinanceSpotApiError(`Unknown Atlas market symbol: ${request.symbol}`, 422);
      }

      const requestedLimit = request.limit ?? DEFAULT_CANDLE_LIMIT;
      const safeLimit = Number.isFinite(requestedLimit)
        ? Math.floor(requestedLimit)
        : DEFAULT_CANDLE_LIMIT;
      const limit = Math.min(MAX_CANDLE_LIMIT, Math.max(1, safeLimit));
      const interval = BINANCE_INTERVALS[request.timeframe];

      const [tickerPayload, candlesPayload] = await Promise.all([
        requestJson(fetcher, "/api/v3/ticker/24hr", new URLSearchParams({ symbol: providerSymbol })),
        requestJson(
          fetcher,
          "/api/v3/klines",
          new URLSearchParams({
            symbol: providerSymbol,
            interval,
            limit: String(limit),
          }),
        ),
      ]);

      const ticker = parseTicker(tickerPayload, providerSymbol);
      const candles = parseCandles(candlesPayload);

      return {
        ...instrument,
        name: `${instrument.name.split(" / ")[0]} / Tether (USDT)`,
        ticker: providerSymbol,
        quoteCurrency: "USDT",
        price: ticker.price,
        changePercent: ticker.changePercent,
        volume24h: ticker.quoteVolume,
        marketCap: 0,
        candles,
      };
    },
  };
}

export const binanceSpotAdapter = createBinanceSpotAdapter();
