import type { MarketDataProvider, MarketDataRequest } from "../domain/market-data-provider";
import type { Candle, MarketSnapshot, Timeframe } from "../domain/market.types";
import { MarketDataProviderApiError, asRecord, getSafeCandleLimit, readFiniteNumber } from "./public-market-data-utils";
import { createCapitalComClient, getSharedCapitalComClient, getCapitalComCredentials, type CapitalComCredentials, type CapitalComFetcher } from "./capital-com-client";

const RESOLUTIONS: Partial<Record<Timeframe, string>> = {
  "1m": "MINUTE",
  "5m": "MINUTE_5",
  "15m": "MINUTE_15",
  "1H": "HOUR",
  "4H": "HOUR_4",
  "1D": "DAY",
  "1W": "WEEK",
};

function isSupportedRequest(request: MarketDataRequest): boolean {
  const epic = request.providerSymbol ?? request.symbol;
  return request.productType === "cfd" && /^[A-Z0-9][A-Z0-9._-]{0,59}$/.test(epic);
}

function readPriceComponent(value: unknown, field: string): number {
  const component = asRecord(value, "Capital.com price component");
  const bid = component.bid === undefined ? null : readFiniteNumber(component.bid, `${field} bid`, "Capital.com");
  const ask = component.ask === undefined ? null : readFiniteNumber(component.ask, `${field} ask`, "Capital.com");
  const price = bid !== null && ask !== null ? (bid + ask) / 2 : bid ?? ask;
  if (price === null || price <= 0) throw new MarketDataProviderApiError(`Capital.com returned an invalid ${field} price`);
  return price;
}

function parseTimestamp(value: unknown, index: number): number {
  if (typeof value !== "string") throw new MarketDataProviderApiError(`Capital.com returned an invalid candle timestamp at index ${index}`);
  const timestamp = Date.parse(value.endsWith("Z") ? value : `${value}Z`);
  if (!Number.isFinite(timestamp) || timestamp <= 0) throw new MarketDataProviderApiError(`Capital.com returned an invalid candle timestamp at index ${index}`);
  return Math.floor(timestamp / 1_000);
}

function parseCandles(payload: unknown, limit: number): Candle[] {
  const envelope = asRecord(payload, "Capital.com historical prices");
  if (!Array.isArray(envelope.prices) || envelope.prices.length === 0) {
    throw new MarketDataProviderApiError("Capital.com returned no historical prices");
  }
  const rows = envelope.prices.slice(-limit);
  const candles = rows.map((item, index): Candle => {
    const row = asRecord(item, "Capital.com candle");
    const time = parseTimestamp(row.snapshotTimeUTC ?? row.snapshotTime, index);
    const open = readPriceComponent(row.openPrice, "candle open");
    const high = readPriceComponent(row.highPrice, "candle high");
    const low = readPriceComponent(row.lowPrice, "candle low");
    const close = readPriceComponent(row.closePrice, "candle close");
    if (high < Math.max(open, close) || low > Math.min(open, close) || low <= 0) {
      throw new MarketDataProviderApiError(`Capital.com returned invalid OHLC values at index ${index}`);
    }
    // CFD quote volume is not exchange-traded underlying volume.
    return { time, open, high, low, close, volume: 0 };
  });
  for (let index = 1; index < candles.length; index += 1) {
    const previous = candles[index - 1];
    const current = candles[index];
    if (!previous || !current || current.time <= previous.time) {
      throw new MarketDataProviderApiError("Capital.com candles are not in chronological order");
    }
  }
  return candles;
}

export function createCapitalComAdapter(
  credentials: CapitalComCredentials | null = getCapitalComCredentials(),
  fetcher: CapitalComFetcher = fetch,
): MarketDataProvider {
  const client = credentials ? (fetcher === fetch ? getSharedCapitalComClient(credentials, fetcher) : createCapitalComClient(credentials, fetcher)) : null;
  return {
    id: "capital-com",
    displayName: "Capital.com CFDs",
    assetClasses: ["cfds"],
    productTypes: ["cfd"],
    capabilities: ["rest", "historical", "snapshots"],
    supportedSymbols: [],
    supportsSymbol: isSupportedRequest,
    supportsTimeframe: (timeframe) => Boolean(RESOLUTIONS[timeframe]),
    async getSnapshot(request: MarketDataRequest): Promise<MarketSnapshot> {
      if (!client) {
        throw new MarketDataProviderApiError("Capital.com is not configured. Set CAPITAL_COM_API_KEY, CAPITAL_COM_IDENTIFIER and CAPITAL_COM_PASSWORD on the server.", 503);
      }
      if (!isSupportedRequest(request)) {
        throw new MarketDataProviderApiError("Capital.com requires a valid provider-native CFD epic", 422);
      }
      const resolution = RESOLUTIONS[request.timeframe];
      if (!resolution) throw new MarketDataProviderApiError(`Capital.com does not support ${request.timeframe}`, 422);
      const epic = request.providerSymbol ?? request.symbol;
      const encodedEpic = encodeURIComponent(epic);
      const [marketPayload, pricesPayload] = await Promise.all([
        client.request(`/api/v1/markets/${encodedEpic}`),
        client.request(`/api/v1/prices/${encodedEpic}?resolution=${resolution}&max=${getSafeCandleLimit(request.limit, 300)}`),
      ]);
      const marketEnvelope = asRecord(marketPayload, "Capital.com market details");
      const instrument = asRecord(marketEnvelope.instrument, "Capital.com instrument");
      const market = asRecord(marketEnvelope.snapshot, "Capital.com market snapshot");
      const candles = parseCandles(pricesPayload, getSafeCandleLimit(request.limit, 300));
      const latest = candles[candles.length - 1];
      const previous = candles[candles.length - 2];
      if (!latest) throw new MarketDataProviderApiError("Capital.com returned no usable CFD candles");
      const bid = typeof market.bid === "number" ? readFiniteNumber(market.bid, "market bid", "Capital.com") : null;
      const ask = typeof market.offer === "number" ? readFiniteNumber(market.offer, "market offer", "Capital.com") : null;
      const price = bid !== null && ask !== null ? (bid + ask) / 2 : latest.close;
      const currency = typeof instrument.currency === "string" && /^[A-Z]{3}$/.test(instrument.currency)
        ? instrument.currency
        : request.quoteCurrency ?? "USD";
      const instrumentName = typeof instrument.name === "string" ? instrument.name : request.name ?? epic;
      const changePercent = typeof market.percentageChange === "number" && Number.isFinite(market.percentageChange)
        ? market.percentageChange
        : previous && previous.close > 0 ? ((latest.close - previous.close) / previous.close) * 100 : 0;
      return {
        symbol: request.symbol,
        ticker: request.symbol,
        name: instrumentName,
        category: "CFD",
        productType: "cfd",
        providerSymbol: epic,
        exchange: "CAPITAL.COM",
        providerId: "capital-com",
        quoteCurrency: currency,
        volumeCurrency: currency,
        price,
        changePercent,
        volume24h: 0,
        marketCap: 0,
        candles,
      };
    },
  };
}

export const capitalComAdapter = createCapitalComAdapter();
