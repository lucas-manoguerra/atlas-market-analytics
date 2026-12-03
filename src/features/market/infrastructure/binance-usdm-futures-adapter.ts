import type { MarketDataProvider, MarketDataRequest } from "../domain/market-data-provider";
import { BINANCE_SUPPORTED_SYMBOLS, type MarketSnapshot, type Timeframe } from "../domain/market.types";
import {
  createMarketInstrument,
  buildPublicApiUrl,
  getSafeCandleLimit,
  MarketDataProviderApiError,
  parseCandleRows,
  readFiniteNumber,
  requestPublicJson,
  type PublicMarketDataFetcher,
} from "./public-market-data-utils";

const BINANCE_FUTURES_BASE_URL = "https://fapi.binance.com";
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

function parseTicker(payload: unknown, expectedSymbol: string) {
  const record = typeof payload === "object" && payload !== null && !Array.isArray(payload)
    ? payload as Record<string, unknown>
    : null;

  if (!record || record.symbol !== expectedSymbol) {
    throw new MarketDataProviderApiError("Binance USDⓈ-M returned a malformed or mismatched ticker");
  }

  const price = readFiniteNumber(record.lastPrice, "last price", "Binance USDⓈ-M");
  const changePercent = readFiniteNumber(record.priceChangePercent, "24h percentage change", "Binance USDⓈ-M");
  const quoteVolume = readFiniteNumber(record.quoteVolume, "24h quote volume", "Binance USDⓈ-M");

  if (price <= 0 || quoteVolume < 0) {
    throw new MarketDataProviderApiError("Binance USDⓈ-M returned out-of-range ticker values");
  }

  return { price, changePercent, quoteVolume };
}

function resolveSymbol(request: MarketDataRequest): string | null {
  const providerSymbol = request.providerSymbol ?? BINANCE_SYMBOLS[request.symbol as keyof typeof BINANCE_SYMBOLS];
  if (!providerSymbol) return null;
  const quoteCurrency = request.quoteCurrency ?? (providerSymbol.endsWith("USDC") ? "USDC" : "USDT");
  return (
    (quoteCurrency === "USDT" && /^[A-Z0-9]{2,20}USDT$/.test(providerSymbol)) ||
    (quoteCurrency === "USDC" && /^[A-Z0-9]{2,20}USDC$/.test(providerSymbol))
  ) ? providerSymbol : null;
}

export function createBinanceUsdmFuturesAdapter(fetcher: PublicMarketDataFetcher = fetch): MarketDataProvider {
  return {
    id: "binance-usdm-futures",
    displayName: "Binance USDⓈ-M Perpetual",
    assetClasses: ["crypto", "futures"],
    productTypes: ["perpetual", "future"],
    capabilities: ["rest", "historical", "snapshots"],
    supportedSymbols: BINANCE_SUPPORTED_SYMBOLS,
    supportsSymbol(request) {
      return request.exchange === "BINANCE" && request.productType === "perpetual" && resolveSymbol(request) !== null;
    },
    async getSnapshot(request: MarketDataRequest): Promise<MarketSnapshot> {
      const providerSymbol = resolveSymbol(request);
      if (!providerSymbol || (request.productType && request.productType !== "perpetual")) {
        throw new MarketDataProviderApiError(`Binance USDⓈ-M does not support ${request.symbol}`, 422);
      }

      const limit = getSafeCandleLimit(request.limit);
      const interval = BINANCE_INTERVALS[request.timeframe];
      const tickerUrl = buildPublicApiUrl(BINANCE_FUTURES_BASE_URL, "/fapi/v1/ticker/24hr", new URLSearchParams({ symbol: providerSymbol }));
      const candlesUrl = buildPublicApiUrl(BINANCE_FUTURES_BASE_URL, "/fapi/v1/klines", new URLSearchParams({
        symbol: providerSymbol,
        interval,
        limit: String(limit),
      }));

      const [tickerPayload, candlesPayload] = await Promise.all([
        requestPublicJson(fetcher, tickerUrl, "Binance USDⓈ-M"),
        requestPublicJson(fetcher, candlesUrl, "Binance USDⓈ-M"),
      ]);

      const ticker = parseTicker(tickerPayload, providerSymbol);
      const candles = parseCandleRows(candlesPayload, "Binance USDⓈ-M");

      return {
        ...createMarketInstrument(request, {
          providerSymbol: providerSymbol,
          ticker: providerSymbol,
          exchange: "BINANCE",
          productType: "perpetual",
          quoteCurrency: request.quoteCurrency ?? (providerSymbol.endsWith("USDC") ? "USDC" : "USDT"),
          volumeCurrency: request.quoteCurrency ?? (providerSymbol.endsWith("USDC") ? "USDC" : "USDT"),
          nameSuffix: " Perpetual",
        }),
        providerId: "binance-usdm-futures",
        price: ticker.price,
        changePercent: ticker.changePercent,
        volume24h: ticker.quoteVolume,
        marketCap: 0,
        candles,
      };
    },
  };
}

export const binanceUsdmFuturesAdapter = createBinanceUsdmFuturesAdapter();
