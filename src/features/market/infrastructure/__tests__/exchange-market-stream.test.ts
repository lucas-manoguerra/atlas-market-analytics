import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  parseBinanceExchangeStreamMessage,
  parseBybitExchangeStreamMessage,
  parseBingxExchangeStreamMessage,
  parseBitunixExchangeStreamMessage,
  parseOkxExchangeStreamMessage,
  streamExchangeMarketQuote,
  type ExchangeMarketStreamRequest,
} from "../exchange-market-stream";

const timestamp = 1_796_169_600_000;

describe("public exchange WebSocket quote parsers", () => {
  it("normalizes Binance Spot and USD-M book ticker events", () => {
    const payload = { u: 1, s: "BTCUSDT", b: "100", a: "102", E: timestamp };
    expect(parseBinanceExchangeStreamMessage(payload, "binance-spot", "BTCUSDT")).toMatchObject({
      providerId: "binance-spot", symbol: "BTCUSDT", bid: 100, ask: 102, price: 101, timestamp,
    });
    expect(parseBinanceExchangeStreamMessage({ stream: "btcusdt@bookTicker", data: payload }, "binance-usdm-futures", "BTCUSDT")).toMatchObject({
      providerId: "binance-usdm-futures", price: 101,
    });
    expect(parseBinanceExchangeStreamMessage({ ...payload, s: "ETHUSDT" }, "binance-spot", "BTCUSDT")).toBeNull();
  });

  it("normalizes Bybit Spot and Linear ticker snapshots", () => {
    const payload = { topic: "tickers.BTCUSDT", ts: timestamp, data: { symbol: "BTCUSDT", bid1Price: "99", ask1Price: "101", lastPrice: "100" } };
    expect(parseBybitExchangeStreamMessage(payload, "bybit-spot", "BTCUSDT")).toMatchObject({
      providerId: "bybit-spot", bid: 99, ask: 101, price: 100, timestamp,
    });
    expect(parseBybitExchangeStreamMessage(payload, "bybit-linear", "BTCUSDT")).toMatchObject({ providerId: "bybit-linear" });
    expect(parseBybitExchangeStreamMessage({ ...payload, topic: "tickers.ETHUSDT" }, "bybit-spot", "BTCUSDT")).toBeNull();
  });

  it("normalizes OKX Spot and Swap ticker snapshots", () => {
    const payload = { arg: { channel: "tickers", instId: "BTC-USDT" }, data: [{ instId: "BTC-USDT", bidPx: "99", askPx: "101", last: "100", ts: String(timestamp) }] };
    expect(parseOkxExchangeStreamMessage(payload, "okx-spot", "BTC-USDT")).toMatchObject({
      providerId: "okx-spot", bid: 99, ask: 101, price: 100, timestamp,
    });
    expect(parseOkxExchangeStreamMessage({ ...payload, arg: { channel: "tickers", instId: "BTC-USDT-SWAP" }, data: [{ ...payload.data[0], instId: "BTC-USDT-SWAP" }] }, "okx-swap", "BTC-USDT-SWAP")).toMatchObject({ providerId: "okx-swap" });
    expect(parseOkxExchangeStreamMessage({ ...payload, arg: { channel: "trades", instId: "BTC-USDT" } }, "okx-spot", "BTC-USDT")).toBeNull();
  });

  it("normalizes BingX Spot and Swap book tickers", () => {
    const payload = { dataType: "BTC-USDT@bookTicker", data: { s: "BTC-USDT", b: "99", a: "101", T: timestamp } };
    expect(parseBingxExchangeStreamMessage(payload, "bingx-spot", "BTC-USDT")).toMatchObject({
      providerId: "bingx-spot", bid: 99, ask: 101, price: 100, timestamp,
    });
    expect(parseBingxExchangeStreamMessage(payload, "bingx-swap", "BTC-USDT")).toMatchObject({ providerId: "bingx-swap" });
    expect(parseBingxExchangeStreamMessage({ ...payload, dataType: "BTC-USDT@trade" }, "bingx-spot", "BTC-USDT")).toBeNull();
  });

  it("normalizes Bitunix Futures ticker snapshots and ignores acknowledgements or other symbols", () => {
    const payload = { ch: "tickers", ts: timestamp, data: [
      { s: "ETHUSDT", la: "200", bd: "199", ak: "201" },
      { s: "BTCUSDT", la: "100", bd: "99", ak: "101" },
    ] };
    expect(parseBitunixExchangeStreamMessage(payload, "BTCUSDT")).toMatchObject({
      providerId: "bitunix-futures", symbol: "BTCUSDT", bid: 99, ask: 101, price: 100, timestamp,
    });
    expect(parseBitunixExchangeStreamMessage({ op: "connect", data: { result: true } }, "BTCUSDT")).toBeNull();
    expect(parseBitunixExchangeStreamMessage({ ch: "ticker", data: [] }, "BTCUSDT")).toBeNull();
    expect(parseBitunixExchangeStreamMessage({ ch: "tickers", data: [{ s: "ETHUSDT", la: "200", bd: "199", ak: "201" }] }, "BTCUSDT")).toBeNull();
  });

  it("rejects invalid, crossed and non-positive exchange quotes", () => {
    expect(() => parseBinanceExchangeStreamMessage({ s: "BTCUSDT", b: "0", a: "1" }, "binance-spot", "BTCUSDT")).toThrow("invalid bid");
    expect(() => parseBybitExchangeStreamMessage({ topic: "tickers.BTCUSDT", data: { symbol: "BTCUSDT", bid1Price: "101", ask1Price: "100" } }, "bybit-spot", "BTCUSDT")).toThrow("invalid streaming quote");
    expect(parseOkxExchangeStreamMessage({ event: "notice", code: "64008", msg: "Service upgrade" }, "okx-spot", "BTC-USDT")).toBeNull();
    expect(parseOkxExchangeStreamMessage({ event: "subscribe", arg: { channel: "tickers", instId: "BTC-USDT" } }, "okx-spot", "BTC-USDT")).toBeNull();
    expect(() => parseOkxExchangeStreamMessage({ event: "error" }, "okx-spot", "BTC-USDT")).toThrow("rejected");
    expect(() => parseBingxExchangeStreamMessage({ code: 100001 }, "bingx-spot", "BTC-USDT")).toThrow("rejected");
  });
});

