import { describe, expect, it, vi } from "vitest";
import { createAlphaVantageAdapter } from "../alpha-vantage-adapter";

const request = {
  symbol: "SPY",
  providerSymbol: "SPY",
  marketRegion: "United States",
  quoteCurrency: "USD",
  name: "SPDR S&P 500 ETF Trust",
  productType: "etf" as const,
  timeframe: "1D" as const,
};

const dailySeries = {
  "Time Series (Daily)": {
    "2026-12-02": { "1. open": "608", "2. high": "615", "3. low": "607", "4. close": "612.34", "5. volume": "1200" },
    "2026-12-01": { "1. open": "605", "2. high": "610", "3. low": "602", "4. close": "608", "5. volume": "1000" },
  },
};

function createFetchMock() {
  return vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.searchParams.get("function") === "TIME_SERIES_WEEKLY") {
      return new Response(JSON.stringify({
        "Weekly Time Series": {
          "2026-12-04": { "1. open": "608", "2. high": "615", "3. low": "607", "4. close": "612.34", "5. volume": "1200" },
          "2026-11-27": { "1. open": "600", "2. high": "610", "3. low": "598", "4. close": "608", "5. volume": "1000" },
        },
      }), { status: 200 });
    }
    return new Response(JSON.stringify(dailySeries), { status: 200 });
  });
}

