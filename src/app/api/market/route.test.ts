// @vitest-environment node
import { describe, expect, it } from "vitest";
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
    const unsupported = await GET(new Request("http://localhost/api/market?symbol=UNKNOWN"));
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

  it("rejects providers that do not have an active server adapter", async () => {
    const request = new Request("http://localhost/api/market?symbol=BTCUSD&provider=not-connected");
    const response = await GET(request);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: 'Market-data provider "not-connected" is not registered',
    });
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
