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
  "1m": "1m",
  "5m": "5m",
  "15m": "15m",
  "1H": "1H",
  "4H": "4H",
  "1D": "1D",
  "1W": "1W",
};
const OKX_SYMBOLS: Record<(typeof BINANCE_SUPPORTED_SYMBOLS)[number], string> = {
  BTCUSD: "BTC-USDT-SWAP",
  ETHUSD: "ETH-USDT-SWAP",
  SOLUSD: "SOL-USDT-SWAP",
};

function readOkxData(payload: unknown, providerName: string): unknown[] {
  const envelope = asRecord(payload, providerName);
  if (envelope.code !== "0") {
    const message = typeof envelope.msg === "string" ? envelope.msg : "Unknown OKX API error";
    const status = envelope.code === "50011" || envelope.code === "50040" ? 429 : 502;
    throw new MarketDataProviderApiError(`${providerName} API error: ${message}`, status);
  }

  if (!Array.isArray(envelope.data)) {
    throw new MarketDataProviderApiError(`${providerName} returned an unexpected data array`);
  }

  return envelope.data;
}

function parseTicker(payload: unknown, expectedInstrumentId: string) {
  const rows = readOkxData(payload, "OKX Swap");
  if (rows.length !== 1) {
    throw new MarketDataProviderApiError("OKX Swap returned an unexpected ticker result");
  }

  const ticker = asRecord(rows[0], "OKX Swap");
  if (ticker.instId !== expectedInstrumentId) {
    throw new MarketDataProviderApiError("OKX Swap ticker instrument did not match the requested market");
  }

  const price = readFiniteNumber(ticker.last, "last price", "OKX Swap");
  const open24h = readFiniteNumber(ticker.open24h, "24h open price", "OKX Swap");
  const baseVolume = readFiniteNumber(ticker.volCcy24h, "24h base-currency volume", "OKX Swap");

  if (price <= 0 || open24h <= 0 || baseVolume < 0) {
    throw new MarketDataProviderApiError("OKX Swap returned out-of-range ticker values");
  }

  return { price, changePercent: ((price - open24h) / open24h) * 100, baseVolume };
}

function resolveSymbol(request: MarketDataRequest): string | null {
  const instrumentId = request.providerSymbol ?? OKX_SYMBOLS[request.symbol as keyof typeof OKX_SYMBOLS];
  return instrumentId && /^[A-Z0-9]{2,20}-USDT-SWAP$/.test(instrumentId) ? instrumentId : null;
}

export function createOkxSwapAdapter(fetcher: PublicMarketDataFetcher = fetch): MarketDataProvider {
  return {
    id: "okx-swap",
    displayName: "OKX Perpetual Swap",
    assetClasses: ["crypto", "futures"],
    productTypes: ["perpetual"],
    capabilities: ["rest", "historical", "snapshots"],
    supportedSymbols: BINANCE_SUPPORTED_SYMBOLS,
    supportsSymbol(request) {
      return request.exchange === "OKX" && request.productType === "perpetual" && resolveSymbol(request) !== null && (!request.quoteCurrency || request.quoteCurrency === "USDT");
    },
    async getSnapshot(request: MarketDataRequest): Promise<MarketSnapshot> {
      const instrumentId = resolveSymbol(request);
      if (!instrumentId || (request.productType && request.productType !== "perpetual") || (request.quoteCurrency && request.quoteCurrency !== "USDT")) {
        throw new MarketDataProviderApiError(`OKX Swap does not support ${request.symbol}`, 422);
      }

      const limit = getSafeCandleLimit(request.limit);
      const tickerUrl = buildPublicApiUrl(OKX_BASE_URL, "/api/v5/market/ticker", new URLSearchParams({
        instId: instrumentId,
      }));
      const candlesUrl = buildPublicApiUrl(OKX_BASE_URL, "/api/v5/market/candles", new URLSearchParams({
        instId: instrumentId,
        bar: OKX_INTERVALS[request.timeframe],
        limit: String(limit),
      }));

      const [tickerPayload, candlesPayload] = await Promise.all([
        requestPublicJson(fetcher, tickerUrl, "OKX Swap"),
        requestPublicJson(fetcher, candlesUrl, "OKX Swap"),
      ]);

      const ticker = parseTicker(tickerPayload, instrumentId);
      const candleRows = readOkxData(candlesPayload, "OKX Swap").map((row) => {
        if (!Array.isArray(row) || row.length < 7) {
          throw new MarketDataProviderApiError("OKX Swap returned an invalid candle row");
        }

        // Convert native contract lots into the base-asset quantity (volCcy).
        return [...row.slice(0, 5), row[6]];
      });
      const candles = parseCandleRows(candleRows, "OKX Swap", "descending");

      return {
        ...createMarketInstrument(request, {
          providerSymbol: instrumentId, ticker: instrumentId,
          exchange: "OKX", productType: "perpetual", quoteCurrency: request.quoteCurrency ?? "USDT",
          volumeCurrency: instrumentId.split("-")[0] ?? "BASE", nameSuffix: " Perpetual",
        }),
        providerId: "okx-swap",
        price: ticker.price,
        changePercent: ticker.changePercent,
        volume24h: ticker.baseVolume,
        marketCap: 0,
        candles,
      };
    },
  };
}

export const okxSwapAdapter = createOkxSwapAdapter();