describe("Alpha Vantage EOD adapter", () => {
  it("normalizes daily ETF candles and derives the latest end-of-day quote", async () => {
    const fetchMock = createFetchMock();
    const adapter = createAlphaVantageAdapter("test-alpha-key", "personal", fetchMock);
    expect(adapter.supportsSymbol?.(request)).toBe(true);
    expect(adapter.supportsTimeframe?.("1D")).toBe(true);
    expect(adapter.supportsTimeframe?.("15m")).toBe(false);

    const snapshot = await adapter.getSnapshot(request);

    expect(snapshot).toMatchObject({
      symbol: "SPY",
      ticker: "SPY",
      name: "SPDR S&P 500 ETF Trust",
      category: "Equity",
      productType: "etf",
      marketRegion: "United States",
      providerSymbol: "SPY",
      providerId: "alpha-vantage",
      quoteCurrency: "USD",
      price: 612.34,
    });
    expect(snapshot.changePercent).toBeCloseTo(((612.34 - 608) / 608) * 100, 6);
    expect(snapshot.candles).toHaveLength(2);
    expect(snapshot.candles[0]?.time).toBeLessThan(snapshot.candles[1]?.time ?? 0);
    expect(snapshot.candles[1]).toMatchObject({ open: 608, high: 615, low: 607, close: 612.34, volume: 1200 });
    expect(snapshot.volume24h).toBe(0);
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.searchParams.get("apikey")).toBe("test-alpha-key");
    expect(url.searchParams.get("function")).toBe("TIME_SERIES_DAILY");
    expect(url.searchParams.get("outputsize")).toBe("compact");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ cache: "force-cache", next: { revalidate: 21_600 } });
  });

  it("uses the weekly time-series endpoint for the 1W timeframe", async () => {
    const fetchMock = createFetchMock();
    const adapter = createAlphaVantageAdapter("test-alpha-key", "personal", fetchMock);
    const snapshot = await adapter.getSnapshot({ ...request, timeframe: "1W" });
    expect(new URL(String(fetchMock.mock.calls[0]?.[0])).searchParams.get("function")).toBe("TIME_SERIES_WEEKLY");
    expect(snapshot.candles).toHaveLength(2);
  });

  it("normalizes daily FX candles without inventing volume", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.searchParams.get("function")).toBe("FX_DAILY");
      expect(url.searchParams.get("from_symbol")).toBe("EUR");
      expect(url.searchParams.get("to_symbol")).toBe("USD");
      return new Response(JSON.stringify({
        "Time Series FX (Daily)": {
          "2026-12-02": { "1. open": "1.15", "2. high": "1.16", "3. low": "1.14", "4. close": "1.155" },
          "2026-12-01": { "1. open": "1.14", "2. high": "1.15", "3. low": "1.13", "4. close": "1.145" },
        },
      }), { status: 200 });
    });
    const adapter = createAlphaVantageAdapter("test-alpha-key", "personal", fetchMock);
    const snapshot = await adapter.getSnapshot({
      symbol: "EURUSD", providerSymbol: "EURUSD", productType: "forex", quoteCurrency: "USD", timeframe: "1D",
    });
    expect(snapshot).toMatchObject({ category: "Forex", productType: "forex", providerId: "alpha-vantage", price: 1.155, volume24h: 0 });
    expect(snapshot.candles).toHaveLength(2);
    expect(snapshot.candles[1]?.volume).toBe(0);
  });

  it("uses the weekly FX endpoint and rejects malformed currency pairs", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) => new Response(JSON.stringify({
      "Time Series FX (Weekly)": {
        "2026-12-04": { "1. open": "1.15", "2. high": "1.16", "3. low": "1.14", "4. close": "1.155" },
      },
    }), { status: 200 }));
    const adapter = createAlphaVantageAdapter("test-alpha-key", "personal", fetchMock);
    const snapshot = await adapter.getSnapshot({
      symbol: "EURUSD", productType: "forex", timeframe: "1W",
    });
    expect(snapshot.candles).toHaveLength(1);
    expect(new URL(String(fetchMock.mock.calls[0]?.[0])).searchParams.get("function")).toBe("FX_WEEKLY");
    expect(adapter.supportsSymbol?.({ symbol: "EUR", productType: "forex", timeframe: "1D" })).toBe(false);
  });

  it("does not enable a feed without a server API key", async () => {
    const adapter = createAlphaVantageAdapter(undefined, "personal", createFetchMock());
    expect(adapter.supportsSymbol?.(request)).toBe(true);
    await expect(adapter.getSnapshot(request)).rejects.toMatchObject({
      upstreamStatus: 503,
      message: expect.stringContaining("ALPHA_VANTAGE_API_KEY"),
    });
  });

  it("requires the personal non-commercial usage declaration", async () => {
    const adapter = createAlphaVantageAdapter("test-alpha-key", "commercial", createFetchMock());
    await expect(adapter.getSnapshot(request)).rejects.toMatchObject({
      upstreamStatus: 503,
      message: expect.stringContaining("personal, non-commercial"),
    });
  });

  it("rejects intraday timeframes and unsupported product types", async () => {
    const adapter = createAlphaVantageAdapter("test-alpha-key", "personal", createFetchMock());
    expect(adapter.supportsTimeframe?.("5m")).toBe(false);
    expect(adapter.supportsSymbol?.({ ...request, productType: "forex" })).toBe(false);
    await expect(adapter.getSnapshot({ ...request, timeframe: "5m" })).rejects.toMatchObject({
      upstreamStatus: 422,
    });
  });

  it("maps the free-tier daily rate limit to a retryable provider error", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      Note: "Thank you for using Alpha Vantage! Our standard API call frequency is 25 requests per day.",
    }), { status: 200 }));
    const adapter = createAlphaVantageAdapter("test-alpha-key", "personal", fetchMock);
    await expect(adapter.getSnapshot(request)).rejects.toMatchObject({ upstreamStatus: 429 });
  });

  it("maps invalid symbols and malformed OHLC values to provider errors", async () => {
    const invalidSymbolFetch = vi.fn(async () => new Response(JSON.stringify({ "Error Message": "Invalid API call" }), { status: 200 }));
    const invalidSymbolAdapter = createAlphaVantageAdapter("test-alpha-key", "personal", invalidSymbolFetch);
    await expect(invalidSymbolAdapter.getSnapshot(request)).rejects.toMatchObject({ upstreamStatus: 422 });

    const invalidCandleFetch = vi.fn(async () => new Response(JSON.stringify({
      "Time Series (Daily)": {
        "2026-12-02": { "1. open": "608", "2. high": "600", "3. low": "607", "4. close": "612", "5. volume": "1200" },
      },
    }), { status: 200 }));
    const invalidCandleAdapter = createAlphaVantageAdapter("test-alpha-key", "personal", invalidCandleFetch);
    await expect(invalidCandleAdapter.getSnapshot(request)).rejects.toThrow("invalid OHLCV");
  });
});
