import { describe, expect, it, vi } from "vitest";
import { createOandaV20CfdAdapter } from "../oanda-v20-cfd-adapter";
import { createOandaV20Client, type OandaV20Credentials } from "../oanda-v20-client";
import type { Timeframe } from "../../domain/market.types";

const credentials: OandaV20Credentials = {
  apiToken: "test-oanda-token",
  accountId: "001-001-1234567-001",
  environment: "practice",
};
const request = {
  symbol: "US30_USD",
  providerSymbol: "US30_USD",
  name: "US Wall St 30",
  productType: "cfd" as const,
  quoteCurrency: "USD",
  timeframe: "1H" as const,
};

function createFetchMock() {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/pricing")) {
      return new Response(JSON.stringify({ prices: [{
        instrument: "US30_USD",
        bids: [{ price: "42000.1", liquidity: 100 }],
        asks: [{ price: "42001.1", liquidity: 100 }],
        closeoutBid: "42000.1",
        closeoutAsk: "42001.1",
        status: "tradeable",
      }] }), { status: 200 });
    }
    if (url.pathname.endsWith("/candles")) {
      return new Response(JSON.stringify({
        instrument: "US30_USD",
        granularity: "H1",
        candles: [
          { time: "2026-12-02T14:00:00.000000000Z", bid: { o: "100", h: "102", l: "99", c: "101" }, ask: { o: "102", h: "104", l: "100", c: "103" }, volume: 400, complete: true },
          { time: "2026-12-02T15:00:00.000000000Z", bid: { o: "101", h: "104", l: "100", c: "103" }, ask: { o: "103", h: "106", l: "101", c: "105" }, volume: 500, complete: true },
        ],
      }), { status: 200 });
    }
    throw new Error(`Unexpected OANDA request: ${url} ${String(init?.method)}`);
  });
}

describe("OANDA v20 CFD adapter", () => {
  it("loads account-scoped quotes and normalizes bid/ask midpoint candles", async () => {
    const fetchMock = createFetchMock();
    const adapter = createOandaV20CfdAdapter(credentials, fetchMock);
    expect(adapter.supportsSymbol?.(request)).toBe(true);
    expect(adapter.supportsTimeframe?.("1H")).toBe(true);
    expect(adapter.supportsTimeframe?.("2H" as Timeframe)).toBe(false);

    const snapshot = await adapter.getSnapshot(request);

    expect(snapshot).toMatchObject({
      symbol: "US30_USD", ticker: "US30_USD", name: "US Wall St 30", category: "CFD",
      productType: "cfd", providerSymbol: "US30_USD", exchange: "OANDA",
      providerId: "oanda-v20", quoteCurrency: "USD", price: 42000.6, changePercent: ((104 - 102) / 102) * 100,
    });
    expect(snapshot.candles).toEqual([
      { time: Date.parse("2026-12-02T14:00:00Z") / 1_000, open: 101, high: 103, low: 99.5, close: 102, volume: 0 },
      { time: Date.parse("2026-12-02T15:00:00Z") / 1_000, open: 102, high: 105, low: 100.5, close: 104, volume: 0 },
    ]);
    expect(snapshot.volume24h).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const pricingUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    const candlesUrl = new URL(String(fetchMock.mock.calls[1]?.[0]));
    expect(pricingUrl.pathname).toBe("/v3/accounts/001-001-1234567-001/pricing");
    expect(pricingUrl.searchParams.get("instruments")).toBe("US30_USD");
    expect(candlesUrl.pathname).toBe("/v3/instruments/US30_USD/candles");
    expect(candlesUrl.searchParams.get("price")).toBe("BA");
    expect(candlesUrl.searchParams.get("granularity")).toBe("H1");
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get("Authorization")).toBe("Bearer test-oanda-token");
  });

  it("requires an account token and account ID", async () => {
    const adapter = createOandaV20CfdAdapter(null, createFetchMock());
    await expect(adapter.getSnapshot(request)).rejects.toMatchObject({
      upstreamStatus: 503,
      message: expect.stringContaining("OANDA_API_TOKEN"),
    });
  });

  it("rejects non-CFD symbols and unsupported timeframes", async () => {
    const adapter = createOandaV20CfdAdapter(credentials, createFetchMock());
    expect(adapter.supportsSymbol?.({ ...request, productType: "forex" })).toBe(false);
    expect(adapter.supportsSymbol?.({ ...request, providerSymbol: "US30/USD" })).toBe(false);
    await expect(adapter.getSnapshot({ ...request, timeframe: "2H" as Timeframe })).rejects.toMatchObject({ upstreamStatus: 422 });
  });

  it("rejects invalid bid/ask candles", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/pricing")) {
        return new Response(JSON.stringify({ prices: [{ instrument: "US30_USD", bids: [{ price: "100" }], asks: [{ price: "101" }] }] }), { status: 200 });
      }
      return new Response(JSON.stringify({ candles: [{
        time: "2026-12-02T14:00:00Z", bid: { o: "100", h: "99", l: "98", c: "100" },
        ask: { o: "101", h: "100", l: "99", c: "101" },
      }] }), { status: 200 });
    });
    await expect(createOandaV20CfdAdapter(credentials, fetchMock).getSnapshot(request)).rejects.toThrow("invalid OHLC");
  });

  it("sends the personal access token using the Bearer scheme", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({ instruments: [] }), { status: 200 }));
    const client = createOandaV20Client(credentials, fetchMock);
    await expect(client.request(client.accountPath("/instruments"))).resolves.toEqual({ instruments: [] });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get("Authorization")).toBe("Bearer test-oanda-token");
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("api-fxpractice.oanda.com");
  });
});
