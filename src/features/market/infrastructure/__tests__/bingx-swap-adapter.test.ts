import { describe, expect, it, vi } from "vitest";
import { createBingxSwapAdapter } from "../bingx-swap-adapter";

function response(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

function envelope(data: unknown, code = 0) {
  return { code, msg: code === 0 ? "success" : "request limit", data };
}

describe("BingX perpetual adapter", () => {
  it("normalizes public ticker and named OHLCV candle fields", async () => {
    const first = Date.UTC(2026, 11, 1);
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/ticker")) {
        return response(envelope({
          symbol: "BTC-USDT",
          lastPrice: "60000",
          priceChangePercent: "2.5",
          quoteVolume: "1234567",
        }));
      }
      return response(envelope([
        { time: first + 86_400_000, open: "59000", high: "61000", low: "58000", close: "60000", volume: "12.5" },
        { time: first, open: "58000", high: "60000", low: "57000", close: "59000", volume: "10" },
      ]));
    });

    const adapter = createBingxSwapAdapter(fetcher);
    const snapshot = await adapter.getSnapshot({
      symbol: "BTCUSD", timeframe: "1D", exchange: "BINGX", productType: "perpetual", providerSymbol: "BTC-USDT",
    });

    expect(snapshot).toMatchObject({
      providerId: "bingx-swap",
      productType: "perpetual",
      ticker: "BTCUSDT.P",
      providerSymbol: "BTC-USDT",
      exchange: "BINGX",
      quoteCurrency: "USDT",
      volumeCurrency: "USDT",
      price: 60_000,
      changePercent: 2.5,
      volume24h: 1_234_567,
    });
    expect(snapshot.candles.map((item) => item.time)).toEqual([first / 1_000, first / 1_000 + 86_400]);
    const urls = fetcher.mock.calls.map(([input]) => new URL(String(input)));
    expect(urls.find((url) => url.pathname.endsWith("/klines"))?.searchParams.get("interval")).toBe("1d");
    expect(urls.every((url) => url.hostname === "open-api.bingx.com")).toBe(true);
  });

  it("maps BingX rate-limit errors and does not retry", async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => response(envelope([], 100410)));
    await expect(createBingxSwapAdapter(fetcher).getSnapshot({
      symbol: "BTCUSD", timeframe: "1D", exchange: "BINGX", productType: "perpetual", providerSymbol: "BTC-USDT",
    })).rejects.toMatchObject({ upstreamStatus: 429 });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("rejects unsupported products and malformed provider symbols without HTTP requests", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const adapter = createBingxSwapAdapter(fetcher);
    expect(adapter.supportsSymbol?.({ symbol: "BTCUSD", timeframe: "1D", exchange: "BINGX", productType: "perpetual", providerSymbol: "BTC-USDT" })).toBe(true);
    expect(adapter.supportsSymbol?.({ symbol: "BTCUSD", timeframe: "1D", exchange: "BINGX", productType: "spot", providerSymbol: "BTC-USDT" })).toBe(false);
    await expect(adapter.getSnapshot({ symbol: "BTCUSD", timeframe: "1D", exchange: "BINGX", productType: "perpetual", providerSymbol: "BTC&USDT" }))
      .rejects.toMatchObject({ upstreamStatus: 422 });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
