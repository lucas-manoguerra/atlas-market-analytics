import type { MarketDataProvider, MarketDataRequest } from "../domain/market-data-provider";
import { BINANCE_SUPPORTED_SYMBOLS, type Candle, type MarketSnapshot, type Timeframe } from "../domain/market.types";
import {
  createMarketInstrument,
  asRecord,
  buildPublicApiUrl,
  getSafeCandleLimit,
  MarketDataProviderApiError,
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

function readBingxData(payload: unknown, providerName: string): unknown {
  const envelope = asRecord(payload, providerName);
  const code = readFiniteNumber(envelope.code, "response code", providerName);
  if (code !== 0) {
    const message = typeof envelope.msg === "string" ? envelope.msg : "Unknown BingX API error";
    const status = code === 100410 || code === 100429 ? 429 : code === 109400 ? 422 : 502;
    throw new MarketDataProviderApiError(`${providerName} API error: ${message}`, status);
  }
  return envelope.data;
}

function parseTicker(payload: unknown, expectedSymbol: string) {
  const raw = readBingxData(payload, "BingX Perpetual");
  const ticker = Array.isArray(raw) ? (raw.length === 1 ? asRecord(raw[0], "BingX Perpetual") : null) : asRecord(raw, "BingX Perpetual");
  if (!ticker || ticker.symbol !== expectedSymbol) {
    throw new MarketDataProviderApiError("BingX Perpetual returned a mismatched ticker symbol");
  }

  const price = readFiniteNumber(ticker.lastPrice, "last price", "BingX Perpetual");
  const changePercent = readFiniteNumber(ticker.priceChangePercent, "24h percentage change", "BingX Perpetual");
  const quoteVolume = readFiniteNumber(ticker.quoteVolume, "24h quote volume", "BingX Perpetual");
  if (price <= 0 || quoteVolume < 0) {
    throw new MarketDataProviderApiError("BingX Perpetual returned out-of-range ticker values");
  }
  return { price, changePercent, quoteVolume };
}

function parseCandles(payload: unknown): Candle[] {
  const rows = readBingxData(payload, "BingX Perpetual");
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new MarketDataProviderApiError("BingX Perpetual returned no candlestick data");
  }

  const candles = rows.map((value, index): Candle => {
    const row = asRecord(value, "BingX Perpetual");
    const time = readFiniteNumber(row.time, `candle timestamp at index ${index}`, "BingX Perpetual");
    const open = readFiniteNumber(row.open, `candle open at index ${index}`, "BingX Perpetual");
    const high = readFiniteNumber(row.high, `candle high at index ${index}`, "BingX Perpetual");
    const low = readFiniteNumber(row.low, `candle low at index ${index}`, "BingX Perpetual");
    const close = readFiniteNumber(row.close, `candle close at index ${index}`, "BingX Perpetual");
    const volume = readFiniteNumber(row.volume, `candle volume at index ${index}`, "BingX Perpetual");
    if (time <= 0 || open <= 0 || high < Math.max(open, close) || low > Math.min(open, close) || low <= 0 || volume < 0) {
      throw new MarketDataProviderApiError(`BingX Perpetual returned invalid OHLCV values at index ${index}`);
    }
    return { time: Math.floor(time / 1_000), open, high, low, close, volume };
  }).sort((left, right) => left.time - right.time);

  for (let index = 1; index < candles.length; index += 1) {
    const previous = candles[index - 1];
    const current = candles[index];
    if (!previous || !current || current.time <= previous.time) {
      throw new MarketDataProviderApiError("BingX Perpetual candles contain duplicate or invalid timestamps");
    }
  }
  return candles;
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

export function createBingxSwapAdapter(fetcher: PublicMarketDataFetcher = fetch): MarketDataProvider {
  return {
    id: "bingx-swap",
    displayName: "BingX Perpetual Swap",
    assetClasses: ["crypto", "futures"],
    productTypes: ["perpetual"],
    capabilities: ["rest", "historical", "snapshots"],
    supportedSymbols: BINANCE_SUPPORTED_SYMBOLS,
    supportsSymbol(request) {
      return request.productType === "perpetual" && request.exchange === "BINGX" && resolveSymbol(request) !== null;
    },
    async getSnapshot(request: MarketDataRequest): Promise<MarketSnapshot> {
      const providerSymbol = resolveSymbol(request);
      if (!providerSymbol || (request.productType && request.productType !== "perpetual")) {
        throw new MarketDataProviderApiError(`BingX Perpetual does not support ${request.symbol}`, 422);
      }

      const limit = getSafeCandleLimit(request.limit);
      const tickerUrl = buildPublicApiUrl(BINGX_BASE_URL, "/openApi/swap/v2/quote/ticker", new URLSearchParams({ symbol: providerSymbol }));
      const candlesUrl = buildPublicApiUrl(BINGX_BASE_URL, "/openApi/swap/v3/quote/klines", new URLSearchParams({
        symbol: providerSymbol,
        interval: BINGX_INTERVALS[request.timeframe],
        limit: String(limit),
      }));
      const [tickerPayload, candlesPayload] = await Promise.all([
        requestPublicJson(fetcher, tickerUrl, "BingX Perpetual"),
        requestPublicJson(fetcher, candlesUrl, "BingX Perpetual"),
      ]);
      const ticker = parseTicker(tickerPayload, providerSymbol);
      const candles = parseCandles(candlesPayload);

      return {
        ...createMarketInstrument(request, {
          providerSymbol, ticker: providerSymbol.replaceAll("-", "") + ".P",
          exchange: "BINGX", productType: "perpetual", quoteCurrency: request.quoteCurrency ?? (providerSymbol.endsWith("-USDC") ? "USDC" : "USDT"),
          volumeCurrency: request.quoteCurrency ?? (providerSymbol.endsWith("-USDC") ? "USDC" : "USDT"), nameSuffix: " Perpetual",
        }),
        providerId: "bingx-swap",
        price: ticker.price,
        changePercent: ticker.changePercent,
        volume24h: ticker.quoteVolume,
        marketCap: 0,
        candles,
      };
    },
  };
}

export const bingxSwapAdapter = createBingxSwapAdapter();
