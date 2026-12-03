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

const BYBIT_BASE_URL = "https://api.bybit.com";
const BYBIT_INTERVALS: Record<Timeframe, string> = {
  "1m": "1",
  "5m": "5",
  "15m": "15",
  "1H": "60",
  "4H": "240",
  "1D": "D",
  "1W": "W",
};
const BYBIT_SYMBOLS: Record<(typeof BINANCE_SUPPORTED_SYMBOLS)[number], string> = {
  BTCUSD: "BTCUSDT",
  ETHUSD: "ETHUSDT",
  SOLUSD: "SOLUSDT",
};

function readBybitResult(payload: unknown, providerName: string): Record<string, unknown> {
  const envelope = asRecord(payload, providerName);
  const code = readFiniteNumber(envelope.retCode, "response code", providerName);

  if (code !== 0) {
    const status = code === 10006 || code === 10018 ? 429 : code === 10005 ? 403 : 502;
    const message = typeof envelope.retMsg === "string" ? envelope.retMsg : "Unknown Bybit API error";
    throw new MarketDataProviderApiError(`${providerName} API error: ${message}`, status);
  }

  return asRecord(envelope.result, providerName);
}

function parseTicker(payload: unknown, expectedSymbol: string) {
  const result = readBybitResult(payload, "Bybit Linear");
  if (!Array.isArray(result.list) || result.list.length !== 1) {
    throw new MarketDataProviderApiError("Bybit Linear returned an unexpected ticker result");
  }

  const ticker = asRecord(result.list[0], "Bybit Linear");
  if (ticker.symbol !== expectedSymbol) {
    throw new MarketDataProviderApiError("Bybit Linear ticker symbol did not match the requested market");
  }

  const price = readFiniteNumber(ticker.lastPrice, "last price", "Bybit Linear");
  const percentChangeRatio = readFiniteNumber(ticker.price24hPcnt, "24h percentage change", "Bybit Linear");
  const quoteVolume = readFiniteNumber(ticker.turnover24h, "24h quote turnover", "Bybit Linear");

  if (price <= 0 || quoteVolume < 0) {
    throw new MarketDataProviderApiError("Bybit Linear returned out-of-range ticker values");
  }

  return { price, changePercent: percentChangeRatio * 100, quoteVolume };
}

function resolveSymbol(request: MarketDataRequest): string | null {
  const providerSymbol = request.providerSymbol ?? BYBIT_SYMBOLS[request.symbol as keyof typeof BYBIT_SYMBOLS];
  if (!providerSymbol) return null;
  const quoteCurrency = request.quoteCurrency ?? (providerSymbol.endsWith("PERP") ? "USDC" : "USDT");
  return quoteCurrency === "USDT" && /^[A-Z0-9]{2,20}USDT$/.test(providerSymbol) ||
    quoteCurrency === "USDC" && /^[A-Z0-9]{2,20}PERP$/.test(providerSymbol) ? providerSymbol : null;
}

export function createBybitLinearAdapter(fetcher: PublicMarketDataFetcher = fetch): MarketDataProvider {
  return {
    id: "bybit-linear",
    displayName: "Bybit Linear Perpetual",
    assetClasses: ["crypto", "futures"],
    productTypes: ["perpetual", "future"],
    capabilities: ["rest", "historical", "snapshots"],
    supportedSymbols: BINANCE_SUPPORTED_SYMBOLS,
    supportsSymbol(request) {
      return request.exchange === "BYBIT" && request.productType === "perpetual" && resolveSymbol(request) !== null;
    },
    async getSnapshot(request: MarketDataRequest): Promise<MarketSnapshot> {
      const providerSymbol = resolveSymbol(request);
      if (!providerSymbol || (request.productType && request.productType !== "perpetual")) {
        throw new MarketDataProviderApiError(`Bybit Linear does not support ${request.symbol}`, 422);
      }

      const limit = getSafeCandleLimit(request.limit);
      const tickerUrl = buildPublicApiUrl(BYBIT_BASE_URL, "/v5/market/tickers", new URLSearchParams({
        category: "linear",
        symbol: providerSymbol,
      }));
      const candlesUrl = buildPublicApiUrl(BYBIT_BASE_URL, "/v5/market/kline", new URLSearchParams({
        category: "linear",
        symbol: providerSymbol,
        interval: BYBIT_INTERVALS[request.timeframe],
        limit: String(limit),
      }));

      const [tickerPayload, candlesPayload] = await Promise.all([
        requestPublicJson(fetcher, tickerUrl, "Bybit Linear"),
        requestPublicJson(fetcher, candlesUrl, "Bybit Linear"),
      ]);

      const ticker = parseTicker(tickerPayload, providerSymbol);
      const candleResult = readBybitResult(candlesPayload, "Bybit Linear");
      const candles = parseCandleRows(candleResult.list, "Bybit Linear", "descending");

      return {
        ...createMarketInstrument(request, {
          providerSymbol: providerSymbol,
          ticker: providerSymbol,
          exchange: "BYBIT",
          productType: "perpetual",
          quoteCurrency: request.quoteCurrency ?? (providerSymbol.endsWith("PERP") ? "USDC" : "USDT"),
          volumeCurrency: request.quoteCurrency ?? (providerSymbol.endsWith("PERP") ? "USDC" : "USDT"),
          nameSuffix: " Perpetual",
        }),
        providerId: "bybit-linear",
        price: ticker.price,
        changePercent: ticker.changePercent,
        volume24h: ticker.quoteVolume,
        marketCap: 0,
        candles,
      };
    },
  };
}

export const bybitLinearAdapter = createBybitLinearAdapter();
