import { describe, expect, it, vi } from "vitest";
import { createBitunixFuturesAdapter } from "../bitunix-futures-adapter";

function response(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

function ticker(symbol: string) {
  return { symbol, lastPrice: "60000", open: "59000", quoteVol: "1234567", baseVol: "20" };
}

function candle(time: number) {
  return { open: "59000", high: "61000", low: "58000", close: "60000", baseVol: "12.5", quoteVol: "750000", time: String(time) };
}

describe("Bitunix Futures adapter", () => {
  it.each(["USDT", "USDC"])("normalizes %s perpetual tickers and historical candles", async (quoteCurrency) => {
    const symbol = `BTC${quoteCurrency}`;
    const time = Date.UTC(2026, 11, 1);
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = new URL(String(input));
      return url.pathname.endsWith("/tickers")
        ? response({ code: 0, data: [ticker(symbol)] })
        : response({ code: 0, data: [candle(time + 86_400_000), candle(time)] });
    });
    const adapter = createBitunixFuturesAdapter(fetcher);
    const request = { symbol, timeframe: "1D" as const, exchange: "BITUNIX", productType: "perpetual" as const, providerSymbol: symbol, quoteCurrency };
    expect(adapter.supportsSymbol?.(request)).toBe(true);
    const snapshot = await adapter.getSnapshot(request);
    expect(snapshot).toMatchObject({
      providerId: "bitunix-futures", exchange: "BITUNIX", productType: "perpetual",
      ticker: `${symbol}.P`, providerSymbol: symbol, quoteCurrency, volumeCurrency: quoteCurrency,
      price: 60_000, changePercent: expect.closeTo(1000 / 590, 6), volume24h: 1_234_567,
    });
    expect(snapshot.candles).toEqual([
      { time: time / 1_000, open: 59_000, high: 61_000, low: 58_000, close: 60_000, volume: 12.5 },
      { time: time / 1_000 + 86_400, open: 59_000, high: 61_000, low: 58_000, close: 60_000, volume: 12.5 },
    ]);
    const urls = fetcher.mock.calls.map(([input]) => new URL(String(input)));
    expect(urls.map((url) => url.pathname)).toEqual(expect.arrayContaining([
      "/api/v1/futures/market/tickers", "/api/v1/futures/market/kline",
    ]));
    expect(urls.every((url) => url.hostname === "fapi.bitunix.com")).toBe(true);
    expect(urls.find((url) => url.pathname.endsWith("/kline"))?.searchParams.get("interval")).toBe("1d");
  });

  it("skips an upstream candle whose OHLC range is internally inconsistent", async () => {
    const time = Date.UTC(2026, 11, 1);
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = new URL(String(input));
      return url.pathname.endsWith("/tickers")
        ? response({ code: 0, data: [ticker("BTCUSDT")] })
        : response({ code: 0, data: [
            { ...candle(time + 86_400_000), low: "60001" },
            candle(time),
          ] });
    });
    const snapshot = await createBitunixFuturesAdapter(fetcher).getSnapshot({
      symbol: "BTCUSDT", timeframe: "1D", exchange: "BITUNIX", productType: "perpetual", providerSymbol: "BTCUSDT", quoteCurrency: "USDT",
    });
    expect(snapshot.candles).toHaveLength(1);
    expect(snapshot.candles[0]?.time).toBe(time / 1_000);
  });

  it("rejects unsupported USD inverse contracts until their volume units are modeled", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(createBitunixFuturesAdapter(fetcher).getSnapshot({
      symbol: "BTCUSD", timeframe: "1D", exchange: "BITUNIX", productType: "perpetual", providerSymbol: "BTCUSD", quoteCurrency: "USD",
    })).rejects.toMatchObject({ upstreamStatus: 422 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects quote/symbol mismatches before making network requests", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const adapter = createBitunixFuturesAdapter(fetcher);
    await expect(adapter.getSnapshot({ symbol: "BTCUSD", timeframe: "1D", exchange: "BITUNIX", productType: "perpetual", providerSymbol: "BTCUSDC", quoteCurrency: "USD" }))
      .rejects.toMatchObject({ upstreamStatus: 422 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects inactive or malformed ticker payloads", async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = new URL(String(input));
      return url.pathname.endsWith("/tickers")
        ? response({ code: 0, data: [ticker("ETHUSDT")] })
        : response({ code: 0, data: [candle(Date.UTC(2026, 11, 1))] });
    });
    await expect(createBitunixFuturesAdapter(fetcher).getSnapshot({
      symbol: "BTCUSD", timeframe: "1D", exchange: "BITUNIX", productType: "perpetual", providerSymbol: "BTCUSDT", quoteCurrency: "USDT",
    })).rejects.toThrow("mismatched ticker symbol");
  });
});
