import { gunzipSync } from "node:zlib";
import type { MarketStreamQuote } from "../domain/market-stream.types";
import type { MarketProductType } from "../domain/market.types";
import { MarketDataProviderApiError, asRecord, readFiniteNumber } from "./public-market-data-utils";

export type CryptoStreamingProviderId =
  | "binance-spot" | "binance-usdm-futures"
  | "bybit-spot" | "bybit-linear"
  | "okx-spot" | "okx-swap"
  | "bingx-spot" | "bingx-swap" | "bitunix-futures";

export interface ExchangeMarketStreamRequest {
  providerId: CryptoStreamingProviderId;
  productType: Extract<MarketProductType, "spot" | "perpetual">;
  symbol: string;
}

export type ExchangeMarketStreamStatus = "connecting" | "live" | "reconnecting";
export type ExchangeMarketStreamStatusEmit = (status: ExchangeMarketStreamStatus, error?: string) => void;

const EXCHANGE_IDS: readonly CryptoStreamingProviderId[] = [
  "binance-spot", "binance-usdm-futures", "bybit-spot", "bybit-linear",
  "okx-spot", "okx-swap", "bingx-spot", "bingx-swap", "bitunix-futures",
];

function isExchangeProviderId(value: string): value is CryptoStreamingProviderId {
  return EXCHANGE_IDS.some((providerId) => providerId === value);
}

function positive(value: unknown, field: string, provider: string): number {
  const result = readFiniteNumber(value, field, provider);
  if (result <= 0) throw new MarketDataProviderApiError(`${provider} returned an invalid ${field}`);
  return result;
}

function quote(
  providerId: CryptoStreamingProviderId,
  symbol: string,
  bidValue: unknown,
  askValue: unknown,
  lastValue: unknown,
  timestampValue: unknown,
): MarketStreamQuote | null {
  const last = lastValue === undefined || lastValue === null || lastValue === "" ? null : positive(lastValue, "last price", providerId);
  const bid = bidValue === undefined || bidValue === null || bidValue === "" ? last : positive(bidValue, "bid", providerId);
  const ask = askValue === undefined || askValue === null || askValue === "" ? last : positive(askValue, "ask", providerId);
  if (bid === null || ask === null) return null;
  const timestamp = timestampValue === undefined || timestampValue === null
    ? Date.now()
    : readFiniteNumber(timestampValue, "timestamp", providerId);
  if (timestamp <= 0 || ask < bid) throw new MarketDataProviderApiError(`${providerId} returned an invalid streaming quote`);
  return { providerId, symbol, bid, ask, price: (bid + ask) / 2, timestamp };
}

export function parseBinanceExchangeStreamMessage(
  payload: unknown,
  providerId: "binance-spot" | "binance-usdm-futures",
  symbol: string,
): MarketStreamQuote | null {
  const envelope = asRecord(payload, "Binance WebSocket message");
  const event = envelope.data === undefined ? envelope : asRecord(envelope.data, "Binance combined stream event");
  if (event.s !== symbol || event.b === undefined || event.a === undefined) return null;
  return quote(providerId, symbol, event.b, event.a, undefined, event.E ?? event.T);
}

export function parseBybitExchangeStreamMessage(
  payload: unknown,
  providerId: "bybit-spot" | "bybit-linear",
  symbol: string,
): MarketStreamQuote | null {
  const envelope = asRecord(payload, "Bybit WebSocket message");
  if (typeof envelope.topic !== "string" || envelope.topic !== `tickers.${symbol}`) return null;
  const data = asRecord(Array.isArray(envelope.data) ? envelope.data[0] : envelope.data, "Bybit ticker");
  if (data.symbol !== symbol) return null;
  return quote(providerId, symbol, data.bid1Price ?? data.bidPrice, data.ask1Price ?? data.askPrice, data.lastPrice, envelope.ts);
}

export function parseOkxExchangeStreamMessage(
  payload: unknown,
  providerId: "okx-spot" | "okx-swap",
  symbol: string,
): MarketStreamQuote | null {
  const envelope = asRecord(payload, "OKX WebSocket message");
  if (envelope.event === "error") throw new MarketDataProviderApiError("OKX rejected the public ticker subscription");
  if (envelope.event !== undefined || typeof envelope.arg !== "object" || envelope.arg === null || !Array.isArray(envelope.data)) return null;
  const args = asRecord(envelope.arg, "OKX ticker subscription");
  if (args.channel !== "tickers" || args.instId !== symbol) return null;
  const data = asRecord(envelope.data[0], "OKX ticker");
  if (data.instId !== symbol) return null;
  return quote(providerId, symbol, data.bidPx, data.askPx, data.last, data.ts);
}

