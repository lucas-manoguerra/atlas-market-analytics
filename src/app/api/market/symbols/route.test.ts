// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, parseSymbolSearchQuery } from "./route";

afterEach(() => vi.unstubAllGlobals());

describe("market symbol directory", () => {
  it("normalizes exchange-qualified queries to uppercase", () => {
    expect(parseSymbolSearchQuery("bingx:btcusdt.p")).toEqual({
      exchange: "BINGX",
      term: "BTCUSDT.P",
    });
    expect(parseSymbolSearchQuery("eth")).toEqual({ exchange: null, term: "ETH" });
  });

  it("rejects an empty search", async () => {
    const response = await GET(new Request("http://localhost/api/market/symbols"));
    expect(response.status).toBe(400);
  });

  it("aggregates public provider directories and preserves feed availability", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      let payload: unknown;
      if (url.includes("data-api.binance.vision")) {
        payload = [{ symbol: "BTCUSDT", price: "65000" }];
      } else if (url.includes("fapi.binance.com")) {
        payload = { symbols: [{ symbol: "BTCUSDT", baseAsset: "BTC", quoteAsset: "USDT", status: "TRADING", contractType: "PERPETUAL" }] };
      } else if (url.includes("api.bybit.com")) {
        payload = { retCode: 0, result: { list: [{ symbol: "BTCUSDT", baseCoin: "BTC", quoteCoin: "USDT", status: "Trading", contractType: "LinearPerpetual" }], nextPageCursor: "" } };
      } else if (url.includes("www.okx.com") && url.includes("SPOT")) {
        payload = { code: "0", data: [{ instId: "BTC-USDT", baseCcy: "BTC", quoteCcy: "USDT", state: "live" }] };
      } else if (url.includes("www.okx.com")) {
        payload = { code: "0", data: [{ instId: "BTC-USDT-SWAP", ctValCcy: "BTC", state: "live" }] };
      } else {
        payload = { code: 0, data: [{ symbol: "BTC-USDT", asset: "BTC", currency: "USDT", status: 1 }] };
      }
      return new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new Request("http://localhost/api/market/symbols?q=BTC"));
    const payload = await response.json() as {
      results: Array<{ providerId: string; ticker: string; feedAvailable: boolean }>;
      totalMatches: number;
    };

    expect(response.status).toBe(200);
    expect(payload.totalMatches).toBe(7);
    expect(payload.results.map((item) => item.providerId)).toEqual(expect.arrayContaining([
      "binance-spot", "binance-usdm-futures", "bybit-linear", "bybit-spot", "okx-spot", "okx-swap", "bingx-swap",
    ]));
    expect(payload.results.find((item) => item.providerId === "bingx-swap")).toMatchObject({
      ticker: "BTCUSDT.P",
      feedAvailable: false,
    });
    expect(payload.results.find((item) => item.providerId === "okx-swap")?.ticker).toBe("BTC-USDT-SWAP");
    expect(payload.results.filter((item) => item.feedAvailable)).toHaveLength(4);
  });

  it("filters by exchange prefix and provider-native perpetual ticker", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      code: 0,
      data: [{ symbol: "BTC-USDT", asset: "BTC", currency: "USDT", status: 1 }],
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new Request("http://localhost/api/market/symbols?q=bingx:btcusdt.p"));
    const payload = await response.json() as { results: Array<{ exchange: string; ticker: string }> };

    expect(response.status).toBe(200);
    expect(payload.results).toEqual([expect.objectContaining({ exchange: "BINGX", ticker: "BTCUSDT.P" })]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("paginates a provider directory without dropping the remaining symbols", async () => {
    const contracts = Array.from({ length: 101 }, (_, index) => ({
      symbol: `ASSET${index}-USDT`,
      asset: `ASSET${index}`,
      currency: "USDT",
      status: 1,
    }));
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      code: 0,
      data: contracts,
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const firstPage = await GET(new Request("http://localhost/api/market/symbols?q=BINGX%3A"));
    const firstPayload = await firstPage.json() as { results: unknown[]; totalMatches: number; nextOffset: number | null };
    expect(firstPayload.results).toHaveLength(100);
    expect(firstPayload.totalMatches).toBe(101);
    expect(firstPayload.nextOffset).toBe(100);

    const secondPage = await GET(new Request("http://localhost/api/market/symbols?q=BINGX%3A&offset=100"));
    const secondPayload = await secondPage.json() as { results: unknown[]; totalMatches: number; nextOffset: number | null };
    expect(secondPayload.results).toHaveLength(1);
    expect(secondPayload.totalMatches).toBe(101);
    expect(secondPayload.nextOffset).toBeNull();
  });

  it("reports a provider outage without fabricating directory entries", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("upstream unavailable", { status: 503 })));
    const response = await GET(new Request("http://localhost/api/market/symbols?q=BINGX%3ABTCUSDT.P"));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      error: "All selected provider symbol directories are temporarily unavailable",
      unavailableProviders: ["bingx-swap"],
    });
  });

});
