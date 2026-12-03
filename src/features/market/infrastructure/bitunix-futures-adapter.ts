import type { MarketDataProvider, MarketDataRequest } from "../domain/market-data-provider";
import { BINANCE_SUPPORTED_SYMBOLS, type Candle, type MarketSnapshot, type Timeframe } from "../domain/market.types";
import {
  asRecord,
  buildPublicApiUrl,
  createMarketInstrument,
  getSafeCandleLimit,
  MarketDataProviderApiError,
  readFiniteNumber,
  requestPublicJson,
  type PublicMarketDataFetcher,
} from "./public-market-data-utils";

const BITUNIX_FUTURES_BASE_URL = "https://fapi.bitunix.com";
const BITUNIX_INTERVALS: Record<Timeframe, string> = {
  "1m": "1m",
  "5m": "5m",
  "15m": "15m",
  "1H": "1h",
  "4H": "4h",
  "1D": "1d",
  "1W": "1w",
};

function resolveSymbol(request: MarketDataRequest): string | null {
  const providerSymbol = request.providerSymbol ?? request.symbol;
  const quoteCurrency = request.quoteCurrency ?? ["USDT", "USDC"].find((quote) => providerSymbol.endsWith(quote));
  if (!quoteCurrency || !["USDT", "USDC"].includes(quoteCurrency)) return null;
  return new RegExp(`^[A-Z0-9]{2,20}${quoteCurrency}$`).test(providerSymbol) ? providerSymbol : null;
}

function readEnvelopeData(payload: unknown, providerName: string): unknown {
  const envelope = asRecord(payload, providerName);
  if (readFiniteNumber(envelope.code, "response code", providerName) !== 0) {
    throw new MarketDataProviderApiError(`${providerName} returned an unsuccessful market-data response`);
  }
  return envelope.data;
}

function parseTicker(payload: unknown, expectedSymbol: string) {
  const rows = readEnvelopeData(payload, "Bitunix Futures");
  if (!Array.isArray(rows)) throw new MarketDataProviderApiError("Bitunix Futures returned an invalid ticker collection");
  const ticker = rows.map((item) => asRecord(item, "Bitunix Futures ticker")).find((item) => item.symbol === expectedSymbol);
  if (!ticker) throw new MarketDataProviderApiError("Bitunix Futures returned a mismatched ticker symbol");
  const price = readFiniteNumber(ticker.lastPrice, "last price", "Bitunix Futures");
  const open = readFiniteNumber(ticker.open, "24h open price", "Bitunix Futures");
  const quoteVolume = readFiniteNumber(ticker.quoteVol, "24h quote volume", "Bitunix Futures");
  if (price <= 0 || open <= 0 || quoteVolume < 0) {
    throw new MarketDataProviderApiError("Bitunix Futures returned out-of-range ticker values");
  }
  return { price, changePercent: ((price - open) / open) * 100, quoteVolume };
}

function parseCandles(payload: unknown, expectedSymbol: string): Candle[] {
  const rows = readEnvelopeData(payload, "Bitunix Futures");
  if (!Array.isArray(rows) || rows.length === 0) throw new MarketDataProviderApiError("Bitunix Futures returned no candlestick data");
  const candles = rows.flatMap((item, index): Candle[] => {
    const row = asRecord(item, "Bitunix Futures candle");
    const time = readFiniteNumber(row.time, `candle timestamp at index ${index}`, "Bitunix Futures");
    const open = readFiniteNumber(row.open, `candle open at index ${index}`, "Bitunix Futures");
    const high = readFiniteNumber(row.high, `candle high at index ${index}`, "Bitunix Futures");
    const low = readFiniteNumber(row.low, `candle low at index ${index}`, "Bitunix Futures");
    const close = readFiniteNumber(row.close, `candle close at index ${index}`, "Bitunix Futures");
    const volume = readFiniteNumber(row.baseVol, `candle base volume at index ${index}`, "Bitunix Futures");
    if (row.symbol !== undefined && row.symbol !== expectedSymbol) throw new MarketDataProviderApiError("Bitunix Futures returned a candle for a different symbol");
    if (time <= 0 || open <= 0 || high < Math.max(open, close) || low > Math.min(open, close) || low <= 0 || volume < 0) {
      return [];
    }
    return [{ time: Math.floor(time / 1_000), open, high, low, close, volume }];
  }).sort((left, right) => left.time - right.time);
  if (candles.length === 0) throw new MarketDataProviderApiError("Bitunix Futures returned no valid OHLCV candles");
  for (let index = 1; index < candles.length; index += 1) {
    const previous = candles[index - 1];
    const current = candles[index];
    if (!previous || !current || current.time <= previous.time) {
      throw new MarketDataProviderApiError("Bitunix Futures candles contain duplicate or invalid timestamps");
    }
  }
  return candles;
}

export function createBitunixFuturesAdapter(fetcher: PublicMarketDataFetcher = fetch): MarketDataProvider {
  return {
    id: "bitunix-futures",
    displayName: "Bitunix Perpetual",
    assetClasses: ["crypto", "futures"],
    productTypes: ["perpetual"],
    capabilities: ["rest", "historical", "snapshots"],
    supportedSymbols: BINANCE_SUPPORTED_SYMBOLS,
    supportsSymbol(request) {
      return request.exchange === "BITUNIX" && request.productType === "perpetual" && resolveSymbol(request) !== null;
    },
    async getSnapshot(request: MarketDataRequest): Promise<MarketSnapshot> {
      const providerSymbol = resolveSymbol(request);
      if (!providerSymbol || (request.productType && request.productType !== "perpetual")) {
        throw new MarketDataProviderApiError(`Bitunix Futures does not support ${request.symbol}`, 422);
      }
      const quoteCurrency = request.quoteCurrency ?? ["USDT", "USDC"].find((quote) => providerSymbol.endsWith(quote)) ?? "USDT";
      const limit = Math.min(200, getSafeCandleLimit(request.limit));
      const tickerUrl = buildPublicApiUrl(BITUNIX_FUTURES_BASE_URL, "/api/v1/futures/market/tickers", new URLSearchParams({ symbols: providerSymbol }));
      const candlesUrl = buildPublicApiUrl(BITUNIX_FUTURES_BASE_URL, "/api/v1/futures/market/kline", new URLSearchParams({
        symbol: providerSymbol,
        interval: BITUNIX_INTERVALS[request.timeframe],
        limit: String(limit),
        type: "LAST_PRICE",
      }));
      const [tickerPayload, candlesPayload] = await Promise.all([
        requestPublicJson(fetcher, tickerUrl, "Bitunix Futures"),
        requestPublicJson(fetcher, candlesUrl, "Bitunix Futures"),
      ]);
      const ticker = parseTicker(tickerPayload, providerSymbol);
      const candles = parseCandles(candlesPayload, providerSymbol);
      return {
        ...createMarketInstrument(request, {
          providerSymbol,
          ticker: `${providerSymbol}.P`,
          exchange: "BITUNIX",
          productType: "perpetual",
          quoteCurrency,
          volumeCurrency: quoteCurrency,
          nameSuffix: " Perpetual",
        }),
        providerId: "bitunix-futures",
        price: ticker.price,
        changePercent: ticker.changePercent,
        volume24h: ticker.quoteVolume,
        marketCap: 0,
        candles,
      };
    },
  };
}

export const bitunixFuturesAdapter = createBitunixFuturesAdapter();