export function parseBingxExchangeStreamMessage(
  payload: unknown,
  providerId: "bingx-spot" | "bingx-swap",
  symbol: string,
): MarketStreamQuote | null {
  const envelope = asRecord(payload, "BingX WebSocket message");
  if (envelope.code !== undefined && envelope.code !== 0) {
    throw new MarketDataProviderApiError("BingX rejected the public market subscription");
  }
  if (envelope.dataType !== `${symbol}@bookTicker`) return null;
  const data = asRecord(envelope.data, "BingX book ticker");
  if (data.s !== symbol) return null;
  return quote(providerId, symbol, data.b, data.a, undefined, data.T ?? data.E);
}

export function parseBitunixExchangeStreamMessage(payload: unknown, symbol: string): MarketStreamQuote | null {
  const envelope = asRecord(payload, "Bitunix WebSocket message");
  if (envelope.op !== undefined || envelope.ch !== "tickers" || !Array.isArray(envelope.data)) return null;
  const data = envelope.data.map((item) => asRecord(item, "Bitunix ticker")).find((item) => item.s === symbol);
  if (!data) return null;
  return quote("bitunix-futures", symbol, data.bd, data.ak, data.la, envelope.ts);
}

async function decodeMessage(data: unknown, compressed: boolean): Promise<string> {
  if (typeof data === "string") return data;
  let bytes: Uint8Array;
  if (data instanceof ArrayBuffer) bytes = new Uint8Array(data);
  else if (ArrayBuffer.isView(data)) bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  else if (typeof Blob !== "undefined" && data instanceof Blob) bytes = new Uint8Array(await data.arrayBuffer());
  else throw new MarketDataProviderApiError("Exchange WebSocket returned an unsupported message frame");
  return compressed ? gunzipSync(bytes).toString("utf8") : Buffer.from(bytes).toString("utf8");
}

function socketConfiguration(request: ExchangeMarketStreamRequest): { url: string; compressed: boolean } {
  const { providerId, symbol } = request;
  switch (providerId) {
    case "binance-spot":
      return { url: `wss://stream.binance.com:9443/ws/${symbol.toLowerCase()}@bookTicker`, compressed: false };
    case "binance-usdm-futures":
      return { url: `wss://fstream.binance.com/ws/${symbol.toLowerCase()}@bookTicker`, compressed: false };
    case "bybit-spot":
      return { url: "wss://stream.bybit.com/v5/public/spot", compressed: false };
    case "bybit-linear":
      return { url: "wss://stream.bybit.com/v5/public/linear", compressed: false };
    case "okx-spot":
    case "okx-swap":
      return { url: "wss://ws.okx.com/ws/v5/public", compressed: false };
    case "bingx-spot":
      return { url: "wss://open-api-ws.bingx.com/market", compressed: true };
    case "bingx-swap":
      return { url: "wss://open-api-swap.bingx.com/swap-market", compressed: true };
    case "bitunix-futures":
      return { url: "wss://fapi.bitunix.com/public/", compressed: false };
  }
}

function subscribeMessage(request: ExchangeMarketStreamRequest): string | null {
  switch (request.providerId) {
    case "binance-spot":
    case "binance-usdm-futures":
      return null;
    case "bybit-spot":
    case "bybit-linear":
      return JSON.stringify({ op: "subscribe", args: [`tickers.${request.symbol}`] });
    case "okx-spot":
    case "okx-swap":
      return JSON.stringify({ op: "subscribe", args: [{ channel: "tickers", instId: request.symbol }] });
    case "bingx-spot":
    case "bingx-swap":
      return JSON.stringify({ id: `atlas-${request.providerId}-${request.symbol}`, reqType: "sub", dataType: `${request.symbol}@bookTicker` });
    case "bitunix-futures":
      return JSON.stringify({ op: "subscribe", args: [{ symbol: request.symbol, ch: "tickers" }] });
  }
}

function parseMessage(request: ExchangeMarketStreamRequest, payload: unknown): MarketStreamQuote | null {
  switch (request.providerId) {
    case "binance-spot":
    case "binance-usdm-futures":
      return parseBinanceExchangeStreamMessage(payload, request.providerId, request.symbol);
    case "bybit-spot":
    case "bybit-linear":
      return parseBybitExchangeStreamMessage(payload, request.providerId, request.symbol);
    case "okx-spot":
    case "okx-swap":
      return parseOkxExchangeStreamMessage(payload, request.providerId, request.symbol);
    case "bingx-spot":
    case "bingx-swap":
      return parseBingxExchangeStreamMessage(payload, request.providerId, request.symbol);
    case "bitunix-futures":
      return parseBitunixExchangeStreamMessage(payload, request.symbol);
  }
}

