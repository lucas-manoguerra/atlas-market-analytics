import type { MarketDataProvider, MarketDataRequest } from "../domain/market-data-provider";
import type { Candle, MarketSnapshot, Timeframe } from "../domain/market.types";
import {
  MarketDataProviderApiError,
  asRecord,
  buildPublicApiUrl,
  getSafeCandleLimit,
  readFiniteNumber,
} from "./public-market-data-utils";

const ALPHA_VANTAGE_BASE_URL = "https://www.alphavantage.co";
const ALPHA_VANTAGE_TIME_SERIES: Partial<Record<Timeframe, string>> = {
  "1D": "Time Series (Daily)",
  "1W": "Weekly Time Series",
};
const ALPHA_VANTAGE_FOREX_TIME_SERIES: Partial<Record<Timeframe, string>> = {
  "1D": "Time Series FX (Daily)",
  "1W": "Time Series FX (Weekly)",
};
const SUPPORTED_TIMEFRAMES = ["1D", "1W"] as const;

type AlphaVantageFetcher = typeof fetch;

function isSupportedRequest(request: MarketDataRequest): boolean {
  return Boolean(
    (request.productType === "equity" || request.productType === "etf" || request.productType === "forex") &&
    (request.productType !== "forex" || /^[A-Z]{6}$/.test(request.providerSymbol ?? request.symbol)) &&
    /^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(request.symbol) &&
    (!request.providerSymbol || /^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(request.providerSymbol)),
  );
}

function parseDate(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new MarketDataProviderApiError("Alpha Vantage returned an invalid candle date");
  }
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    throw new MarketDataProviderApiError("Alpha Vantage returned an invalid candle date");
  }
  return Math.floor(timestamp / 1_000);
}

function parseTimeSeries(payload: unknown, timeframe: Timeframe, limit: number, seriesNames: Partial<Record<Timeframe, string>> = ALPHA_VANTAGE_TIME_SERIES): Candle[] {
  const envelope = asRecord(payload, "Alpha Vantage");
  const errorMessage = typeof envelope["Error Message"] === "string" ? envelope["Error Message"] : null;
  if (errorMessage) throw new MarketDataProviderApiError(errorMessage, 422);

  const rateLimitMessage = typeof envelope.Note === "string"
    ? envelope.Note
    : typeof envelope.Information === "string"
      ? envelope.Information
      : null;
  if (rateLimitMessage) {
    throw new MarketDataProviderApiError(rateLimitMessage, 429);
  }

  const seriesName = seriesNames[timeframe];
  if (!seriesName) throw new MarketDataProviderApiError(`Alpha Vantage does not support ${timeframe}`, 422);
  const series = asRecord(envelope[seriesName], "Alpha Vantage");
  const rows = Object.entries(series)
    .map(([date, value]) => ({ date, value: asRecord(value, "Alpha Vantage") }))
    .sort((left, right) => left.date.localeCompare(right.date));

  if (rows.length === 0) {
    throw new MarketDataProviderApiError("Alpha Vantage returned no daily or weekly candles");
  }

  const candles = rows.slice(-limit).map(({ date, value }, index): Candle => {
    const open = readFiniteNumber(value["1. open"], `candle open at index ${index}`, "Alpha Vantage");
    const high = readFiniteNumber(value["2. high"], `candle high at index ${index}`, "Alpha Vantage");
    const low = readFiniteNumber(value["3. low"], `candle low at index ${index}`, "Alpha Vantage");
    const close = readFiniteNumber(value["4. close"], `candle close at index ${index}`, "Alpha Vantage");
    const volume = value["5. volume"] === undefined ? 0 : readFiniteNumber(value["5. volume"], `candle volume at index ${index}`, "Alpha Vantage");
    if (open <= 0 || high < Math.max(open, close) || low > Math.min(open, close) || low <= 0 || volume < 0) {
      throw new MarketDataProviderApiError(`Alpha Vantage returned invalid OHLCV values at index ${index}`);
    }
    return { time: parseDate(date), open, high, low, close, volume };
  });

  for (let index = 1; index < candles.length; index += 1) {
    const previous = candles[index - 1];
    const current = candles[index];
    if (!previous || !current || current.time <= previous.time) {
      throw new MarketDataProviderApiError("Alpha Vantage candles are not in chronological order");
    }
  }
  return candles;
}

