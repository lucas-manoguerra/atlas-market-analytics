import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { createMarketStreamResponse, createMultiMarketStreamResponse } from "@/features/market/infrastructure/market-stream";

vi.mock("@/features/market/infrastructure/market-stream", () => ({
  createMarketStreamResponse: vi.fn(() => new Response(": stream connected\n\n", {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform" },
  })),
  createMultiMarketStreamResponse: vi.fn(() => new Response(": multi stream connected\n\n", {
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

  it("opens all four public Spot exchange streams concurrently for one instrument", async () => {
    const response = GET(request("providers=binance-spot%2Cbybit-spot%2Cokx-spot%2Cbingx-spot&productType=spot&baseAsset=BTC&quoteAsset=USDT"));
    expect(response.headers.get("Content-Type")).toContain("text/event-stream");
    expect(createMultiMarketStreamResponse).toHaveBeenCalledWith([
      { providerId: "binance-spot", productType: "spot", symbol: "BTCUSDT" },
      { providerId: "bybit-spot", productType: "spot", symbol: "BTCUSDT" },
      { providerId: "okx-spot", productType: "spot", symbol: "BTC-USDT" },
      { providerId: "bingx-spot", productType: "spot", symbol: "BTC-USDT" },
    ]);
  });

  it("restricts FDUSD Spot fan-out to Binance, the only venue validated end-to-end", () => {
    GET(request("providers=binance-spot&productType=spot&baseAsset=BTC&quoteAsset=FDUSD"));
    expect(createMultiMarketStreamResponse).toHaveBeenCalledWith([
      { providerId: "binance-spot", productType: "spot", symbol: "BTCFDUSD" },
    ]);
    expect(GET(request("providers=okx-spot&productType=spot&baseAsset=BTC&quoteAsset=FDUSD")).status).toBe(400);
  });

  it.each([["EUR", "BTC-EUR"], ["BTC", "ETH-BTC"]] as const)("routes OKX Spot %s quote using native instrument format", (quoteAsset, symbol) => {
    const baseAsset = quoteAsset === "BTC" ? "ETH" : "BTC";
    GET(request(`providers=okx-spot&productType=spot&baseAsset=${baseAsset}&quoteAsset=${quoteAsset}`));
    expect(createMultiMarketStreamResponse).toHaveBeenCalledWith([
      { providerId: "okx-spot", productType: "spot", symbol },
    ]);
  });

  it("opens all five public perpetual exchange streams concurrently", async () => {
    GET(request("providers=binance-usdm-futures%2Cbybit-linear%2Cokx-swap%2Cbingx-swap%2Cbitunix-futures&productType=perpetual&baseAsset=ETH&quoteAsset=USDT"));
    expect(createMultiMarketStreamResponse).toHaveBeenCalledWith([
      { providerId: "binance-usdm-futures", productType: "perpetual", symbol: "ETHUSDT" },
      { providerId: "bybit-linear", productType: "perpetual", symbol: "ETHUSDT" },
      { providerId: "okx-swap", productType: "perpetual", symbol: "ETH-USDT-SWAP" },
      { providerId: "bingx-swap", productType: "perpetual", symbol: "ETH-USDT" },
      { providerId: "bitunix-futures", productType: "perpetual", symbol: "ETHUSDT" },
    ]);
  });

  it("uses provider-native USDC symbols and excludes OKX swaps without active USDC settlement", () => {
    GET(request("providers=binance-usdm-futures%2Cbybit-linear%2Cbingx-swap%2Cbitunix-futures&productType=perpetual&baseAsset=BTC&quoteAsset=USDC"));
    expect(createMultiMarketStreamResponse).toHaveBeenCalledWith([
      { providerId: "binance-usdm-futures", productType: "perpetual", symbol: "BTCUSDC" },
      { providerId: "bybit-linear", productType: "perpetual", symbol: "BTCPERP" },
      { providerId: "bingx-swap", productType: "perpetual", symbol: "BTC-USDC" },
      { providerId: "bitunix-futures", productType: "perpetual", symbol: "BTCUSDC" },
    ]);
    expect(GET(request("providers=okx-swap&productType=perpetual&baseAsset=BTC&quoteAsset=USDC")).status).toBe(400);
  });

  it("rejects USD inverse contracts from realtime fan-out until volume units are modeled", () => {
    expect(GET(request("providers=bitunix-futures&productType=perpetual&baseAsset=BTC&quoteAsset=USD")).status).toBe(400);
  });

  it("opens all four public Spot streams for USDC-quoted markets", () => {
    GET(request("providers=binance-spot%2Cbybit-spot%2Cokx-spot%2Cbingx-spot&productType=spot&baseAsset=BTC&quoteAsset=USDC"));
    expect(createMultiMarketStreamResponse).toHaveBeenCalledWith([
      { providerId: "binance-spot", productType: "spot", symbol: "BTCUSDC" },
      { providerId: "bybit-spot", productType: "spot", symbol: "BTCUSDC" },
      { providerId: "okx-spot", productType: "spot", symbol: "BTC-USDC" },
      { providerId: "bingx-spot", productType: "spot", symbol: "BTC-USDC" },
    ]);
  });

  it("rejects unapproved providers, malformed assets and excessive socket fan-out", async () => {
    expect(GET(request("providers=capital-com&productType=spot&baseAsset=BTC&quoteAsset=USDT")).status).toBe(400);
    expect(GET(request("providers=binance-spot&productType=spot&baseAsset=BTC%26ETH&quoteAsset=USDT")).status).toBe(400);
    expect(GET(request("providers=binance-spot%2Cbybit-spot%2Cokx-spot%2Cbingx-spot%2Cunsupported&productType=spot&baseAsset=BTC&quoteAsset=USDT")).status).toBe(400);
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