async function openExchangeSocket(
  request: ExchangeMarketStreamRequest,
  emit: (quote: MarketStreamQuote) => void,
  status: ExchangeMarketStreamStatusEmit,
  signal: AbortSignal,
): Promise<void> {
  const config = socketConfiguration(request);
  const socket = new WebSocket(config.url);
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let settled = false;
  await new Promise<void>((resolve, reject) => {
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      if (heartbeat) clearInterval(heartbeat);
      signal.removeEventListener("abort", onAbort);
      try { socket.close(); } catch { /* The connection may already be closed. */ }
      if (error) reject(error); else resolve();
    };
    const onAbort = () => finish();
    const send = (message: string) => {
      try { socket.send(message); }
      catch (error: unknown) {
        finish(error instanceof Error ? error : new MarketDataProviderApiError(`${request.providerId} WebSocket send failed`));
      }
    };
    signal.addEventListener("abort", onAbort, { once: true });
    socket.addEventListener("open", () => {
      if (settled || signal.aborted) return;
      const subscription = subscribeMessage(request);
      if (subscription) send(subscription);
      if (settled) return;
      if (request.providerId === "bybit-spot" || request.providerId === "bybit-linear") {
        heartbeat = setInterval(() => send(JSON.stringify({ op: "ping" })), 20_000);
      } else if (request.providerId === "okx-spot" || request.providerId === "okx-swap") {
        heartbeat = setInterval(() => send("ping"), 20_000);
      } else if (request.providerId === "bitunix-futures") {
        heartbeat = setInterval(() => send(JSON.stringify({ op: "ping", ping: Math.floor(Date.now() / 1_000) })), 25_000);
      }
      status("connecting");
    }, { once: true });
    socket.addEventListener("message", (event: MessageEvent) => {
      void (async () => {
        try {
          const raw = await decodeMessage(event.data, config.compressed);
          if (signal.aborted || settled) return;
          if (request.providerId === "bingx-spot" || request.providerId === "bingx-swap") {
            if (/^ping$/i.test(raw.trim())) {
              send("Pong");
              return;
            }
          }
          if ((request.providerId === "okx-spot" || request.providerId === "okx-swap") && raw === "pong") return;
          const payload: unknown = JSON.parse(raw);
          if (request.providerId.startsWith("bybit-") && typeof payload === "object" && payload !== null &&
            "success" in payload && payload.success === false) {
            throw new MarketDataProviderApiError("Bybit rejected the public ticker subscription");
          }
          const update = parseMessage(request, payload);
          if (update) emit(update);
        } catch (error: unknown) {
          finish(error instanceof Error ? error : new MarketDataProviderApiError("Invalid exchange WebSocket message"));
        }
      })();
    });
    socket.addEventListener("error", () => finish(new MarketDataProviderApiError(`${request.providerId} WebSocket connection failed`)), { once: true });
    socket.addEventListener("close", () => finish(new MarketDataProviderApiError(`${request.providerId} WebSocket connection closed`)), { once: true });
    if (signal.aborted) onAbort();
  });
}

function waitForReconnect(delay: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) { resolve(); return; }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, delay);
    const abort = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      resolve();
    };
    signal.addEventListener("abort", abort, { once: true });
  });
}

export async function streamExchangeMarketQuote(
  request: ExchangeMarketStreamRequest,
  emit: (quote: MarketStreamQuote) => void,
  status: ExchangeMarketStreamStatusEmit,
  signal: AbortSignal,
): Promise<void> {
  let attempt = 0;
  while (!signal.aborted) {
    if (attempt > 0) status("reconnecting");
    try {
      await openExchangeSocket(request, (update) => {
        attempt = 0;
        status("live");
        emit(update);
      }, status, signal);
      attempt = 0;
    } catch (error: unknown) {
      if (signal.aborted) break;
      const message = error instanceof Error ? error.message : `${request.providerId} stream disconnected`;
      status("reconnecting", message);
      const delay = Math.min(30_000, 1_000 * 2 ** Math.min(attempt, 5));
      attempt += 1;
      await waitForReconnect(delay, signal);
    }
  }
}

export function isCryptoStreamingProviderId(value: string): value is CryptoStreamingProviderId {
  return isExchangeProviderId(value);
}
