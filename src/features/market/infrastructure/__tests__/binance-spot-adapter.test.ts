import { describe, expect, it, vi } from "vitest";
import {
  BinanceSpotApiError,
  createBinanceSpotAdapter,
} from "../binance-spot-adapter";

function createFetchResponse(payload: unknown, status = 200, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function createTicker(overrides: Record<string, unknown> = {}) {
  return {
    symbol: "BTCUSDT",
    lastPrice: "59731.97",
    priceChangePercent: "-1.77",
    quoteVolume: "123456789.12",
    ...overrides,
  };
}

function createKline(openTime: number, closeTime = openTime + 86_399_999) {
  return [openTime, "59000.00", "60000.00", "58000.00", "59731.97", "120.5", closeTime];
}

describe("Binance Spot adapter", () => {
  it("normalizes public ticker and kline data into an Atlas market snapshot", async () => {
    const firstOpenTime = Date.UTC(2026, 11, 1);
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(createFetchResponse(createTicker()))
      .mockResolvedValueOnce(createFetchResponse([
        createKline(firstOpenTime),
        createKline(firstOpenTime + 86_400_000),
      ]));

    const adapter = createBinanceSpotAdapter(fetcher);
    const snapshot = await adapter.getSnapshot({ symbol: "BTCUSD", timeframe: "1D" });

    expect(adapter.id).toBe("binance-spot");
    expect(adapter.supportedSymbols).toEqual(["BTCUSD", "ETHUSD", "SOLUSD"]);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(snapshot.symbol).toBe("BTCUSD");
    expect(snapshot.name).toBe("Bitcoin / Tether (USDT)");
    expect(snapshot.ticker).toBe("BTCUSDT");
    expect(snapshot.quoteCurrency).toBe("USDT");
    expect(snapshot.price).toBe(59_731.97);
    expect(snapshot.changePercent).toBe(-1.77);
    expect(snapshot.volume24h).toBe(123_456_789.12);
    expect(snapshot.marketCap).toBe(0);
    expect(snapshot.candles).toHaveLength(2);
    expect(snapshot.candles[0]?.time).toBe(Math.floor(firstOpenTime / 1_000));

    const candleRequest = new URL(String(fetcher.mock.calls[1]?.[0]));
    expect(candleRequest.hostname).toBe("data-api.binance.vision");
    expect(candleRequest.searchParams.get("symbol")).toBe("BTCUSDT");
    expect(candleRequest.searchParams.get("interval")).toBe("1d");
    expect(candleRequest.searchParams.get("limit")).toBe("160");
  });

  it("maps every Atlas timeframe to the corresponding Binance interval", async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/ticker/24hr")) {
        return createFetchResponse(createTicker());
      }
      return createFetchResponse([createKline(Date.UTC(2026, 11, 1))]);
    });

    const adapter = createBinanceSpotAdapter(fetcher);
    const intervals = [
      ["1m", "1m"],
      ["5m", "5m"],
      ["15m", "15m"],
      ["1H", "1h"],
      ["4H", "4h"],
      ["1D", "1d"],
      ["1W", "1w"],
    ] as const;

    for (const [timeframe, expectedInterval] of intervals) {
      await adapter.getSnapshot({ symbol: "BTCUSD", timeframe });
      const candleRequest = fetcher.mock.calls
        .map(([input]) => new URL(String(input)))
        .filter((url) => url.pathname.endsWith("/klines"))
        .at(-1);
      expect(candleRequest?.searchParams.get("interval")).toBe(expectedInterval);
    }
  });

  it("supports validated FDUSD quote markets without relabeling their quote volume", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(createFetchResponse(createTicker({ symbol: "BTCFDUSD" })))
      .mockResolvedValueOnce(createFetchResponse([createKline(Date.UTC(2026, 11, 1))]));
    const adapter = createBinanceSpotAdapter(fetcher);
    const snapshot = await adapter.getSnapshot({
      symbol: "BTCUSD", timeframe: "1D", exchange: "BINANCE", productType: "spot",
      providerSymbol: "BTCFDUSD", quoteCurrency: "FDUSD",
    });
    expect(snapshot).toMatchObject({ providerId: "binance-spot", providerSymbol: "BTCFDUSD", ticker: "BTCFDUSD", quoteCurrency: "FDUSD", volumeCurrency: "FDUSD" });
    expect(new URL(String(fetcher.mock.calls[1]?.[0])).searchParams.get("symbol")).toBe("BTCFDUSD");
  });

  it("rejects markets that are not supported without calling Binance", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const adapter = createBinanceSpotAdapter(fetcher);

    await expect(adapter.getSnapshot({ symbol: "AAPL", timeframe: "1D" }))
      .rejects.toMatchObject({ upstreamStatus: 422 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects malformed ticker responses", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(createFetchResponse(createTicker({ lastPrice: "invalid" })))
      .mockResolvedValueOnce(createFetchResponse([createKline(Date.UTC(2026, 11, 1))]));
    const adapter = createBinanceSpotAdapter(fetcher);

    await expect(adapter.getSnapshot({ symbol: "BTCUSD", timeframe: "1D" }))
      .rejects.toThrow("Binance Spot returned an invalid last price");
  });

  it("rejects malformed or out-of-order OHLCV payloads", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(createFetchResponse(createTicker()))
      .mockResolvedValueOnce(createFetchResponse([
        createKline(Date.UTC(2026, 11, 1)),
        createKline(Date.UTC(2026, 10, 30)),
      ]));
    const adapter = createBinanceSpotAdapter(fetcher);

    await expect(adapter.getSnapshot({ symbol: "BTCUSD", timeframe: "1D" }))
      .rejects.toThrow("Binance Spot candles are not in chronological order");
  });

  it("surfaces rate limits with Retry-After and does not retry automatically", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(createFetchResponse({ code: -1003, msg: "Too many requests" }, 429, {
        "Retry-After": "30",
      }));
    const adapter = createBinanceSpotAdapter(fetcher);

    await expect(adapter.getSnapshot({ symbol: "BTCUSD", timeframe: "1D" }))
      .rejects.toMatchObject({
        upstreamStatus: 429,
        retryAfter: "30",
        name: "BinanceSpotApiError",
      });
    expect(fetcher).toHaveBeenCalledTimes(2);
    const requestedPaths = fetcher.mock.calls.map(([input]) => new URL(String(input)).pathname);
    expect(requestedPaths).toContain("/api/v3/ticker/24hr");
    expect(requestedPaths).toContain("/api/v3/klines");
  });

  it("clamps requested candle limits to a safe range", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(createFetchResponse(createTicker()))
      .mockResolvedValueOnce(createFetchResponse([createKline(Date.UTC(2026, 11, 1))]));
    const adapter = createBinanceSpotAdapter(fetcher);

    await adapter.getSnapshot({ symbol: "BTCUSD", timeframe: "1D", limit: 50_000 });

    const request = new URL(String(fetcher.mock.calls[1]?.[0]));
    expect(request.searchParams.get("limit")).toBe("500");
  });

  it("uses a safe default when the requested candle limit is not finite", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(createFetchResponse(createTicker()))
      .mockResolvedValueOnce(createFetchResponse([createKline(Date.UTC(2026, 11, 1))]));
    const adapter = createBinanceSpotAdapter(fetcher);

    await adapter.getSnapshot({ symbol: "BTCUSD", timeframe: "1D", limit: Number.NaN });

    const request = new URL(String(fetcher.mock.calls[1]?.[0]));
    expect(request.searchParams.get("limit")).toBe("160");
  });

  it("exposes the upstream error type for route-level status mapping", () => {
    const error = new BinanceSpotApiError("Rate limited", 429, "15");

    expect(error).toBeInstanceOf(Error);
    expect(error.upstreamStatus).toBe(429);
    expect(error.retryAfter).toBe("15");
  });
});
