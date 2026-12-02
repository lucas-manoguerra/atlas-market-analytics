import type { MarketDataProvider, MarketDataRequest } from "../domain/market-data-provider";
import { BINANCE_SUPPORTED_SYMBOLS, MARKET_CATALOG, type MarketSnapshot, type Timeframe } from "../domain/market.types";
import {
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
  "1m": "1", "5m": "5", "15m": "15", "1H": "60", "4H": "240", "1D": "D", "1W": "W",
};
const BYBIT_SYMBOLS: Record<(typeof BINANCE_SUPPORTED_SYMBOLS)[number], string> = {
  BTCUSD: "BTCUSDT", ETHUSD: "ETHUSDT", SOLUSD: "SOLUSDT",
};

function readBybitResult(payload: unknown): Record<string, unknown> {
  const envelope = asRecord(payload, "Bybit Spot");
  const code = readFiniteNumber(envelope.retCode, "response code", "Bybit Spot");
  if (code !== 0) {
    const status = code === 10006 || code === 10018 ? 429 : code === 10005 ? 403 : 502;
    const message = typeof envelope.retMsg === "string" ? envelope.retMsg : "Unknown Bybit API error";
    throw new MarketDataProviderApiError(`Bybit Spot API error: ${message}`, status);
  }
  return asRecord(envelope.result, "Bybit Spot");
}

function parseTicker(payload: unknown, expectedSymbol: string) {
  const result = readBybitResult(payload);
  if (!Array.isArray(result.list) || result.list.length !== 1) {
    throw new MarketDataProviderApiError("Bybit Spot returned an unexpected ticker result");
  }
  const ticker = asRecord(result.list[0], "Bybit Spot");
  if (ticker.symbol !== expectedSymbol) {
    throw new MarketDataProviderApiError("Bybit Spot ticker symbol did not match the requested market");
  }
  const price = readFiniteNumber(ticker.lastPrice, "last price", "Bybit Spot");
  const changeRatio = readFiniteNumber(ticker.price24hPcnt, "24h percentage change", "Bybit Spot");
  const quoteVolume = readFiniteNumber(ticker.turnover24h, "24h quote turnover", "Bybit Spot");
  if (price <= 0 || quoteVolume < 0) {
    throw new MarketDataProviderApiError("Bybit Spot returned out-of-range ticker values");
  }
  return { price, changePercent: changeRatio * 100, quoteVolume };
}

function resolveSymbol(request: MarketDataRequest): string | null {
  const symbol = request.providerSymbol ?? BYBIT_SYMBOLS[request.symbol as keyof typeof BYBIT_SYMBOLS];
  return symbol && /^[A-Z0-9]{2,20}USDT$/.test(symbol) ? symbol : null;
}

export function createBybitSpotAdapter(fetcher: PublicMarketDataFetcher = fetch): MarketDataProvider {
  return {
    id: "bybit-spot",
    displayName: "Bybit Spot",
    assetClasses: ["crypto"],
    productTypes: ["spot"],
    capabilities: ["rest", "historical", "snapshots"],
    supportedSymbols: BINANCE_SUPPORTED_SYMBOLS,
    supportsSymbol(request) {
      return request.productType === "spot" && request.exchange === "BYBIT" && resolveSymbol(request) !== null;
    },
    async getSnapshot(request: MarketDataRequest): Promise<MarketSnapshot> {
      const providerSymbol = resolveSymbol(request);
      if (!providerSymbol || (request.productType && request.productType !== "spot")) {
        throw new MarketDataProviderApiError(`Bybit Spot does not support ${request.symbol}`, 422);
      }
      const instrument = MARKET_CATALOG.find((item) => item.symbol === request.symbol);
      if (!instrument) throw new MarketDataProviderApiError(`Unknown Atlas market symbol: ${request.symbol}`, 422);

      const limit = getSafeCandleLimit(request.limit);
      const tickerUrl = buildPublicApiUrl(BYBIT_BASE_URL, "/v5/market/tickers", new URLSearchParams({ category: "spot", symbol: providerSymbol }));
      const candlesUrl = buildPublicApiUrl(BYBIT_BASE_URL, "/v5/market/kline", new URLSearchParams({
        category: "spot", symbol: providerSymbol, interval: BYBIT_INTERVALS[request.timeframe], limit: String(limit),
      }));
      const [tickerPayload, candlesPayload] = await Promise.all([
        requestPublicJson(fetcher, tickerUrl, "Bybit Spot"),
        requestPublicJson(fetcher, candlesUrl, "Bybit Spot"),
      ]);
      const ticker = parseTicker(tickerPayload, providerSymbol);
      const candles = parseCandleRows(readBybitResult(candlesPayload).list, "Bybit Spot", "descending");

      return {
        ...instrument,
        providerId: "bybit-spot",
        name: `${instrument.name.split(" / ")[0]} / Tether (USDT)`,
        ticker: providerSymbol,
        providerSymbol,
        exchange: "BYBIT",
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

export const bybitSpotAdapter = createBybitSpotAdapter();
