import type { MarketDataProvider, MarketDataRequest } from "../domain/market-data-provider";
import type { Candle, MarketSnapshot, Timeframe } from "../domain/market.types";
import { MarketDataProviderApiError, asRecord, getSafeCandleLimit, readFiniteNumber } from "./public-market-data-utils";
import { createOandaV20Client, getOandaV20Credentials, getSharedOandaV20Client, type OandaV20Credentials, type OandaV20Fetcher } from "./oanda-v20-client";

const GRANULARITIES: Partial<Record<Timeframe, string>> = {
  "1m": "M1",
  "5m": "M5",
  "15m": "M15",
  "1H": "H1",
  "4H": "H4",
  "1D": "D",
  "1W": "W",
};

function isSupportedRequest(request: MarketDataRequest): boolean {
  const instrument = request.providerSymbol ?? request.symbol;
  return request.productType === "cfd" && /^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(instrument);
}

function readPrice(value: unknown, field: string): number {
  const price = readFiniteNumber(value, field, "OANDA v20");
  if (price <= 0) throw new MarketDataProviderApiError(`OANDA v20 returned an invalid ${field}`);
  return price;
}

function readCandlePrice(value: unknown, field: string): number {
  return readPrice(value, `candle ${field}`);
}

function parseTimestamp(value: unknown, index: number): number {
  if (typeof value !== "string") throw new MarketDataProviderApiError(`OANDA v20 returned an invalid candle timestamp at index ${index}`);
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp) || timestamp <= 0) throw new MarketDataProviderApiError(`OANDA v20 returned an invalid candle timestamp at index ${index}`);
  return Math.floor(timestamp / 1_000);
}

function parseCandles(payload: unknown, limit: number): Candle[] {
  const envelope = asRecord(payload, "OANDA v20 candles");
  if (!Array.isArray(envelope.candles) || envelope.candles.length === 0) {
    throw new MarketDataProviderApiError("OANDA v20 returned no historical candles");
  }
  const rows = envelope.candles.slice(-limit);
  const candles = rows.map((item, index): Candle => {
    const row = asRecord(item, "OANDA v20 candle");
    const bid = asRecord(row.bid, "OANDA v20 bid candle");
    const ask = asRecord(row.ask, "OANDA v20 ask candle");
    const midpoint = (bidValue: unknown, askValue: unknown, field: string): number =>
      (readCandlePrice(bidValue, `bid ${field}`) + readCandlePrice(askValue, `ask ${field}`)) / 2;
    const open = midpoint(bid.o, ask.o, "open");
    const high = midpoint(bid.h, ask.h, "high");
    const low = midpoint(bid.l, ask.l, "low");
    const close = midpoint(bid.c, ask.c, "close");
    if (high < Math.max(open, close) || low > Math.min(open, close) || low <= 0) {
      throw new MarketDataProviderApiError(`OANDA v20 returned invalid OHLC values at index ${index}`);
    }
    // OANDA candle volume counts price updates, not exchange-traded CFD volume.
    return { time: parseTimestamp(row.time, index), open, high, low, close, volume: 0 };
  });
  for (let index = 1; index < candles.length; index += 1) {
    const previous = candles[index - 1];
    const current = candles[index];
    if (!previous || !current || current.time <= previous.time) {
      throw new MarketDataProviderApiError("OANDA v20 candles are not in chronological order");
    }
  }
  return candles;
}

function firstPrice(value: unknown, field: string): number | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const first = asRecord(value[0], `OANDA v20 ${field}`);
  return readPrice(first.price, field);
}

function readCurrency(instrument: string, fallback: string | undefined): string {
  const suffix = instrument.split("_").at(-1);
  if (suffix && /^[A-Z]{3}$/.test(suffix)) return suffix;
  return fallback && /^[A-Z]{3}$/.test(fallback) ? fallback : "UNK";
}

export function createOandaV20CfdAdapter(
  credentials: OandaV20Credentials | null = getOandaV20Credentials(),
  fetcher: OandaV20Fetcher = fetch,
): MarketDataProvider {
  const client = credentials
    ? (fetcher === fetch ? getSharedOandaV20Client(credentials, fetcher) : createOandaV20Client(credentials, fetcher))
    : null;
  return {
    id: "oanda-v20",
    displayName: "OANDA v20 · CFDs",
    assetClasses: ["cfds"],
    productTypes: ["cfd"],
    capabilities: ["rest", "historical", "snapshots"],
    supportedSymbols: [],
    supportsSymbol: isSupportedRequest,
    supportsTimeframe: (timeframe) => Boolean(GRANULARITIES[timeframe]),
    async getSnapshot(request: MarketDataRequest): Promise<MarketSnapshot> {
      if (!client) {
        throw new MarketDataProviderApiError("OANDA v20 is not configured. Set OANDA_API_TOKEN and OANDA_ACCOUNT_ID on the server.", 503);
      }
      if (!isSupportedRequest(request)) {
        throw new MarketDataProviderApiError("OANDA v20 requires an account-tradeable CFD instrument", 422);
      }
      const granularity = GRANULARITIES[request.timeframe];
      if (!granularity) throw new MarketDataProviderApiError(`OANDA v20 does not support ${request.timeframe}`, 422);
      const instrumentName = request.providerSymbol ?? request.symbol;
      const encodedInstrument = encodeURIComponent(instrumentName);
      const limit = getSafeCandleLimit(request.limit, 300);
      const params = new URLSearchParams({ granularity, count: String(limit), price: "BA" });
      const [pricingPayload, candlesPayload] = await Promise.all([
        client.request(`${client.accountPath("/pricing")}?${new URLSearchParams({ instruments: instrumentName }).toString()}`),
        client.request(`/v3/instruments/${encodedInstrument}/candles?${params.toString()}`),
      ]);
      const pricingEnvelope = asRecord(pricingPayload, "OANDA v20 pricing");
      const prices = Array.isArray(pricingEnvelope.prices) ? pricingEnvelope.prices : [];
      const quote = prices.map((item) => asRecord(item, "OANDA v20 price"))
        .find((item) => item.instrument === instrumentName);
      if (!quote) throw new MarketDataProviderApiError("OANDA v20 returned no price for the requested CFD", 404);
      const bid = firstPrice(quote.bids, "best bid") ?? readPrice(quote.closeoutBid, "closeout bid");
      const ask = firstPrice(quote.asks, "best ask") ?? readPrice(quote.closeoutAsk, "closeout ask");
      const price = (bid + ask) / 2;
      const candles = parseCandles(candlesPayload, limit);
      const latest = candles[candles.length - 1];
      const previous = candles[candles.length - 2];
      if (!latest) throw new MarketDataProviderApiError("OANDA v20 returned no usable CFD candles");
      const changePercent = previous && previous.close > 0
        ? ((latest.close - previous.close) / previous.close) * 100
        : 0;
      const currency = readCurrency(instrumentName, request.quoteCurrency);
      return {
        symbol: request.symbol,
        ticker: instrumentName,
        name: request.name ?? instrumentName,
        category: "CFD",
        productType: "cfd",
        providerSymbol: instrumentName,
        exchange: "OANDA",
        providerId: "oanda-v20",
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

export const oandaV20CfdAdapter = createOandaV20CfdAdapter();
