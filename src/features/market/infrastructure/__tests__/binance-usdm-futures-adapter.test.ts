import { describe, expect, it, vi } from "vitest";
import { createBinanceUsdmFuturesAdapter } from "../binance-usdm-futures-adapter";

function response(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

function ticker(overrides: Record<string, unknown> = {}) {
  return {
    symbol: "BTCUSDT",
    lastPrice: "60000",
    priceChangePercent: "2.5",
    quoteVolume: "1234567",
    ...overrides,
  };
}

function candle(time: number) {
  return [time, "59000", "61000", "58000", "60000", "12.5", time + 86_399_999];
}

describe("Binance USDⓈ-M futures adapter", () => {
  it("normalizes public perpetual ticker and candle data", async () => {
    const time = Date.UTC(2026, 11, 1);
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = new URL(String(input));
      return url.pathname.endsWith("/ticker/24hr")
        ? response(ticker())
        : response([candle(time), candle(time + 86_400_000)]);
    });

    const adapter = createBinanceUsdmFuturesAdapter(fetcher);
    const snapshot = await adapter.getSnapshot({ symbol: "BTCUSD", timeframe: "1D" });

    expect(adapter.id).toBe("binance-usdm-futures");
    expect(adapter.productTypes).toContain("perpetual");
    expect(snapshot).toMatchObject({
      providerId: "binance-usdm-futures",
      productType: "perpetual",
      ticker: "BTCUSDT",
      quoteCurrency: "USDT",
      volumeCurrency: "USDT",
      price: 60_000,
      changePercent: 2.5,
      volume24h: 1_234_567,
    });
    expect(snapshot.candles.map((item) => item.time)).toEqual([time / 1_000, time / 1_000 + 86_400]);
    const paths = fetcher.mock.calls.map(([input]) => new URL(String(input)));
    expect(paths.map((url) => url.pathname)).toContain("/fapi/v1/klines");
    expect(paths.every((url) => url.hostname === "fapi.binance.com")).toBe(true);
  });

  it("rejects unsupported symbols without issuing HTTP requests", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const adapter = createBinanceUsdmFuturesAdapter(fetcher);

    await expect(adapter.getSnapshot({ symbol: "AAPL", timeframe: "1D" }))
      .rejects.toMatchObject({ upstreamStatus: 422 });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
