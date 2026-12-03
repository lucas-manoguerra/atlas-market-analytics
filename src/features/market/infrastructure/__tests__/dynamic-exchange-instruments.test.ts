import { describe, expect, it, vi } from "vitest";
import { createBinanceSpotAdapter } from "../binance-spot-adapter";
import { createBinanceUsdmFuturesAdapter } from "../binance-usdm-futures-adapter";
import { createBybitSpotAdapter } from "../bybit-spot-adapter";
import { createBybitLinearAdapter } from "../bybit-linear-adapter";
import { createOkxSpotAdapter } from "../okx-spot-adapter";
import { createOkxSwapAdapter } from "../okx-swap-adapter";
import { createBingxSwapAdapter } from "../bingx-swap-adapter";
import { createBingxSpotAdapter } from "../bingx-spot-adapter";
import type { MarketDataProvider, MarketDataRequest } from "../../domain/market-data-provider";

const timestamp = Date.UTC(2026, 11, 1);

function response(payload: unknown): Response {
  return new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
}

function fetchForInstrument(providerId: string, providerSymbol: string): typeof fetch {
  return vi.fn<typeof fetch>().mockImplementation(async (input) => {
    const url = new URL(String(input));
    if (providerId.startsWith("binance")) {
      return url.pathname.includes("ticker")
        ? response({ symbol: providerSymbol, lastPrice: "0.25", priceChangePercent: "3.5", quoteVolume: "98765" })
        : response([[timestamp, "0.2", "0.3", "0.19", "0.25", "123", timestamp + 86_399_999]]);
    }
    if (providerId.startsWith("bybit")) {
      return url.pathname.endsWith("/tickers")
        ? response({ retCode: 0, retMsg: "OK", result: { list: [{ symbol: providerSymbol, lastPrice: "0.25", price24hPcnt: "0.035", turnover24h: "98765" }] } })
        : response({ retCode: 0, retMsg: "OK", result: { list: [[String(timestamp), "0.2", "0.3", "0.19", "0.25", "123", "98765"]] } });
    }
    if (providerId.startsWith("okx")) {
      return url.pathname.endsWith("/ticker")
        ? response({ code: "0", data: [{ instId: providerSymbol, last: "0.25", open24h: "0.24", volCcy24h: "98765" }] })
        : response({ code: "0", data: [[String(timestamp), "0.2", "0.3", "0.19", "0.25", "123", "456", "98765", "1"]] });
    }
    if (providerId === "bingx-spot") {
      return url.pathname.endsWith("/ticker/24hr")
        ? response({ code: 0, msg: "success", data: [{ symbol: providerSymbol, lastPrice: "0.25", priceChangePercent: "3.5", quoteVolume: "98765" }] })
        : response({ code: 0, msg: "success", data: [[timestamp, "0.2", "0.3", "0.19", "0.25", "123", timestamp + 86_399_999, "98765"]] });
    }
    return url.pathname.endsWith("/ticker")
      ? response({ code: 0, msg: "success", data: { symbol: providerSymbol, lastPrice: "0.25", priceChangePercent: "3.5", quoteVolume: "98765" } })
      : response({ code: 0, msg: "success", data: [{ time: timestamp, open: "0.2", high: "0.3", low: "0.19", close: "0.25", volume: "123" }] });
  });
}

const cases: { name: string; providerId: string; symbol: string; productType: "spot" | "perpetual"; exchange: string; factory: (fetcher: typeof fetch) => MarketDataProvider }[] = [
  { name: "Binance Spot", providerId: "binance-spot", symbol: "DOGEUSDT", productType: "spot", exchange: "BINANCE", factory: createBinanceSpotAdapter },
  { name: "Binance USDⓈ-M", providerId: "binance-usdm-futures", symbol: "DOGEUSDT", productType: "perpetual", exchange: "BINANCE", factory: createBinanceUsdmFuturesAdapter },
  { name: "Bybit Spot", providerId: "bybit-spot", symbol: "DOGEUSDT", productType: "spot", exchange: "BYBIT", factory: createBybitSpotAdapter },
  { name: "Bybit Linear", providerId: "bybit-linear", symbol: "DOGEUSDT", productType: "perpetual", exchange: "BYBIT", factory: createBybitLinearAdapter },
  { name: "OKX Spot", providerId: "okx-spot", symbol: "DOGE-USDT", productType: "spot", exchange: "OKX", factory: createOkxSpotAdapter },
  { name: "OKX Swap", providerId: "okx-swap", symbol: "DOGE-USDT-SWAP", productType: "perpetual", exchange: "OKX", factory: createOkxSwapAdapter },
  { name: "BingX Spot", providerId: "bingx-spot", symbol: "DOGE-USDT", productType: "spot", exchange: "BINGX", factory: createBingxSpotAdapter },
  { name: "BingX Swap", providerId: "bingx-swap", symbol: "DOGE-USDT", productType: "perpetual", exchange: "BINGX", factory: createBingxSwapAdapter },
];

