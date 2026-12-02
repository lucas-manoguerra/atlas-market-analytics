import { describe, expect, it, vi } from "vitest";
import { createCapitalComAdapter } from "../capital-com-adapter";
import { createCapitalComClient } from "../capital-com-client";
import type { CapitalComCredentials } from "../capital-com-client";

const credentials: CapitalComCredentials = {
  apiKey: "test-api-key",
  identifier: "demo@example.test",
  password: "test-password",
  environment: "demo",
};
const request = {
  symbol: "AAPL_CFD",
  providerSymbol: "AAPL_CFD",
  name: "Apple CFD",
  productType: "cfd" as const,
  quoteCurrency: "USD",
  timeframe: "1H" as const,
};

function createFetchMock() {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/session")) {
      return new Response("{}", { status: 200, headers: { CST: "session-cst", "X-SECURITY-TOKEN": "account-token" } });
    }
    if (url.pathname.endsWith("/markets/AAPL_CFD")) {
      return new Response(JSON.stringify({
        instrument: { name: "Apple CFD", currency: "USD", type: "SHARES" },
        snapshot: { bid: 199.5, offer: 200.5, marketStatus: "TRADEABLE", delayTime: 0, percentageChange: 1.25 },
      }), { status: 200 });
    }
    if (url.pathname.endsWith("/prices/AAPL_CFD")) {
      return new Response(JSON.stringify({ prices: [
        { snapshotTimeUTC: "2026-12-02T14:00:00", openPrice: { bid: 198, ask: 200 }, highPrice: { bid: 202, ask: 204 }, lowPrice: { bid: 197, ask: 199 }, closePrice: { bid: 200, ask: 202 } },
        { snapshotTimeUTC: "2026-12-02T15:00:00", openPrice: { bid: 200, ask: 202 }, highPrice: { bid: 204, ask: 206 }, lowPrice: { bid: 199, ask: 201 }, closePrice: { bid: 202, ask: 204 } },
      ] }), { status: 200 });
    }
    throw new Error(`Unexpected request: ${url} ${String(init?.method)}`);
  });
}

describe("Capital.com CFD adapter", () => {
  it("loads authenticated CFD quotes and normalizes bid/ask midpoint candles", async () => {
    const fetchMock = createFetchMock();
    const adapter = createCapitalComAdapter(credentials, fetchMock);
    expect(adapter.supportsSymbol?.(request)).toBe(true);
    expect(adapter.supportsTimeframe?.("1H")).toBe(true);
    expect(adapter.supportsTimeframe?.("2H" as never)).toBe(false);

    const snapshot = await adapter.getSnapshot(request);

    expect(snapshot).toMatchObject({
      symbol: "AAPL_CFD", ticker: "AAPL_CFD", name: "Apple CFD", category: "CFD",
      productType: "cfd", providerSymbol: "AAPL_CFD", exchange: "CAPITAL.COM",
      providerId: "capital-com", quoteCurrency: "USD", price: 200, changePercent: 1.25,
    });
    expect(snapshot.candles).toEqual([
      { time: Date.parse("2026-12-02T14:00:00Z") / 1_000, open: 199, high: 203, low: 198, close: 201, volume: 0 },
      { time: Date.parse("2026-12-02T15:00:00Z") / 1_000, open: 201, high: 205, low: 200, close: 203, volume: 0 },
    ]);
    expect(snapshot.volume24h).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const sessionCall = fetchMock.mock.calls[0];
    expect(sessionCall?.[1]).toMatchObject({ method: "POST" });
    expect(new Headers(sessionCall?.[1]?.headers).get("X-CAP-API-KEY")).toBe("test-api-key");
    expect(JSON.parse(String(sessionCall?.[1]?.body))).toEqual({ identifier: "demo@example.test", password: "test-password", encryptedPassword: false });
    for (const call of fetchMock.mock.calls.slice(1)) {
      expect(new Headers(call[1]?.headers).get("CST")).toBe("session-cst");
      expect(new Headers(call[1]?.headers).get("X-SECURITY-TOKEN")).toBe("account-token");
    }
    expect(new URL(String(fetchMock.mock.calls[2]?.[0])).searchParams.get("resolution")).toBe("HOUR");
  });

  it("refreshes an expired API session once and retries the read request", async () => {
    let sessionCount = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/session")) {
        sessionCount += 1;
        return new Response("{}", { status: 200, headers: {
          CST: `session-${sessionCount}`, "X-SECURITY-TOKEN": `account-${sessionCount}`,
        } });
      }
      const token = new Headers(init?.headers).get("CST");
      if (token === "session-1") return new Response("Unauthorized", { status: 401 });
      return new Response(JSON.stringify({ serverTime: 1 }), { status: 200 });
    });
    const client = createCapitalComClient(credentials, fetchMock);
    await expect(client.request("/api/v1/time")).resolves.toEqual({ serverTime: 1 });
    expect(sessionCount).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("requires all server-side credentials", async () => {
    const adapter = createCapitalComAdapter(null, createFetchMock());
    await expect(adapter.getSnapshot(request)).rejects.toMatchObject({
      upstreamStatus: 503,
      message: expect.stringContaining("CAPITAL_COM_API_KEY"),
    });
  });

  it("rejects non-CFD symbols and invalid timeframe requests", async () => {
    const adapter = createCapitalComAdapter(credentials, createFetchMock());
    expect(adapter.supportsSymbol?.({ ...request, productType: "equity" })).toBe(false);
    expect(adapter.supportsSymbol?.({ ...request, providerSymbol: "AAPL/CFD" })).toBe(false);
    await expect(adapter.getSnapshot({ ...request, timeframe: "2H" as never })).rejects.toMatchObject({ upstreamStatus: 422 });
  });

  it("rejects malformed candle payloads and invalid OHLC values", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/session")) return new Response("{}", { status: 200, headers: { CST: "c", "X-SECURITY-TOKEN": "s" } });
      if (url.pathname.endsWith("/markets/AAPL_CFD")) return new Response(JSON.stringify({ instrument: { name: "Apple CFD", currency: "USD" }, snapshot: { bid: 100, offer: 101 } }), { status: 200 });
      return new Response(JSON.stringify({ prices: [{ snapshotTimeUTC: "2026-12-02T14:00:00", openPrice: { bid: 100, ask: 101 }, highPrice: { bid: 99, ask: 100 }, lowPrice: { bid: 98, ask: 99 }, closePrice: { bid: 100, ask: 101 } }] }), { status: 200 });
    });
    await expect(createCapitalComAdapter(credentials, fetchMock).getSnapshot(request)).rejects.toThrow("invalid OHLC");
  });
});
