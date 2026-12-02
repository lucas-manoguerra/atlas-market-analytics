import { describe, expect, it, vi } from "vitest";
import { createBybitSpotAdapter } from "../bybit-spot-adapter";

function response(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

function envelope(result: unknown, retCode = 0) {
  return { retCode, retMsg: retCode === 0 ? "OK" : "Too many visits", result };
}

describe("Bybit Spot adapter", () => {
  it("normalizes public spot ticker and reverse-ordered OHLCV candles", async () => {
    const first = Date.UTC(2026, 11, 1);
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/tickers")) {
        return response(envelope({ category: "spot", list: [{
          symbol: "BTCUSDT", lastPrice: "60000", price24hPcnt: "0.025", turnover24h: "1234567",
        }] }));
      }
      return response(envelope({ category: "spot", list: [
        [String(first + 86_400_000), "59000", "61000", "58000", "60000", "12.5", "700000"],
        [String(first), "58000", "60000", "57000", "59000", "10", "600000"],
      ] }));
    });

    const adapter = createBybitSpotAdapter(fetcher);
    const snapshot = await adapter.getSnapshot({
      symbol: "BTCUSD", timeframe: "1D", exchange: "BYBIT", productType: "spot", providerSymbol: "BTCUSDT",
    });
    expect(snapshot).toMatchObject({
      providerId: "bybit-spot", productType: "spot", ticker: "BTCUSDT", providerSymbol: "BTCUSDT",
      exchange: "BYBIT", quoteCurrency: "USDT", price: 60_000, changePercent: 2.5, volume24h: 1_234_567,
    });
    expect(snapshot.candles.map((item) => item.time)).toEqual([first / 1_000, first / 1_000 + 86_400]);
    const urls = fetcher.mock.calls.map(([input]) => new URL(String(input)));
    expect(urls.every((url) => url.searchParams.get("category") === "spot")).toBe(true);
    expect(urls.find((url) => url.pathname.endsWith("/kline"))?.searchParams.get("interval")).toBe("D");
  });

  it("maps Bybit rate limits and rejects unsupported products without network access", async () => {
    const limited = vi.fn<typeof fetch>().mockImplementation(async () => response(envelope({}, 10006)));
    await expect(createBybitSpotAdapter(limited).getSnapshot({
      symbol: "BTCUSD", timeframe: "1D", exchange: "BYBIT", productType: "spot", providerSymbol: "BTCUSDT",
    })).rejects.toMatchObject({ upstreamStatus: 429 });
    expect(limited).toHaveBeenCalledTimes(2);

    const unused = vi.fn<typeof fetch>();
    const adapter = createBybitSpotAdapter(unused);
    expect(adapter.supportsSymbol?.({ symbol: "BTCUSD", timeframe: "1D", exchange: "BYBIT", productType: "spot", providerSymbol: "BTCUSDT" })).toBe(true);
    expect(adapter.supportsSymbol?.({ symbol: "BTCUSD", timeframe: "1D", exchange: "BYBIT", productType: "perpetual", providerSymbol: "BTCUSDT" })).toBe(false);
    await expect(adapter.getSnapshot({ symbol: "BTCUSD", timeframe: "1D", exchange: "BYBIT", productType: "perpetual", providerSymbol: "BTCUSDT" }))
      .rejects.toMatchObject({ upstreamStatus: 422 });
    expect(unused).not.toHaveBeenCalled();
  });
});