const usdcCases: typeof cases = [
  { name: "Binance Spot USDC", providerId: "binance-spot", symbol: "DOGEUSDC", productType: "spot", exchange: "BINANCE", factory: createBinanceSpotAdapter },
  { name: "Binance USDⓈ-M USDC", providerId: "binance-usdm-futures", symbol: "DOGEUSDC", productType: "perpetual", exchange: "BINANCE", factory: createBinanceUsdmFuturesAdapter },
  { name: "Bybit Spot USDC", providerId: "bybit-spot", symbol: "DOGEUSDC", productType: "spot", exchange: "BYBIT", factory: createBybitSpotAdapter },
  { name: "Bybit Linear USDC", providerId: "bybit-linear", symbol: "DOGEPERP", productType: "perpetual", exchange: "BYBIT", factory: createBybitLinearAdapter },
  { name: "OKX Spot USDC", providerId: "okx-spot", symbol: "DOGE-USDC", productType: "spot", exchange: "OKX", factory: createOkxSpotAdapter },
  { name: "BingX Spot USDC", providerId: "bingx-spot", symbol: "DOGE-USDC", productType: "spot", exchange: "BINGX", factory: createBingxSpotAdapter },
  { name: "BingX Swap USDC", providerId: "bingx-swap", symbol: "DOGE-USDC", productType: "perpetual", exchange: "BINGX", factory: createBingxSwapAdapter },
];

describe("dynamic exchange instruments", () => {
  it.each(cases)("rejects non-USDT quotes and malformed provider symbols on $name", ({ symbol, productType, exchange, factory }) => {
    const adapter = factory(vi.fn<typeof fetch>());
    const request: MarketDataRequest = {
      symbol, providerSymbol: symbol, name: "DOGE / USDT", exchange, productType, quoteCurrency: "USDT", timeframe: "1D",
    };

    expect(adapter.supportsSymbol?.({ ...request, quoteCurrency: "USD" })).toBe(false);
    expect(adapter.supportsSymbol?.({ ...request, providerSymbol: "DOGE&apikey=secret" })).toBe(false);
  });

  it.each(usdcCases)("accepts and normalizes USDC markets on $name", async ({ providerId, symbol, productType, exchange, factory }) => {
    const fetcher = fetchForInstrument(providerId, symbol);
    const adapter = factory(fetcher);
    const request: MarketDataRequest = {
      symbol, providerSymbol: symbol, name: "DOGE / USDC", exchange, productType, quoteCurrency: "USDC", timeframe: "1D",
    };

    expect(adapter.supportsSymbol?.(request)).toBe(true);
    expect(adapter.supportsSymbol?.({ ...request, quoteCurrency: "USDT" })).toBe(false);
    const snapshot = await adapter.getSnapshot(request);
    expect(snapshot).toMatchObject({
      symbol, providerId, providerSymbol: symbol, exchange, productType,
      quoteCurrency: "USDC", volumeCurrency: "USDC", price: 0.25,
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("keeps OKX USDC-settled perpetuals unsupported until an active linear USDC contract is listed", () => {
    const adapter = createOkxSwapAdapter(vi.fn<typeof fetch>());
    expect(adapter.supportsSymbol?.({
      symbol: "DOGE-USDC-SWAP", providerSymbol: "DOGE-USDC-SWAP", exchange: "OKX",
      productType: "perpetual", quoteCurrency: "USDC", timeframe: "1D",
    })).toBe(false);
  });

  it.each(cases)("opens a non-canonical DOGE instrument on $name", async ({ providerId, symbol, productType, exchange, factory }) => {
    const fetcher = fetchForInstrument(providerId, symbol);
    const adapter = factory(fetcher);
    const request: MarketDataRequest = {
      symbol,
      providerSymbol: symbol,
      name: "DOGE / USDT",
      exchange,
      productType,
      quoteCurrency: "USDT",
      timeframe: "1D",
    };

    expect(adapter.supportsSymbol?.(request)).toBe(true);
    const snapshot = await adapter.getSnapshot(request);
    expect(snapshot).toMatchObject({
      symbol,
      providerId,
      providerSymbol: symbol,
      exchange,
      productType,
      quoteCurrency: "USDT",
      price: 0.25,
      candles: [{ open: 0.2, high: 0.3, low: 0.19, close: 0.25 }],
    });
    expect(snapshot.volumeCurrency).toBe(productType === "perpetual" && providerId === "okx-swap" ? "DOGE" : "USDT");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
