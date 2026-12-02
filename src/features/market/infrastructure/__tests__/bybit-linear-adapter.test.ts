import { describe, expect, it, vi } from "vitest";
import { createBybitLinearAdapter } from "../bybit-linear-adapter";

function response(payload: unknown, status = 200, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json", ...headers } });
}

function bybitEnvelope(result: unknown) {
  return { retCode: 0, retMsg: "OK", result };
}

describe("Bybit Linear adapter", () => {
  it("normalizes public perpetual data and sorts reverse-ordered candles", async () => {
    const first = Date.UTC(2026, 11, 1);
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/tickers")) {
        return response(bybitEnvelope({
          category: "linear",
          list: [{
            symbol: "BTCUSDT",
            lastPrice: "59800",
            price24hPcnt: "-0.0125",
            turnover24h: "987654",
          }],
        }));
      }

      return response(bybitEnvelope({
        category: "linear",
        list: [
          [String(first + 86_400_000), "59000", "61000", "58000", "59800", "12", "700000"],
          [String(first), "58000", "60000", "57000", "59000", "10", "600000"],
        ],
      }));
    });

    const adapter = createBybitLinearAdapter(fetcher);
    const snapshot = await adapter.getSnapshot({ symbol: "BTCUSD", timeframe: "1D" });

    expect(snapshot).toMatchObject({
      providerId: "bybit-linear",
      productType: "perpetual",
      ticker: "BTCUSDT",
      quoteCurrency: "USDT",
      volumeCurrency: "USDT",
      price: 59_800,
      changePercent: -1.25,
      volume24h: 987_654,
    });
    expect(snapshot.candles.map((item) => item.time)).toEqual([first / 1_000, first / 1_000 + 86_400]);
    expect(new URL(String(fetcher.mock.calls[1]?.[0])).searchParams.get("category")).toBe("linear");
  });

  it("maps provider rate-limit response codes and does not retry", async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => response({
      retCode: 10006,
      retMsg: "Too many visits",
      result: {},
    }));
    const adapter = createBybitLinearAdapter(fetcher);

    await expect(adapter.getSnapshot({ symbol: "BTCUSD", timeframe: "1D" }))
      .rejects.toMatchObject({ upstreamStatus: 429 });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("rejects unsupported instruments without network access", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(createBybitLinearAdapter(fetcher).getSnapshot({ symbol: "AAPL", timeframe: "1D" }))
      .rejects.toMatchObject({ upstreamStatus: 422 });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
