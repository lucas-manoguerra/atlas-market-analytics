// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { GET } from "./route";

describe("GET /api/market", () => {
  it("returns a typed market snapshot for supported query parameters", async () => {
    const request = new Request("http://localhost/api/market?symbol=BTCUSD&timeframe=4H");
    const response = await GET(request);
    const payload: unknown = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(payload).toMatchObject({
      symbol: "BTCUSD",
      ticker: "BTCUSD",
      quoteCurrency: "USD",
      candles: expect.any(Array),
    });
  });

  it("rejects unsupported or missing symbols", async () => {
    const unsupported = await GET(new Request("http://localhost/api/market?symbol=%25INVALID"));
    const missing = await GET(new Request("http://localhost/api/market?timeframe=1D"));

    expect(unsupported.status).toBe(400);
    expect(missing.status).toBe(400);
    await expect(missing.json()).resolves.toEqual({
      error: "Unsupported or missing market symbol",
    });
  });

  it("rejects unsupported timeframes", async () => {
    const request = new Request("http://localhost/api/market?symbol=BTCUSD&timeframe=10m");
    const response = await GET(request);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Unsupported timeframe",
    });
  });

  it("accepts provider-native equity symbols when the selected adapter supports them", async () => {
    const request = new Request("http://localhost/api/market?symbol=QQQ&timeframe=1D&provider=twelve-data&exchange=NASDAQ&productType=etf");
    const response = await GET(request);
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      error: expect.stringContaining("TWELVE_DATA_API_KEY"),
    });
  });

  it("returns a configuration error when Alpha Vantage is selected without a key", async () => {
    const response = await GET(new Request("http://localhost/api/market?symbol=SPY&timeframe=1D&provider=alpha-vantage&productType=etf&quoteCurrency=USD&marketRegion=United%20States"));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      error: expect.stringContaining("ALPHA_VANTAGE_API_KEY"),
    });
  });

  it("rejects unsupported Alpha Vantage intraday timeframes", async () => {
    const response = await GET(new Request("http://localhost/api/market?symbol=SPY&timeframe=15m&provider=alpha-vantage&productType=etf"));
    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toMatchObject({
      error: "Alpha Vantage does not support the 15m timeframe",
    });
  });

  it("rejects invalid product types before resolving provider support", async () => {
    const response = await GET(new Request("http://localhost/api/market?symbol=QQQ&provider=twelve-data&productType=invalid"));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "Unsupported product type" });
  });

  it("rejects providers that do not have an active server adapter", async () => {
    const request = new Request("http://localhost/api/market?symbol=BTCUSD&provider=not-connected");
    const response = await GET(request);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: 'Market-data provider "not-connected" is not registered',
    });
  });

  it("rejects a provider-native symbol that does not match the exchange grammar", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await GET(new Request("http://localhost/api/market?symbol=DOGEUSDT&provider=binance-spot&exchange=BINANCE&productType=spot&providerSymbol=DOGE%26apikey%3Dsecret&quoteCurrency=USDT"));
    expect(response.status).toBe(422);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects symbols outside the selected provider coverage", async () => {
    const request = new Request("http://localhost/api/market?symbol=AAPL&provider=binance-spot");
    const response = await GET(request);

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toEqual({
      error: "Binance Spot does not support AAPL",
    });
  });
});
