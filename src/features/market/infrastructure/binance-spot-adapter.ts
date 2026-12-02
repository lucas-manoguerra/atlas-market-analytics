import type { MarketDataProvider, MarketDataRequest } from "../domain/market-data-provider";
import { BINANCE_SUPPORTED_SYMBOLS, MARKET_CATALOG, type MarketSnapshot, type Timeframe } from "../domain/market.types";
import {
  buildPublicApiUrl,
  MarketDataProviderApiError,
  parseCandleRows,
  readFiniteNumber,
  requestPublicJson,
  getSafeCandleLimit,
  type PublicMarketDataFetcher,
} from "./public-market-data-utils";

const BINANCE_BASE_URL = "https://data-api.binance.vision";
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

export class BinanceSpotApiError extends MarketDataProviderApiError {
  constructor(message: string, upstreamStatus: number, retryAfter: string | null = null) {
    super(message, upstreamStatus, retryAfter);
    this.name = "BinanceSpotApiError";
  }
}

function parseTicker(payload: unknown, expectedSymbol: string) {
  const record = typeof payload === "object" && payload !== null && !Array.isArray(payload)
    ? payload as Record<string, unknown>
    : null;

  if (!record) throw new BinanceSpotApiError("Binance returned an unexpected ticker object", 502);
  if (record.symbol !== expectedSymbol) {
    throw new BinanceSpotApiError("Binance ticker symbol did not match the requested market", 502);
  }

  const price = readFiniteNumber(record.lastPrice, "last price", "Binance Spot");
  const changePercent = readFiniteNumber(record.priceChangePercent, "24h percentage change", "Binance Spot");
  const quoteVolume = readFiniteNumber(record.quoteVolume, "24h quote volume", "Binance Spot");

  if (price <= 0 || quoteVolume < 0) {
    throw new BinanceSpotApiError("Binance returned out-of-range ticker values", 502);
  }

  return { price, changePercent, quoteVolume };
}

async function fetchBinanceJson(fetcher: PublicMarketDataFetcher, url: URL): Promise<unknown> {
  try {
    return await requestPublicJson(fetcher, url, "Binance Spot");
  } catch (error: unknown) {
    if (error instanceof MarketDataProviderApiError) {
      throw new BinanceSpotApiError(error.message, error.upstreamStatus, error.retryAfter);
    }
    throw error;
  }
}

export function createBinanceSpotAdapter(fetcher: PublicMarketDataFetcher = fetch): MarketDataProvider {
  return {
    id: "binance-spot",
    displayName: "Binance Spot",
    assetClasses: ["crypto"],
    productTypes: ["spot"],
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

      const limit = getSafeCandleLimit(request.limit);
      const interval = BINANCE_INTERVALS[request.timeframe];
      const tickerUrl = buildPublicApiUrl(BINANCE_BASE_URL, "/api/v3/ticker/24hr", new URLSearchParams({ symbol: providerSymbol }));
      const candlesUrl = buildPublicApiUrl(BINANCE_BASE_URL, "/api/v3/klines", new URLSearchParams({
        symbol: providerSymbol,
        interval,
        limit: String(limit),
      }));

      const [tickerPayload, candlesPayload] = await Promise.all([
        fetchBinanceJson(fetcher, tickerUrl),
        fetchBinanceJson(fetcher, candlesUrl),
      ]);

      const ticker = parseTicker(tickerPayload, providerSymbol);
      const candles = parseCandleRows(candlesPayload, "Binance Spot");

      return {
        ...instrument,
        providerId: "binance-spot",
        name: `${instrument.name.split(" / ")[0]} / Tether (USDT)`,
        ticker: providerSymbol,
        productType: "spot",
        quoteCurrency: "USDT",
        volumeCurrency: "USDT",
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
