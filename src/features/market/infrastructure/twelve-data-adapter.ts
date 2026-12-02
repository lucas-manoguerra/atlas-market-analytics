import type { MarketDataProvider, MarketDataRequest } from "../domain/market-data-provider";
import type { Candle, MarketSnapshot, Timeframe } from "../domain/market.types";
import {
  MarketDataProviderApiError,
  asRecord,
  buildPublicApiUrl,
  getSafeCandleLimit,
  readFiniteNumber,
} from "./public-market-data-utils";

const TWELVE_DATA_BASE_URL = "https://api.twelvedata.com";
const TWELVE_DATA_INTERVALS: Record<Timeframe, string> = {
  "1m": "1min",
  "5m": "5min",
  "15m": "15min",
  "1H": "1h",
  "4H": "4h",
  "1D": "1day",
  "1W": "1week",
};

type TwelveDataFetcher = typeof fetch;

function isSupportedRequest(request: MarketDataRequest): boolean {
  const isCommodity = request.productType === "commodity";
  const symbolPattern = isCommodity
    ? /^[A-Z0-9][A-Z0-9./-]{0,19}$/
    : /^[A-Z0-9][A-Z0-9.-]{0,19}$/;
  return Boolean(
    (request.productType === "equity" || request.productType === "etf" || isCommodity) &&
    symbolPattern.test(request.symbol) &&
    (!request.providerSymbol || symbolPattern.test(request.providerSymbol)) &&
    (!request.exchange || /^[A-Z0-9 ._-]{2,40}$/i.test(request.exchange)),
  );
}

function parseDateTime(value: unknown): number {
  if (typeof value !== "string" || !value.trim()) {
    throw new MarketDataProviderApiError("Twelve Data returned an invalid candle timestamp");
  }
  const normalized = value.trim().length === 10
    ? `${value.trim()}T00:00:00Z`
    : `${value.trim().replace(" ", "T")}Z`;
  const timestamp = Date.parse(normalized);
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    throw new MarketDataProviderApiError("Twelve Data returned an invalid candle timestamp");
  }
  return Math.floor(timestamp / 1_000);
}

function parseTimeSeries(payload: unknown): { meta: Record<string, unknown>; candles: Candle[] } {
  const envelope = asRecord(payload, "Twelve Data");
  if (envelope.status === "error") {
    const message = typeof envelope.message === "string" ? envelope.message : "Twelve Data rejected the time-series request";
    const code = typeof envelope.code === "number" ? envelope.code : 502;
    throw new MarketDataProviderApiError(message, code === 429 ? 429 : code === 401 ? 401 : 502);
  }

  const meta = asRecord(envelope.meta, "Twelve Data");
  if (!Array.isArray(envelope.values) || envelope.values.length === 0) {
    throw new MarketDataProviderApiError("Twelve Data returned no candlestick data");
  }

  const candles = envelope.values.map((value, index): Candle => {
    const row = asRecord(value, "Twelve Data");
    const open = readFiniteNumber(row.open, `candle open at index ${index}`, "Twelve Data");
    const high = readFiniteNumber(row.high, `candle high at index ${index}`, "Twelve Data");
    const low = readFiniteNumber(row.low, `candle low at index ${index}`, "Twelve Data");
    const close = readFiniteNumber(row.close, `candle close at index ${index}`, "Twelve Data");
    const volume = row.volume === undefined || row.volume === null
      ? 0
      : readFiniteNumber(row.volume, `candle volume at index ${index}`, "Twelve Data");
    const time = parseDateTime(row.datetime);

    if (open <= 0 || high < Math.max(open, close) || low > Math.min(open, close) || low <= 0 || volume < 0) {
      throw new MarketDataProviderApiError(`Twelve Data returned invalid OHLCV values at index ${index}`);
    }
    return { time, open, high, low, close, volume };
  });

  for (let index = 1; index < candles.length; index += 1) {
    const previous = candles[index - 1];
    const current = candles[index];
    if (!previous || !current || current.time <= previous.time) {
      throw new MarketDataProviderApiError("Twelve Data candles are not in chronological order");
    }
  }

  return { meta, candles };
}

