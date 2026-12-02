import { describe, expect, it, vi } from "vitest";
import { createTwelveDataAdapter } from "../twelve-data-adapter";

const request = {
  symbol: "QQQ",
  providerSymbol: "QQQ",
  exchange: "NASDAQ",
  name: "Invesco QQQ Trust",
  productType: "etf" as const,
  timeframe: "1D" as const,
};

function createFetchMock() {
  return vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/quote?")) {
      return new Response(JSON.stringify({
        symbol: "QQQ",
        name: "Invesco QQQ Trust",
        exchange: "NASDAQ",
        currency: "USD",
        close: "612.34",
        percent_change: "0.82",
      }), { status: 200 });
    }
    return new Response(JSON.stringify({
      meta: { symbol: "QQQ", exchange: "NASDAQ", currency: "USD", type: "ETF" },
      values: [
        { datetime: "2026-12-01", open: "605", high: "610", low: "602", close: "608", volume: "1000" },
        { datetime: "2026-12-02", open: "608", high: "615", low: "607", close: "612.34", volume: "1200" },
      ],
    }), { status: 200 });
  });
}

describe("Twelve Data adapter", () => {
  it("normalizes an exchange-qualified ETF quote and chronological OHLCV candles", async () => {
    const fetchMock = createFetchMock();
    const adapter = createTwelveDataAdapter("test-api-key", "internal", fetchMock);
    expect(adapter.supportsSymbol?.(request)).toBe(true);

    const snapshot = await adapter.getSnapshot(request);

    expect(snapshot).toMatchObject({
      symbol: "QQQ",
      ticker: "QQQ",
      name: "Invesco QQQ Trust",
      category: "Equity",
      productType: "etf",
      exchange: "NASDAQ",
      providerSymbol: "QQQ",
      providerId: "twelve-data",
      quoteCurrency: "USD",
      price: 612.34,
      changePercent: 0.82,
    });
    expect(snapshot.candles).toHaveLength(2);
    expect(snapshot.candles[0]?.time).toBeLessThan(snapshot.candles[1]?.time ?? 0);
    expect(snapshot.candles[1]).toMatchObject({ open: 608, high: 615, low: 607, close: 612.34, volume: 1200 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.headers).toMatchObject({ Authorization: "apikey test-api-key" });
    }
  });

  it("maps Twelve Data intervals to provider-native intervals", async () => {
    const fetchMock = createFetchMock();
    const adapter = createTwelveDataAdapter("test-api-key", "internal", fetchMock);
    await adapter.getSnapshot({ ...request, timeframe: "4H" });
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain("interval=4h");
  });

  it("does not advertise a feed when the server API key is missing", async () => {
    const adapter = createTwelveDataAdapter(undefined, "internal", createFetchMock());
    expect(adapter.supportsSymbol?.(request)).toBe(true);
    await expect(adapter.getSnapshot(request)).rejects.toMatchObject({
      upstreamStatus: 503,
      message: expect.stringContaining("TWELVE_DATA_API_KEY"),
    });
  });

  it("does not enable chart display for the Basic non-display entitlement", async () => {
    const adapter = createTwelveDataAdapter("test-api-key", "non-display", createFetchMock());
    expect(adapter.supportsSymbol?.(request)).toBe(true);
    await expect(adapter.getSnapshot(request)).rejects.toMatchObject({
      upstreamStatus: 503,
      message: expect.stringContaining("internal display rights"),
    });
  });

  it("rejects unsupported asset classes and malformed provider symbols", () => {
    const adapter = createTwelveDataAdapter("test-api-key", "internal", createFetchMock());
    expect(adapter.supportsSymbol?.({ ...request, productType: "forex" })).toBe(false);
    expect(adapter.supportsSymbol?.({ ...request, symbol: "QQQ&apikey=leak" })).toBe(false);
    expect(adapter.supportsSymbol?.({ ...request, providerSymbol: "QQQ&apikey=leak" })).toBe(false);
  });

  it("maps provider rate limits and preserves Retry-After", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ message: "Rate limit" }), {
      status: 429,
      headers: { "Retry-After": "60" },
    }));
    const adapter = createTwelveDataAdapter("test-api-key", "internal", fetchMock);
    await expect(adapter.getSnapshot(request)).rejects.toMatchObject({
      upstreamStatus: 429,
      retryAfter: "60",
    });
  });

  it("rejects invalid OHLC relationships", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/quote?")) {
        return new Response(JSON.stringify({ close: "612.34", percent_change: "0.82", currency: "USD" }), { status: 200 });
      }
      return new Response(JSON.stringify({
        meta: { symbol: "QQQ", exchange: "NASDAQ", currency: "USD" },
        values: [{ datetime: "2026-12-02", open: "608", high: "600", low: "607", close: "612", volume: "1200" }],
      }), { status: 200 });
    });
    const adapter = createTwelveDataAdapter("test-api-key", "internal", fetchMock);
    await expect(adapter.getSnapshot(request)).rejects.toThrow("invalid OHLCV");
  });
});