describe("public exchange WebSocket connections", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reconnects a dropped exchange socket with backoff without losing its subscriber", async () => {
    class FakeWebSocket extends EventTarget {
      static instances: FakeWebSocket[] = [];
      readonly sent: string[] = [];
      constructor(readonly url: string) { super(); FakeWebSocket.instances.push(this); }
      send(value: string) { this.sent.push(value); }
      close() { this.dispatchEvent(new Event("close")); }
    }
    vi.stubGlobal("WebSocket", FakeWebSocket);
    const emit = vi.fn();
    const status = vi.fn();
    const controller = new AbortController();
    const request: ExchangeMarketStreamRequest = { providerId: "bybit-spot", productType: "spot", symbol: "BTCUSDT" };
    const pending = streamExchangeMarketQuote(request, emit, status, controller.signal);
    await vi.waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    FakeWebSocket.instances[0]?.dispatchEvent(new Event("open"));
    FakeWebSocket.instances[0]?.dispatchEvent(new Event("close"));
    await vi.waitFor(() => expect(status).toHaveBeenCalledWith("reconnecting", expect.any(String)));
    await vi.waitFor(() => expect(FakeWebSocket.instances).toHaveLength(2), { timeout: 2_500 });
    const replacement = FakeWebSocket.instances[1];
    if (!replacement) throw new Error("Replacement WebSocket was not created");
    replacement.dispatchEvent(new Event("open"));
    replacement.dispatchEvent(new MessageEvent("message", { data: JSON.stringify({
      topic: "tickers.BTCUSDT", ts: timestamp, data: { symbol: "BTCUSDT", bid1Price: "99", ask1Price: "101" },
    }) }));
    await vi.waitFor(() => expect(emit).toHaveBeenCalledWith(expect.objectContaining({ providerId: "bybit-spot", price: 100 })));
    controller.abort();
    await pending;
  });

  it.each<ExchangeMarketStreamRequest>([
    { providerId: "binance-spot", productType: "spot", symbol: "BTCUSDT" },
    { providerId: "binance-usdm-futures", productType: "perpetual", symbol: "BTCUSDT" },
    { providerId: "bybit-spot", productType: "spot", symbol: "BTCUSDT" },
    { providerId: "bybit-linear", productType: "perpetual", symbol: "BTCUSDT" },
    { providerId: "okx-spot", productType: "spot", symbol: "BTC-USDT" },
    { providerId: "okx-swap", productType: "perpetual", symbol: "BTC-USDT-SWAP" },
    { providerId: "bingx-spot", productType: "spot", symbol: "BTC-USDT" },
    { providerId: "bingx-swap", productType: "perpetual", symbol: "BTC-USDT" },
    { providerId: "bitunix-futures", productType: "perpetual", symbol: "BTCUSDT" },
  ])("opens, subscribes and closes $providerId", async (request) => {
    class FakeWebSocket extends EventTarget {
      static instance: FakeWebSocket | null = null;
      readonly sent: string[] = [];
      constructor(readonly url: string) { super(); FakeWebSocket.instance = this; }
      send(value: string) { this.sent.push(value); }
      close() { this.dispatchEvent(new Event("close")); }
    }
    vi.stubGlobal("WebSocket", FakeWebSocket);
    const emit = vi.fn();
    const status = vi.fn();
    const controller = new AbortController();
    const pending = streamExchangeMarketQuote(request, emit, status, controller.signal);
    await vi.waitFor(() => expect(FakeWebSocket.instance).not.toBeNull());
    const socket = FakeWebSocket.instance;
    if (!socket) throw new Error("WebSocket was not initialized");
    socket.dispatchEvent(new Event("open"));
    expect(status).toHaveBeenCalledWith("connecting");
    if (request.providerId === "binance-spot") expect(socket.url).toContain("stream.binance.com");
    if (request.providerId === "binance-usdm-futures") expect(socket.url).toContain("fstream.binance.com");
    if (request.providerId === "bybit-spot" || request.providerId === "bybit-linear") expect(socket.sent[0]).toContain("tickers.");
    if (request.providerId === "okx-spot" || request.providerId === "okx-swap") {
      expect(socket.url).toBe("wss://ws.okx.com/ws/v5/public");
      expect(socket.sent[0]).toContain("tickers");
    }
    if (request.providerId === "bingx-spot" || request.providerId === "bingx-swap") expect(socket.sent[0]).toContain("@bookTicker");
    if (request.providerId === "bitunix-futures") {
      expect(socket.url).toBe("wss://fapi.bitunix.com/public/");
      expect(socket.sent[0]).toContain('"ch":"tickers"');
    }

    const payload = request.providerId === "bitunix-futures"
      ? { ch: "tickers", ts: timestamp, data: [{ s: request.symbol, la: "100", bd: "99", ak: "101" }] }
      : request.providerId.startsWith("binance-")
      ? { s: request.symbol, b: "99", a: "101", E: timestamp }
      : request.providerId.startsWith("bybit-")
        ? { topic: `tickers.${request.symbol}`, ts: timestamp, data: { symbol: request.symbol, bid1Price: "99", ask1Price: "101" } }
        : request.providerId.startsWith("okx-")
          ? { arg: { channel: "tickers", instId: request.symbol }, data: [{ instId: request.symbol, bidPx: "99", askPx: "101", ts: String(timestamp) }] }
          : { dataType: `${request.symbol}@bookTicker`, data: { s: request.symbol, b: "99", a: "101", T: timestamp } };
    const data = request.providerId.startsWith("bingx-")
      ? gzipSync(Buffer.from(JSON.stringify(payload)))
      : JSON.stringify(payload);
    socket.dispatchEvent(new MessageEvent("message", { data }));
    await vi.waitFor(() => expect(emit).toHaveBeenCalledWith(expect.objectContaining({ providerId: request.providerId, price: 100 })));
    expect(status).toHaveBeenCalledWith("live");

    controller.abort();
    await pending;
  });
});
