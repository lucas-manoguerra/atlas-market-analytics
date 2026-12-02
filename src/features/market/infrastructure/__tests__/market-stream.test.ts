import { afterEach, describe, expect, it, vi } from "vitest";
import { parseCapitalComStreamMessage, parseOandaStreamMessage, streamCapitalComQuote, streamOandaQuote } from "../market-stream";

describe("broker market stream parsers", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it("parses Capital.com CFD quotes and computes the bid/offer midpoint", () => {
    expect(parseCapitalComStreamMessage({
      status: "OK",
      destination: "quote",
      payload: { epic: "AAPL_CFD", product: "CFD", bid: 199.5, ofr: 200.5, timestamp: 1_796_169_600_000 },
    }, "AAPL_CFD")).toEqual({
      providerId: "capital-com", symbol: "AAPL_CFD", bid: 199.5, ask: 200.5,
      price: 200, timestamp: 1_796_169_600_000,
    });
  });

  it("ignores non-quote Capital.com events and unrelated instruments", () => {
    expect(parseCapitalComStreamMessage({ destination: "marketData.subscribe", payload: {} }, "AAPL_CFD")).toBeNull();
    expect(parseCapitalComStreamMessage({ destination: "quote", payload: { epic: "MSFT_CFD", product: "CFD" } }, "AAPL_CFD")).toBeNull();
    expect(parseCapitalComStreamMessage({ destination: "quote", payload: { epic: "AAPL_CFD", product: "SHARES" } }, "AAPL_CFD")).toBeNull();
  });

  it("rejects crossed or malformed Capital.com quotes", () => {
    expect(() => parseCapitalComStreamMessage({
      destination: "quote", payload: { epic: "AAPL_CFD", product: "CFD", bid: 201, ofr: 200, timestamp: 1_796_169_600_000 },
    }, "AAPL_CFD")).toThrow("invalid streaming quote");
  });

  it("parses OANDA v20 prices and converts the ISO timestamp", () => {
    expect(parseOandaStreamMessage({
      type: "PRICE",
      instrument: "US30_USD",
      bids: [{ price: "42000.1", liquidity: "100" }],
      asks: [{ price: "42001.1", liquidity: "100" }],
      time: "2026-12-02T15:00:00.000000000Z",
      status: "tradeable",
    }, "US30_USD")).toEqual({
      providerId: "oanda-v20", symbol: "US30_USD", bid: 42000.1, ask: 42001.1,
      price: 42000.6, timestamp: Date.parse("2026-12-02T15:00:00Z"),
    });
  });

  it("ignores OANDA heartbeats and other instruments", () => {
    expect(parseOandaStreamMessage({ type: "HEARTBEAT", time: "2026-12-02T15:00:00Z" }, "US30_USD")).toBeNull();
    expect(parseOandaStreamMessage({ instrument: "EUR_USD" }, "US30_USD")).toBeNull();
  });

  it("ignores OANDA prices without liquidity on both sides", () => {
    expect(parseOandaStreamMessage({ instrument: "US30_USD", bids: [], asks: [{ price: "42001" }] }, "US30_USD")).toBeNull();
  });

  it("rejects malformed OANDA bid/ask messages", () => {
    expect(() => parseOandaStreamMessage({
      instrument: "US30_USD", bids: [{ price: "42001" }], asks: [{ price: "42000" }], time: "2026-12-02T15:00:00Z",
    }, "US30_USD")).toThrow("invalid streaming quote");
  });

  it("opens the authenticated OANDA practice pricing stream and forwards price updates", async () => {
    vi.stubEnv("OANDA_API_TOKEN", "test-oanda-token");
    vi.stubEnv("OANDA_ACCOUNT_ID", "001-001-1234567-001");
    const line = JSON.stringify({
      type: "PRICE", instrument: "US30_USD",
      bids: [{ price: "42000.1" }], asks: [{ price: "42001.1" }],
      time: "2026-12-02T15:00:00.000000000Z",
    }) + "\n";
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(line));
        controller.close();
      },
    });
    const fetchMock = vi.fn(async (..._args: Parameters<typeof fetch>) => new Response(body, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const emit = vi.fn();

    await streamOandaQuote("US30_USD", emit, new AbortController().signal);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain("https://stream-fxpractice.oanda.com/v3/accounts/001-001-1234567-001/pricing/stream");
    expect(new URL(String(url)).searchParams.get("instruments")).toBe("US30_USD");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-oanda-token");
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({
      providerId: "oanda-v20", symbol: "US30_USD", price: 42000.6,
    }));
  });


  it("opens a server-authenticated Capital.com WebSocket and cleans up on abort", async () => {
    vi.stubEnv("CAPITAL_COM_API_KEY", "test-capital-api-key");
    vi.stubEnv("CAPITAL_COM_IDENTIFIER", "demo@example.test");
    vi.stubEnv("CAPITAL_COM_PASSWORD", "test-capital-password");

    class FakeWebSocket extends EventTarget {
      static instance: FakeWebSocket | null = null;
      readonly sent: string[] = [];
      constructor(readonly url: string) {
        super();
        FakeWebSocket.instance = this;
      }
      send(message: string) { this.sent.push(message); }
      close() { this.dispatchEvent(new Event("close")); }
    }

    const fetchMock = vi.fn(async (..._args: Parameters<typeof fetch>) => new Response("{}", {
      status: 200,
      headers: { CST: "session-cst", "X-SECURITY-TOKEN": "account-token" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("WebSocket", FakeWebSocket);
    const emit = vi.fn();
    const abortController = new AbortController();
    const streamPromise = streamCapitalComQuote("AAPL_CFD", emit, abortController.signal);

    await vi.waitFor(() => expect(FakeWebSocket.instance).not.toBeNull());
    const socket = FakeWebSocket.instance;
    if (!socket) throw new Error("Capital.com WebSocket was not created");
    expect(socket.url).toBe("wss://api-streaming-capital.backend-capital.com/connect");
    socket.dispatchEvent(new Event("open"));
    const subscription = JSON.parse(socket.sent[0] ?? "{}") as Record<string, unknown>;
    expect(subscription).toMatchObject({
      destination: "marketData.subscribe",
      cst: "session-cst",
      securityToken: "account-token",
      payload: { epics: ["AAPL_CFD"] },
    });
    socket.dispatchEvent(new MessageEvent("message", { data: JSON.stringify({
      destination: "quote",
      payload: { epic: "AAPL_CFD", product: "CFD", bid: 199.5, ofr: 200.5, timestamp: 1_796_169_600_000 },
    }) }));
    await vi.waitFor(() => expect(emit).toHaveBeenCalledOnce());

    abortController.abort();
    await streamPromise;
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new URL(String(fetchMock.mock.calls[1]?.[0])).pathname).toBe("/api/v1/ping");
  });

});