async function requestTwelveData(
  fetcher: TwelveDataFetcher,
  url: URL,
  apiKey: string,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(url, {
      method: "GET",
      headers: { Accept: "application/json", Authorization: `apikey ${apiKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
  } catch (error: unknown) {
    const message = error instanceof Error && error.name === "TimeoutError"
      ? "Twelve Data market request timed out"
      : "Unable to reach the Twelve Data API";
    throw new MarketDataProviderApiError(message);
  }

  if (!response.ok) {
    const retryAfter = response.headers.get("retry-after");
    const message = response.status === 429
      ? "Twelve Data API rate limit reached. Requests have been paused; retry later."
      : response.status === 401 || response.status === 403
        ? "Twelve Data rejected the API key or its data entitlement"
        : `Twelve Data API returned HTTP ${response.status}`;
    throw new MarketDataProviderApiError(message, response.status, retryAfter);
  }

  try {
    return await response.json() as unknown;
  } catch {
    throw new MarketDataProviderApiError("Twelve Data returned an unreadable JSON response");
  }
}

export function createTwelveDataAdapter(
  apiKey = process.env.TWELVE_DATA_API_KEY,
  displayEntitlement = process.env.TWELVE_DATA_DISPLAY_ENTITLEMENT,
  fetcher: TwelveDataFetcher = fetch,
  commodityEntitlement = process.env.TWELVE_DATA_COMMODITY_ENTITLEMENT,
): MarketDataProvider {
  return {
    id: "twelve-data",
    displayName: "Twelve Data",
    assetClasses: ["equities", "etfs", "commodities"],
    productTypes: ["equity", "etf", "commodity"],
    capabilities: ["rest", "historical", "snapshots"],
    supportedSymbols: [],
    supportsSymbol: (request) => isSupportedRequest(request),
    async getSnapshot(request: MarketDataRequest): Promise<MarketSnapshot> {
      if (!apiKey) {
        throw new MarketDataProviderApiError("Twelve Data is not configured. Set TWELVE_DATA_API_KEY on the server.", 503);
      }
      if (displayEntitlement !== "internal") {
        throw new MarketDataProviderApiError(
          "Twelve Data chart display requires a plan with internal display rights. Set TWELVE_DATA_DISPLAY_ENTITLEMENT=internal only after confirming your entitlement.",
          503,
        );
      }
      if (!isSupportedRequest(request)) {
        throw new MarketDataProviderApiError("Twelve Data supports valid equity, ETF and commodity symbols only", 422);
      }
      if (request.productType === "commodity" && commodityEntitlement !== "internal") {
        throw new MarketDataProviderApiError(
          "Twelve Data commodity data requires a separately verified plan entitlement. Set TWELVE_DATA_COMMODITY_ENTITLEMENT=internal only after confirming access to the Commodity exchange.",
          503,
        );
      }

      const symbol = request.providerSymbol ?? request.symbol;
      const params = new URLSearchParams({ symbol });
      if (request.exchange) params.set("exchange", request.exchange);
      const quoteUrl = buildPublicApiUrl(TWELVE_DATA_BASE_URL, "/quote", params);
      const seriesParams = new URLSearchParams({
        symbol,
        interval: TWELVE_DATA_INTERVALS[request.timeframe],
        outputsize: String(getSafeCandleLimit(request.limit)),
        order: "ASC",
        timezone: "UTC",
      });
      if (request.exchange) seriesParams.set("exchange", request.exchange);
      const seriesUrl = buildPublicApiUrl(TWELVE_DATA_BASE_URL, "/time_series", seriesParams);

      const [quotePayload, seriesPayload] = await Promise.all([
        requestTwelveData(fetcher, quoteUrl, apiKey),
        requestTwelveData(fetcher, seriesUrl, apiKey),
      ]);
      const quote = asRecord(quotePayload, "Twelve Data");
      if (quote.status === "error") {
        const message = typeof quote.message === "string" ? quote.message : "Twelve Data rejected the quote request";
        const code = typeof quote.code === "number" ? quote.code : 502;
        throw new MarketDataProviderApiError(message, code === 429 ? 429 : code === 401 ? 401 : 502);
      }

      const { meta, candles } = parseTimeSeries(seriesPayload);
      const price = readFiniteNumber(quote.close, "quote close", "Twelve Data");
      const changePercent = readFiniteNumber(quote.percent_change, "quote percent change", "Twelve Data");
      const currency = typeof quote.currency === "string" && quote.currency.trim()
        ? quote.currency.trim().toUpperCase()
        : typeof meta.currency === "string" && meta.currency.trim()
          ? meta.currency.trim().toUpperCase()
          : "USD";
      const productType = request.productType === "etf" || request.productType === "commodity" ? request.productType : "equity";
      const exchange = request.exchange ?? (typeof meta.exchange === "string" ? meta.exchange : "");
      const name = request.name ?? (typeof quote.name === "string" ? quote.name : request.symbol);

      return {
        symbol: request.symbol,
        ticker: request.symbol,
        name,
        category: productType === "commodity" ? "Commodity" : "Equity",
        productType,
        exchange,
        providerSymbol: symbol,
        providerId: "twelve-data",
        quoteCurrency: request.quoteCurrency ?? currency,
        volumeCurrency: request.quoteCurrency ?? currency,
        price,
        changePercent,
        volume24h: 0,
        marketCap: 0,
        candles,
      };
    },
  };
}

export const twelveDataAdapter = createTwelveDataAdapter();
