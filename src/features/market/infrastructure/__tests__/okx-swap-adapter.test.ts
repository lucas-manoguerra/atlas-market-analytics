import { describe, expect, it, vi } from "vitest";
import { createOkxSwapAdapter } from "../okx-swap-adapter";

function response(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

describe("OKX perpetual swap adapter", () => {
  it("normalizes public swap data and preserves the base-asset volume unit", async () => {
    const first = Date.UTC(2026, 11, 1);
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/ticker")) {
        return response({
          code: "0",
          data: [{
            instId: "BTC-USDT-SWAP",
            last: "60000",
            open24h: "59000",
            volCcy24h: "12.5",
          }],
        });
      }

      return response({
        code: "0",
        data: [
          [String(first + 86_400_000), "59000", "61000", "58000", "60000", "250", "12.5", "750000", "1"],
          [String(first), "58000", "60000", "57000", "59000", "200", "10", "600000", "1"],
        ],
      });
    });

    const snapshot = await createOkxSwapAdapter(fetcher).getSnapshot({ symbol: "BTCUSD", timeframe: "1D" });

    expect(snapshot).toMatchObject({
      providerId: "okx-swap",
      productType: "perpetual",
      ticker: "BTC-USDT-SWAP",
      quoteCurrency: "USDT",
      volumeCurrency: "BTC",
      price: 60_000,
      changePercent: expect.closeTo(1.6949, 3),
      volume24h: 12.5,
    });
    expect(snapshot.candles.map((item) => item.time)).toEqual([first / 1_000, first / 1_000 + 86_400]);
    expect(snapshot.candles[1]?.volume).toBe(12.5);
  });

  it("rejects unsupported instruments without network access", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(createOkxSwapAdapter(fetcher).getSnapshot({ symbol: "AAPL", timeframe: "1D" }))
      .rejects.toMatchObject({ upstreamStatus: 422 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("surfaces OKX public API rate-limit responses", async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => response({
      code: "50011",
      msg: "Rate limit reached",
      data: [],
    }));
    await expect(createOkxSwapAdapter(fetcher).getSnapshot({ symbol: "BTCUSD", timeframe: "1D" }))
      .rejects.toMatchObject({ upstreamStatus: 429 });
  });
});
