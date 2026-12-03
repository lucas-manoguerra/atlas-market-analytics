import type { MarketDataProvider, MarketDataRequest } from "../domain/market-data-provider";
import { BINANCE_SUPPORTED_SYMBOLS, type MarketSnapshot, type Timeframe } from "../domain/market.types";
import {
  createMarketInstrument,
  asRecord,
  buildPublicApiUrl,
  getSafeCandleLimit,
  MarketDataProviderApiError,
  parseCandleRows,
  readFiniteNumber,
  requestPublicJson,
  type PublicMarketDataFetcher,
} from "./public-market-data-utils";

const OKX_BASE_URL = "https://www.okx.com";
const OKX_INTERVALS: Record<Timeframe, string> = {
  "1m": "1m", "5m": "5m", "15m": "15m", "1H": "1H", "4H": "4H", "1D": "1D", "1W": "1W",
};
const OKX_SYMBOLS: Record<(typeof BINANCE_SUPPORTED_SYMBOLS)[number], string> = {
  BTCUSD: "BTC-USDT",
  ETHUSD: "ETH-USDT",
  SOLUSD: "SOL-USDT",
};

function readOkxData(payload: unknown): unknown[] {
  const envelope = asRecord(payload, "OKX Spot");
  if (envelope.code !== "0") {
    const message = typeof envelope.msg === "string" ? envelope.msg : "Unknown OKX API error";
    const status = envelope.code === "50011" || envelope.code === "50040" ? 429 : 502;
    throw new MarketDataProviderApiError(`OKX Spot API error: ${message}`, status);
  }
  if (!Array.isArray(envelope.data)) {
    throw new MarketDataProviderApiError("OKX Spot returned an unexpected data array");
  }
  return envelope.data;
}

function parseTicker(payload: unknown, expectedInstrumentId: string) {
  const rows = readOkxData(payload);
  if (rows.length !== 1) throw new MarketDataProviderApiError("OKX Spot returned an unexpected ticker result");
  const ticker = asRecord(rows[0], "OKX Spot");
  if (ticker.instId !== expectedInstrumentId) {
    throw new MarketDataProviderApiError("OKX Spot ticker instrument did not match the requested market");
  }
  const price = readFiniteNumber(ticker.last, "last price", "OKX Spot");
  const open24h = readFiniteNumber(ticker.open24h, "24h open price", "OKX Spot");
  const quoteVolume = readFiniteNumber(ticker.volCcy24h, "24h quote-currency volume", "OKX Spot");
  if (price <= 0 || open24h <= 0 || quoteVolume < 0) {
    throw new MarketDataProviderApiError("OKX Spot returned out-of-range ticker values");
  }
  return { price, changePercent: ((price - open24h) / open24h) * 100, quoteVolume };
}

function resolveSymbol(request: MarketDataRequest): string | null {
  const providerSymbol = request.providerSymbol ?? OKX_SYMBOLS[request.symbol as keyof typeof OKX_SYMBOLS];
  if (!providerSymbol) return null;
  const quoteCurrency = request.quoteCurrency ?? (providerSymbol.endsWith("-USDC") ? "USDC" : "USDT");
  return (
    (quoteCurrency === "USDT" && /^[A-Z0-9]{2,20}-USDT$/.test(providerSymbol)) ||
    (quoteCurrency === "USDC" && /^[A-Z0-9]{2,20}-USDC$/.test(providerSymbol))
  ) ? providerSymbol : null;
}

export function createOkxSpotAdapter(fetcher: PublicMarketDataFetcher = fetch): MarketDataProvider {
  return {
    id: "okx-spot",
    displayName: "OKX Spot",
    assetClasses: ["crypto"],
    productTypes: ["spot"],
    capabilities: ["rest", "historical", "snapshots"],
    supportedSymbols: BINANCE_SUPPORTED_SYMBOLS,
    supportsSymbol(request) {
      return request.productType === "spot" && request.exchange === "OKX" && resolveSymbol(request) !== null;
    },
    async getSnapshot(request: MarketDataRequest): Promise<MarketSnapshot> {
      const instrumentId = resolveSymbol(request);
      if (!instrumentId || (request.productType && request.productType !== "spot")) {
        throw new MarketDataProviderApiError(`OKX Spot does not support ${request.symbol}`, 422);
      }

      const limit = getSafeCandleLimit(request.limit);
      const tickerUrl = buildPublicApiUrl(OKX_BASE_URL, "/api/v5/market/ticker", new URLSearchParams({ instId: instrumentId }));
      const candlesUrl = buildPublicApiUrl(OKX_BASE_URL, "/api/v5/market/candles", new URLSearchParams({
        instId: instrumentId, bar: OKX_INTERVALS[request.timeframe], limit: String(limit),
      }));
      const [tickerPayload, candlesPayload] = await Promise.all([
        requestPublicJson(fetcher, tickerUrl, "OKX Spot"),
        requestPublicJson(fetcher, candlesUrl, "OKX Spot"),
      ]);
      const ticker = parseTicker(tickerPayload, instrumentId);
      const candleRows = readOkxData(candlesPayload).map((row) => {
        if (!Array.isArray(row) || row.length < 7) {
          throw new MarketDataProviderApiError("OKX Spot returned an invalid candle row");
        }
        // For spot instruments, vol (index 5) is base-asset quantity; volCcy is quote currency.
        return [...row.slice(0, 5), row[5]];
      });
      const candles = parseCandleRows(candleRows, "OKX Spot", "descending");

      return {
        ...createMarketInstrument(request, {
          providerSymbol: instrumentId, ticker: instrumentId,
          exchange: "OKX", productType: "spot", quoteCurrency: request.quoteCurrency ?? (instrumentId.endsWith("-USDC") ? "USDC" : "USDT"), volumeCurrency: request.quoteCurrency ?? (instrumentId.endsWith("-USDC") ? "USDC" : "USDT"),
        }),
        providerId: "okx-spot",
        price: ticker.price,
        changePercent: ticker.changePercent,
        volume24h: ticker.quoteVolume,
        marketCap: 0,
        candles,
      };
    },
  };
}

export const okxSpotAdapter = createOkxSpotAdapter();
