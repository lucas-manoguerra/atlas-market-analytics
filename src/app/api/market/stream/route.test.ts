import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { createMarketStreamResponse } from "@/features/market/infrastructure/market-stream";

vi.mock("@/features/market/infrastructure/market-stream", () => ({
  createMarketStreamResponse: vi.fn(() => new Response(": stream connected\n\n", {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform" },
  })),
}));

function request(query: string): Request {
  return new Request(`http://localhost/api/market/stream?${query}`);
}

describe("GET /api/market/stream", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CAPITAL_COM_API_KEY", "");
    vi.stubEnv("CAPITAL_COM_IDENTIFIER", "");
    vi.stubEnv("CAPITAL_COM_PASSWORD", "");
    vi.stubEnv("OANDA_API_TOKEN", "");
    vi.stubEnv("OANDA_ACCOUNT_ID", "");
  });

  it("rejects cross-origin stream requests", async () => {
    const response = GET(new Request("http://localhost/api/market/stream?provider=capital-com&productType=cfd&symbol=AAPL_CFD", {
      headers: { Origin: "https://attacker.example", "x-forwarded-host": "localhost" },
    }));
    expect(response.status).toBe(403);
  });

  it("rejects unsupported providers and non-CFD instruments", async () => {
    expect((await GET(request("provider=binance-spot&productType=spot&symbol=BTCUSDT"))).status).toBe(400);
    expect((await GET(request("provider=capital-com&productType=equity&symbol=AAPL"))).status).toBe(400);
  });

  it("rejects malformed provider-native symbols", async () => {
    const response = await GET(request("provider=oanda-v20&productType=cfd&symbol=US30%2FUSD"));
    expect(response.status).toBe(400);
  });

  it("requires Capital.com server credentials", async () => {
    const response = await GET(request("provider=capital-com&productType=cfd&symbol=AAPL_CFD"));
    expect(response.status).toBe(503);
  });

  it("requires both OANDA token and account ID", async () => {
    vi.stubEnv("OANDA_API_TOKEN", "test-token");
    const response = await GET(request("provider=oanda-v20&productType=cfd&symbol=US30_USD"));
    expect(response.status).toBe(503);
  });

  it("opens a no-cache SSE response for configured Capital.com CFD instruments", async () => {
    vi.stubEnv("CAPITAL_COM_API_KEY", "test-key");
    vi.stubEnv("CAPITAL_COM_IDENTIFIER", "demo@example.test");
    vi.stubEnv("CAPITAL_COM_PASSWORD", "test-password");
    const response = GET(request("provider=capital-com&productType=cfd&symbol=AAPL_CFD"));
    expect(response.headers.get("Content-Type")).toContain("text/event-stream");
    expect(response.headers.get("Cache-Control")).toContain("no-cache");
    expect(createMarketStreamResponse).toHaveBeenCalledWith({
      providerId: "capital-com", productType: "cfd", symbol: "AAPL_CFD",
    });
  });

  it("uses provider-native OANDA symbols instead of the display ticker", async () => {
    vi.stubEnv("OANDA_API_TOKEN", "test-token");
    vi.stubEnv("OANDA_ACCOUNT_ID", "001-001-1234567-001");
    GET(request("provider=oanda-v20&productType=cfd&symbol=US30&providerSymbol=US30_USD"));
    expect(createMarketStreamResponse).toHaveBeenCalledWith({
      providerId: "oanda-v20", productType: "cfd", symbol: "US30_USD",
    });
  });
});
