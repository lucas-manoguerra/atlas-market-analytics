import { describe, expect, it, vi } from "vitest";
import { createOkxSpotAdapter } from "../okx-spot-adapter";

function response(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

describe("OKX Spot adapter", () => {
  it("normalizes public spot ticker and uses base-asset candle volume", async () => {
    const first = Date.UTC(2026, 11, 1);
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/ticker")) {
        return response({ code: "0", data: [{
          instId: "BTC-USDT", last: "60000", open24h: "59000", volCcy24h: "750000",
        }] });
      }
      return response({ code: "0", data: [
        [String(first + 86_400_000), "59000", "61000", "58000", "60000", "12.5", "750000", "750000", "1"],
        [String(first), "58000", "60000", "57000", "59000", "10", "600000", "600000", "1"],
      ] });
    });

    const adapter = createOkxSpotAdapter(fetcher);
    const snapshot = await adapter.getSnapshot({
      symbol: "BTCUSD", timeframe: "1D", exchange: "OKX", productType: "spot", providerSymbol: "BTC-USDT",
    });
    expect(snapshot).toMatchObject({
      providerId: "okx-spot", productType: "spot", ticker: "BTC-USDT", providerSymbol: "BTC-USDT",
      exchange: "OKX", quoteCurrency: "USDT", price: 60_000, changePercent: expect.closeTo(1.6949, 3), volume24h: 750_000,
    });
    expect(snapshot.candles.map((item) => item.time)).toEqual([first / 1_000, first / 1_000 + 86_400]);
    expect(snapshot.candles[0]?.volume).toBe(10);
    const urls = fetcher.mock.calls.map(([input]) => new URL(String(input)));
    expect(urls.find((url) => url.pathname.endsWith("/candles"))?.searchParams.get("bar")).toBe("1D");
  });

  it.each(["BTC-EUR", "ETH-BTC"])("supports validated quote instrument %s with native identity", async (instrumentId) => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/ticker")) return response({ code: "0", data: [{ instId: instrumentId, last: "1.25", open24h: "1.2", volCcy24h: "250" }] });
      return response({ code: "0", data: [[String(Date.UTC(2026, 11, 1)), "1.2", "1.3", "1.1", "1.25", "10", "12.5", "12.5", "1"]] });
    });
    const quoteCurrency = instrumentId.split("-")[1];
    const snapshot = await createOkxSpotAdapter(fetcher).getSnapshot({
      symbol: "BTCUSD", timeframe: "1D", exchange: "OKX", productType: "spot", providerSymbol: instrumentId, quoteCurrency,
    });
    expect(snapshot).toMatchObject({ providerId: "okx-spot", providerSymbol: instrumentId, ticker: instrumentId, quoteCurrency, volumeCurrency: quoteCurrency });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("surfaces OKX rate limits and rejects malformed or non-spot instruments", async () => {
    const limited = vi.fn<typeof fetch>().mockImplementation(async () => response({ code: "50011", msg: "Rate limit", data: [] }));
    await expect(createOkxSpotAdapter(limited).getSnapshot({
      symbol: "BTCUSD", timeframe: "1D", exchange: "OKX", productType: "spot", providerSymbol: "BTC-USDT",
    })).rejects.toMatchObject({ upstreamStatus: 429 });

    const unused = vi.fn<typeof fetch>();
    const adapter = createOkxSpotAdapter(unused);
    expect(adapter.supportsSymbol?.({ symbol: "BTCUSD", timeframe: "1D", exchange: "OKX", productType: "spot", providerSymbol: "BTC-USDT" })).toBe(true);
    expect(adapter.supportsSymbol?.({ symbol: "BTCUSD", timeframe: "1D", exchange: "OKX", productType: "perpetual", providerSymbol: "BTC-USDT" })).toBe(false);
    await expect(adapter.getSnapshot({ symbol: "BTCUSD", timeframe: "1D", exchange: "OKX", productType: "spot", providerSymbol: "BTC&USDT" }))
      .rejects.toMatchObject({ upstreamStatus: 422 });
    expect(unused).not.toHaveBeenCalled();
  });
});
