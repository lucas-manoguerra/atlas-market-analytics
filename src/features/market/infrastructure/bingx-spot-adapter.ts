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

const BINGX_BASE_URL = "https://open-api.bingx.com";
const BINGX_INTERVALS: Record<Timeframe, string> = {
  "1m": "1m",
  "5m": "5m",
  "15m": "15m",
  "1H": "1h",
  "4H": "4h",
  "1D": "1d",
  "1W": "1w",
};
const BINGX_SYMBOLS: Record<(typeof BINANCE_SUPPORTED_SYMBOLS)[number], string> = {
  BTCUSD: "BTC-USDT",
  ETHUSD: "ETH-USDT",
  SOLUSD: "SOL-USDT",
};

function readBingxData(payload: unknown): unknown {
  const envelope = asRecord(payload, "BingX Spot");
  const code = readFiniteNumber(envelope.code, "response code", "BingX Spot");
  if (code !== 0) {
    const message = typeof envelope.msg === "string" ? envelope.msg : "Unknown BingX API error";
    const status = code === 100410 || code === 100429 ? 429 : code === 109400 ? 422 : 502;
    throw new MarketDataProviderApiError(`BingX Spot API error: ${message}`, status);
  }
  return envelope.data;
}

function readPercentage(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string" || !/^-?\d+(?:\.\d+)?%?$/.test(value.trim())) {
    throw new MarketDataProviderApiError("BingX Spot returned an invalid 24h percentage change");
  }
  return Number(value.trim().replace(/%$/, ""));
}

function parseTicker(payload: unknown, expectedSymbol: string) {
  const data = readBingxData(payload);
  if (!Array.isArray(data) || data.length !== 1) {
    throw new MarketDataProviderApiError("BingX Spot returned an unexpected ticker result");
  }
  const ticker = asRecord(data[0], "BingX Spot");
  if (ticker.symbol !== expectedSymbol) {
    throw new MarketDataProviderApiError("BingX Spot ticker symbol did not match the requested market");
  }
  const price = readFiniteNumber(ticker.lastPrice, "last price", "BingX Spot");
  const changePercent = readPercentage(ticker.priceChangePercent);
  const quoteVolume = readFiniteNumber(ticker.quoteVolume, "24h quote volume", "BingX Spot");
  if (price <= 0 || quoteVolume < 0) {
    throw new MarketDataProviderApiError("BingX Spot returned out-of-range ticker values");
  }
  return { price, changePercent, quoteVolume };
}

function resolveSymbol(request: MarketDataRequest): string | null {
  const providerSymbol = request.providerSymbol ?? BINGX_SYMBOLS[request.symbol as keyof typeof BINGX_SYMBOLS];
  if (!providerSymbol) return null;
  const quoteCurrency = request.quoteCurrency ?? (providerSymbol.endsWith("-USDC") ? "USDC" : "USDT");
  return (
    (quoteCurrency === "USDT" && /^[A-Z0-9]{2,20}-USDT$/.test(providerSymbol)) ||
    (quoteCurrency === "USDC" && /^[A-Z0-9]{2,20}-USDC$/.test(providerSymbol))
  ) ? providerSymbol : null;
}

export function createBingxSpotAdapter(fetcher: PublicMarketDataFetcher = fetch): MarketDataProvider {
  return {
    id: "bingx-spot",
    displayName: "BingX Spot",
    assetClasses: ["crypto"],
    productTypes: ["spot"],
    capabilities: ["rest", "historical", "snapshots"],
    supportedSymbols: BINANCE_SUPPORTED_SYMBOLS,
    supportsSymbol(request) {
      return request.productType === "spot" && request.exchange === "BINGX" && resolveSymbol(request) !== null;
    },
    async getSnapshot(request: MarketDataRequest): Promise<MarketSnapshot> {
      const providerSymbol = resolveSymbol(request);
      if (!providerSymbol || (request.exchange && request.exchange !== "BINGX") ||
        (request.productType && request.productType !== "spot")) {
        throw new MarketDataProviderApiError(`BingX Spot does not support ${request.symbol}`, 422);
      }

      const limit = getSafeCandleLimit(request.limit);
      const tickerUrl = buildPublicApiUrl(BINGX_BASE_URL, "/openApi/spot/v1/ticker/24hr", new URLSearchParams({ symbol: providerSymbol }));
      const candlesUrl = buildPublicApiUrl(BINGX_BASE_URL, "/openApi/spot/v2/market/kline", new URLSearchParams({
        symbol: providerSymbol,
        interval: BINGX_INTERVALS[request.timeframe],
        limit: String(limit),
      }));
      const [tickerPayload, candlesPayload] = await Promise.all([
        requestPublicJson(fetcher, tickerUrl, "BingX Spot"),
        requestPublicJson(fetcher, candlesUrl, "BingX Spot"),
      ]);
      const ticker = parseTicker(tickerPayload, providerSymbol);
      const candles = parseCandleRows(readBingxData(candlesPayload), "BingX Spot", "descending");

      return {
        ...createMarketInstrument(request, {
          providerSymbol,
          ticker: providerSymbol,
          exchange: "BINGX",
          productType: "spot",
          quoteCurrency: request.quoteCurrency ?? (providerSymbol.endsWith("-USDC") ? "USDC" : "USDT"),
          volumeCurrency: request.quoteCurrency ?? (providerSymbol.endsWith("-USDC") ? "USDC" : "USDT"),
        }),
        providerId: "bingx-spot",
        price: ticker.price,
        changePercent: ticker.changePercent,
        volume24h: ticker.quoteVolume,
        marketCap: 0,
        candles,
      };
    },
  };
}

export const bingxSpotAdapter = createBingxSpotAdapter();
