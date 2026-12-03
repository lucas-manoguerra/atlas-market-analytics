import { describe, expect, it, vi } from "vitest";
import { createBingxSpotAdapter } from "../bingx-spot-adapter";

function response(payload: unknown, status = 200, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function envelope(data: unknown, code = 0) {
  return { code, msg: code === 0 ? "success" : "request limit", data };
}

describe("BingX Spot adapter", () => {
  it("normalizes public 24h ticker and OHLCV kline data", async () => {
    const first = Date.UTC(2026, 11, 1);
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/ticker/24hr")) {
        return response(envelope([{
          symbol: "BTC-USDT",
          lastPrice: "60000",
          priceChangePercent: "2.5%",
          quoteVolume: "1234567",
        }]));
      }
      return response(envelope([
        [first + 86_400_000, "60000", "62000", "59000", "61000", "13.5", first + 172_799_999, "820000"],
        [first, "59000", "61000", "58000", "60000", "12.5", first + 86_399_999, "750000"],
      ]));
    });

    const adapter = createBingxSpotAdapter(fetcher);
    const request = {
      symbol: "BTCUSD" as const,
      timeframe: "1D" as const,
      exchange: "BINGX",
      productType: "spot" as const,
      providerSymbol: "BTC-USDT",
      quoteCurrency: "USDT",
    };
    expect(adapter.supportsSymbol?.(request)).toBe(true);
    const snapshot = await adapter.getSnapshot(request);

    expect(snapshot).toMatchObject({
      providerId: "bingx-spot",
      productType: "spot",
      ticker: "BTC-USDT",
      providerSymbol: "BTC-USDT",
      exchange: "BINGX",
      quoteCurrency: "USDT",
      volumeCurrency: "USDT",
      price: 60_000,
      changePercent: 2.5,
      volume24h: 1_234_567,
    });
    expect(snapshot.candles).toEqual([
      { time: first / 1_000, open: 59_000, high: 61_000, low: 58_000, close: 60_000, volume: 12.5 },
      { time: first / 1_000 + 86_400, open: 60_000, high: 62_000, low: 59_000, close: 61_000, volume: 13.5 },
    ]);
    const urls = fetcher.mock.calls.map(([input]) => new URL(String(input)));
    expect(urls.find((url) => url.pathname.endsWith("/ticker/24hr"))?.searchParams.get("symbol")).toBe("BTC-USDT");
    expect(urls.find((url) => url.pathname.endsWith("/market/kline"))).toMatchObject({
      hostname: "open-api.bingx.com",
    });
    expect(urls.find((url) => url.pathname.endsWith("/market/kline"))?.searchParams.get("interval")).toBe("1d");
    expect(urls.every((url) => url.hostname === "open-api.bingx.com")).toBe(true);
  });

  it("rejects non-USDT quotes and malformed provider symbols before network access", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const adapter = createBingxSpotAdapter(fetcher);
    const request = {
      symbol: "DOGE-USDT",
      timeframe: "1D" as const,
      exchange: "BINGX",
      productType: "spot" as const,
      providerSymbol: "DOGE-USDT",
      quoteCurrency: "USDT",
    };
    expect(adapter.supportsSymbol?.({ ...request, quoteCurrency: "USD" })).toBe(false);
    expect(adapter.supportsSymbol?.({ ...request, providerSymbol: "DOGE&apikey=secret" })).toBe(false);
    await expect(adapter.getSnapshot({ ...request, providerSymbol: "DOGE&apikey=secret" }))
      .rejects.toMatchObject({ upstreamStatus: 422 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("maps public API rate limits without retrying", async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => response(envelope([], 100410)));
    await expect(createBingxSpotAdapter(fetcher).getSnapshot({
      symbol: "BTCUSD", timeframe: "1D", exchange: "BINGX", productType: "spot", providerSymbol: "BTC-USDT",
    })).rejects.toMatchObject({ upstreamStatus: 429 });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("rejects a ticker for a different instrument", async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = new URL(String(input));
      return url.pathname.endsWith("/ticker/24hr")
        ? response(envelope([{ symbol: "ETH-USDT", lastPrice: "3000", priceChangePercent: "1%", quoteVolume: "100" }]))
        : response(envelope([[Date.UTC(2026, 11, 1), "1", "2", "0.5", "1.5", "10"]]));
    });
    await expect(createBingxSpotAdapter(fetcher).getSnapshot({
      symbol: "BTCUSD", timeframe: "1D", exchange: "BINGX", productType: "spot", providerSymbol: "BTC-USDT",
    })).rejects.toThrow("BingX Spot ticker symbol did not match the requested market");
  });
});
