import { MARKET_CATALOG, type Candle, type MarketInstrument, type MarketProductType } from "../domain/market.types";
import type { MarketDataRequest } from "../domain/market-data-provider";

export type PublicMarketDataFetcher = typeof fetch;

export class MarketDataProviderApiError extends Error {
  constructor(
    message: string,
    public readonly upstreamStatus: number = 502,
    public readonly retryAfter: string | null = null,
  ) {
    super(message);
    this.name = "MarketDataProviderApiError";
  }
}

export function asRecord(value: unknown, providerName: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new MarketDataProviderApiError(`${providerName} returned an unexpected JSON object`);
  }

  return value as Record<string, unknown>;
}

export function readFiniteNumber(value: unknown, field: string, providerName: string): number {
  const parsed = typeof value === "number"
    ? value
    : typeof value === "string" && value.trim().length > 0
      ? Number(value)
      : Number.NaN;

  if (!Number.isFinite(parsed)) {
    throw new MarketDataProviderApiError(`${providerName} returned an invalid ${field}`);
  }

  return parsed;
}

export async function requestPublicJson(
  fetcher: PublicMarketDataFetcher,
  url: URL,
  providerName: string,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
  } catch (error: unknown) {
    const message = error instanceof Error && error.name === "TimeoutError"
      ? `${providerName} market data request timed out`
      : `Unable to reach the ${providerName} public market data API`;

    throw new MarketDataProviderApiError(message);
  }

  if (!response.ok) {
    const retryAfter = response.headers.get("retry-after");
    const message = response.status === 429 || response.status === 418
      ? `${providerName} market data rate limit reached. Requests have been paused; retry later.`
      : `${providerName} public API returned HTTP ${response.status}`;

    throw new MarketDataProviderApiError(message, response.status, retryAfter);
  }

  try {
    const payload: unknown = await response.json();
    return payload;
  } catch {
    throw new MarketDataProviderApiError(`${providerName} returned an unreadable JSON response`);
  }
}

export function parseCandleRows(
  rows: unknown,
  providerName: string,
  order: "ascending" | "descending" = "ascending",
): Candle[] {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new MarketDataProviderApiError(`${providerName} returned no candlestick data`);
  }

  const orderedRows = order === "descending" ? [...rows].reverse() : rows;
  const candles = orderedRows.map((row, index): Candle => {
    if (!Array.isArray(row) || row.length < 6) {
      throw new MarketDataProviderApiError(`${providerName} returned an invalid candle at index ${index}`);
    }

    const openTimeMs = readFiniteNumber(row[0], "candle timestamp", providerName);
    const open = readFiniteNumber(row[1], "candle open", providerName);
    const high = readFiniteNumber(row[2], "candle high", providerName);
    const low = readFiniteNumber(row[3], "candle low", providerName);
    const close = readFiniteNumber(row[4], "candle close", providerName);
    const volume = readFiniteNumber(row[5], "candle volume", providerName);

    if (
      openTimeMs <= 0 ||
      open <= 0 ||
      high < Math.max(open, close) ||
      low > Math.min(open, close) ||
      low <= 0 ||
      volume < 0
    ) {
      throw new MarketDataProviderApiError(`${providerName} returned invalid OHLCV values at index ${index}`);
    }

    return { time: Math.floor(openTimeMs / 1_000), open, high, low, close, volume };
  });

  for (let index = 1; index < candles.length; index += 1) {
    const previous = candles[index - 1];
    const current = candles[index];

    if (!previous || !current || current.time <= previous.time) {
      throw new MarketDataProviderApiError(`${providerName} candles are not in chronological order`);
    }
  }

  return candles;
}

export function getSafeCandleLimit(requestedLimit: number | undefined, defaultLimit = 160): number {
  const safeLimit = requestedLimit !== undefined && Number.isFinite(requestedLimit)
    ? Math.floor(requestedLimit)
    : defaultLimit;

  return Math.min(500, Math.max(1, safeLimit));
}

export function buildPublicApiUrl(baseUrl: string, path: string, params: URLSearchParams): URL {
  const url = new URL(path, baseUrl);
  url.search = params.toString();
  return url;
}

interface MarketInstrumentOptions {
  providerSymbol: string;
  ticker: string;
  exchange: string;
  productType: MarketProductType;
  quoteCurrency?: string;
  volumeCurrency?: string;
  nameSuffix?: string;
}

export function createMarketInstrument(
  request: MarketDataRequest,
  options: MarketInstrumentOptions,
): MarketInstrument {
  const catalogInstrument = MARKET_CATALOG.find((instrument) => instrument.symbol === request.symbol);
  const quoteCurrency = request.quoteCurrency ?? options.quoteCurrency ?? catalogInstrument?.quoteCurrency ?? "USDT";
  const baseName = catalogInstrument?.name.split(" / ")[0];
  const instrumentName = catalogInstrument
    ? `${baseName} / ${quoteCurrency === "USDT" ? "Tether (USDT)" : quoteCurrency}${options.nameSuffix ?? ""}`
    : `${request.name ?? `${request.symbol} / ${quoteCurrency}`}${options.nameSuffix ?? ""}`;
  const category: MarketInstrument["category"] = options.productType === "equity" || options.productType === "etf"
    ? "Equity"
    : options.productType === "forex" ? "Forex"
      : options.productType === "cfd" ? "CFD"
        : options.productType === "index" ? "Index"
          : options.productType === "commodity" ? "Commodity"
            : options.productType === "mutual-fund" ? "Fund"
              : options.productType === "fixed-income" ? "Fixed Income"
                : options.productType === "other" ? "Other" : "Crypto";

  return {
    symbol: request.symbol,
    ticker: options.ticker,
    name: instrumentName,
    category,
    productType: options.productType,
    quoteCurrency,
    volumeCurrency: options.volumeCurrency ?? quoteCurrency,
    price: 0,
    changePercent: 0,
    volume24h: 0,
    marketCap: 0,
    exchange: options.exchange,
    providerSymbol: options.providerSymbol,
    ...(request.marketRegion ? { marketRegion: request.marketRegion } : {}),
  };
}