async function requestAlphaVantage(
  fetcher: AlphaVantageFetcher,
  url: URL,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "force-cache",
      next: { revalidate: 21_600 },
      signal: AbortSignal.timeout(8_000),
    });
  } catch (error: unknown) {
    const message = error instanceof Error && error.name === "TimeoutError"
      ? "Alpha Vantage market data request timed out"
      : "Unable to reach the Alpha Vantage API";
    throw new MarketDataProviderApiError(message);
  }

  if (!response.ok) {
    throw new MarketDataProviderApiError(
      `Alpha Vantage API returned HTTP ${response.status}`,
      response.status,
      response.headers.get("retry-after"),
    );
  }

  try {
    return await response.json() as unknown;
  } catch {
    throw new MarketDataProviderApiError("Alpha Vantage returned an unreadable JSON response");
  }
}

export function createAlphaVantageAdapter(
  apiKey = process.env.ALPHA_VANTAGE_API_KEY,
  usageEntitlement = process.env.ALPHA_VANTAGE_USAGE,
  fetcher: AlphaVantageFetcher = fetch,
): MarketDataProvider {
  return {
    id: "alpha-vantage",
    displayName: "Alpha Vantage",
    assetClasses: ["equities", "etfs", "forex"],
    productTypes: ["equity", "etf", "forex"],
    capabilities: ["rest", "historical", "snapshots"],
    supportedSymbols: [],
    supportsSymbol: (request) => isSupportedRequest(request),
    supportsTimeframe: (timeframe) => SUPPORTED_TIMEFRAMES.some((supported) => supported === timeframe),
    async getSnapshot(request: MarketDataRequest): Promise<MarketSnapshot> {
      if (!apiKey) {
        throw new MarketDataProviderApiError("Alpha Vantage is not configured. Set ALPHA_VANTAGE_API_KEY on the server.", 503);
      }
      if (usageEntitlement !== "personal") {
        throw new MarketDataProviderApiError(
          "Alpha Vantage free access is for personal, non-commercial use. Set ALPHA_VANTAGE_USAGE=personal only after confirming this usage.",
          503,
        );
      }
      if (!isSupportedRequest(request)) {
        throw new MarketDataProviderApiError("Alpha Vantage supports valid equity, ETF and six-letter FX pair symbols only", 422);
      }
      const isForex = request.productType === "forex";
      if (!(isForex ? ALPHA_VANTAGE_FOREX_TIME_SERIES : ALPHA_VANTAGE_TIME_SERIES)[request.timeframe]) {
        throw new MarketDataProviderApiError("Alpha Vantage adapter supports daily and weekly candles only", 422);
      }

      const symbol = request.providerSymbol ?? request.symbol;
      const params = isForex
        ? new URLSearchParams({
            function: request.timeframe === "1D" ? "FX_DAILY" : "FX_WEEKLY",
            from_symbol: symbol.slice(0, 3),
            to_symbol: symbol.slice(3, 6),
            apikey: apiKey,
          })
        : new URLSearchParams({
            function: request.timeframe === "1D" ? "TIME_SERIES_DAILY" : "TIME_SERIES_WEEKLY",
            symbol,
            apikey: apiKey,
          });
      if (request.timeframe === "1D" && !isForex) params.set("outputsize", "compact");
      const url = buildPublicApiUrl(ALPHA_VANTAGE_BASE_URL, "/query", params);
      const payload = await requestAlphaVantage(fetcher, url);
      const candles = isForex
        ? parseTimeSeries(payload, request.timeframe, getSafeCandleLimit(request.limit, 100), ALPHA_VANTAGE_FOREX_TIME_SERIES)
        : parseTimeSeries(payload, request.timeframe, getSafeCandleLimit(request.limit, 100));
      const latest = candles[candles.length - 1];
      const previous = candles[candles.length - 2];
      if (!latest) throw new MarketDataProviderApiError("Alpha Vantage returned no usable candles");

      const changePercent = previous && previous.close > 0
        ? ((latest.close - previous.close) / previous.close) * 100
        : 0;
      const currency = request.quoteCurrency ?? "USD";

      return {
        symbol: request.symbol,
        ticker: request.symbol,
        name: request.name ?? request.symbol,
        category: isForex ? "Forex" : "Equity",
        productType: isForex ? "forex" : request.productType === "etf" ? "etf" : "equity",
        ...(request.marketRegion ? { marketRegion: request.marketRegion } : {}),
        providerSymbol: symbol,
        providerId: "alpha-vantage",
        quoteCurrency: currency,
        volumeCurrency: isForex ? "" : currency,
        price: latest.close,
        changePercent,
        // Alpha Vantage does not provide traded volume for FX pairs.
        volume24h: 0,
        marketCap: 0,
        candles,
      };
    },
  };
}

export const alphaVantageAdapter = createAlphaVantageAdapter();
