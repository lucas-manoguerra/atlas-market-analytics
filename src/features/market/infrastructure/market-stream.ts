import type { MarketProductType } from "../domain/market.types";
import type { MarketStreamConnectionStatus, MarketStreamQuote, StreamingProviderId } from "../domain/market-stream.types";
import { isCryptoStreamingProviderId, streamExchangeMarketQuote, type ExchangeMarketStreamRequest } from "./exchange-market-stream";
import { getCapitalComCredentials, getSharedCapitalComClient } from "./capital-com-client";
import { getOandaV20Credentials, getSharedOandaV20Client } from "./oanda-v20-client";
import { MarketDataProviderApiError, asRecord, readFiniteNumber } from "./public-market-data-utils";

export interface BrokerMarketStreamRequest {
  providerId: "capital-com" | "oanda-v20";
  productType: MarketProductType;
  symbol: string;
}

export type MarketStreamRequest = BrokerMarketStreamRequest | ExchangeMarketStreamRequest;

export interface MarketStreamProviderStatus {
  providerId: StreamingProviderId;
  status: MarketStreamConnectionStatus;
  error?: string;
}

export type MarketStreamEmit = (quote: MarketStreamQuote) => void;

function parsePositivePrice(value: unknown, field: string, provider: string): number {
  const price = readFiniteNumber(value, field, provider);
  if (price <= 0) throw new MarketDataProviderApiError(`${provider} returned an invalid ${field}`);
  return price;
}

export function parseCapitalComStreamMessage(payload: unknown, symbol: string): MarketStreamQuote | null {
  const envelope = asRecord(payload, "Capital.com stream message");
  if (envelope.destination !== "quote") return null;
  const quote = asRecord(envelope.payload, "Capital.com stream quote");
  if (quote.epic !== symbol || quote.product !== "CFD") return null;
  const bid = parsePositivePrice(quote.bid, "bid", "Capital.com");
  const ask = parsePositivePrice(quote.ofr, "offer", "Capital.com");
  const timestamp = readFiniteNumber(quote.timestamp, "timestamp", "Capital.com");
  if (timestamp <= 0 || ask < bid) throw new MarketDataProviderApiError("Capital.com returned an invalid streaming quote");
  return { providerId: "capital-com", symbol, bid, ask, price: (bid + ask) / 2, timestamp };
}

export function parseOandaStreamMessage(payload: unknown, symbol: string): MarketStreamQuote | null {
  const envelope = asRecord(payload, "OANDA v20 stream message");
  if (typeof envelope.type === "string" && envelope.type === "HEARTBEAT") return null;
  if (envelope.instrument !== symbol) return null;
  if (!Array.isArray(envelope.bids) || envelope.bids.length === 0 ||
    !Array.isArray(envelope.asks) || envelope.asks.length === 0) return null;
  const firstPrice = (value: unknown, field: string): number => {
    if (!Array.isArray(value) || value.length === 0) throw new MarketDataProviderApiError(`OANDA v20 stream omitted ${field}`);
    return parsePositivePrice(asRecord(value[0], `OANDA ${field}`).price, field, "OANDA v20");
  };
  const bid = firstPrice(envelope.bids, "bid");
  const ask = firstPrice(envelope.asks, "ask");
  if (ask < bid || typeof envelope.time !== "string") {
    throw new MarketDataProviderApiError("OANDA v20 returned an invalid streaming quote");
  }
  const timestamp = Date.parse(envelope.time);
  if (!Number.isFinite(timestamp) || timestamp <= 0) throw new MarketDataProviderApiError("OANDA v20 returned an invalid streaming timestamp");
  return { providerId: "oanda-v20", symbol, bid, ask, price: (bid + ask) / 2, timestamp };
}

function encodeSseQuote(quote: MarketStreamQuote): string {
  return `event: quote\ndata: ${JSON.stringify(quote)}\n\n`;
}

export async function streamCapitalComQuote(
  symbol: string,
  emit: MarketStreamEmit,
  signal: AbortSignal,
): Promise<void> {
  const credentials = getCapitalComCredentials();
  if (!credentials) throw new MarketDataProviderApiError("Capital.com streaming is not configured", 503);
  const client = getSharedCapitalComClient(credentials);
  const session = await client.getSession();
  if (signal.aborted) return;
  await client.ping();
  if (signal.aborted) return;
  const socket = new WebSocket("wss://api-streaming-capital.backend-capital.com/connect");
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  let settled = false;
  await new Promise<void>((resolve, reject) => {
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      if (pingTimer) clearInterval(pingTimer);
      socket.close();
      signal.removeEventListener("abort", onAbort);
      if (error) reject(error); else resolve();
    };
    const onAbort = () => finish();
    signal.addEventListener("abort", onAbort, { once: true });
    socket.addEventListener("open", () => {
      socket.send(JSON.stringify({
        destination: "marketData.subscribe",
        correlationId: "atlas-market-quote",
        cst: session.cst,
        securityToken: session.securityToken,
        payload: { epics: [symbol] },
      }));
      pingTimer = setInterval(() => {
        void client.ping().catch(() => finish(new MarketDataProviderApiError("Capital.com streaming session expired")));
      }, 8 * 60 * 1_000);
    }, { once: true });
    socket.addEventListener("message", (event: MessageEvent<string | Blob | ArrayBuffer>) => {
      try {
        const raw = typeof event.data === "string" ? event.data : null;
        if (!raw) return;
        const payload: unknown = JSON.parse(raw);
        const envelope = asRecord(payload, "Capital.com stream message");
        if (envelope.status === "ERROR") {
          finish(new MarketDataProviderApiError("Capital.com rejected the market data subscription"));
          return;
        }
        const quote = parseCapitalComStreamMessage(payload, symbol);
        if (quote) emit(quote);
      } catch (error: unknown) {
        finish(error instanceof Error ? error : new Error("Invalid Capital.com stream message"));
      }
    });
    socket.addEventListener("error", () => finish(new MarketDataProviderApiError("Capital.com WebSocket connection failed")), { once: true });
    socket.addEventListener("close", () => finish(new MarketDataProviderApiError("Capital.com WebSocket connection closed")), { once: true });
    if (signal.aborted) onAbort();
  });
}

export async function streamOandaQuote(
  symbol: string,
  emit: MarketStreamEmit,
  signal: AbortSignal,
): Promise<void> {
  const credentials = getOandaV20Credentials();
  if (!credentials) throw new MarketDataProviderApiError("OANDA v20 streaming is not configured", 503);
  const client = getSharedOandaV20Client(credentials);
  const streamBaseUrl = credentials.environment === "practice"
    ? "https://stream-fxpractice.oanda.com"
    : "https://stream-fxtrade.oanda.com";
  const params = new URLSearchParams({ instruments: symbol, snapshot: "true" });
  let response: Response;
  try {
    response = await fetch(`${streamBaseUrl}${client.accountPath("/pricing/stream")}?${params.toString()}`, {
      headers: { Accept: "application/octet-stream", Authorization: `Bearer ${credentials.apiToken}` },
      cache: "no-store",
      signal,
    });
  } catch (error: unknown) {
    if (signal.aborted) return;
    throw new MarketDataProviderApiError(error instanceof Error && error.name === "TimeoutError"
      ? "OANDA v20 pricing stream timed out"
      : "Unable to connect to the OANDA v20 pricing stream");
  }
  if (!response.ok || !response.body) {
    throw new MarketDataProviderApiError(`OANDA v20 pricing stream returned HTTP ${response.status}`, response.status, response.headers.get("retry-after"));
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const quote = parseOandaStreamMessage(JSON.parse(line) as unknown, symbol);
        if (quote) emit(quote);
      }
    }
  } catch (error: unknown) {
    if (!signal.aborted) throw error instanceof Error ? error : new Error("OANDA v20 pricing stream failed");
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

interface ActiveMarketStream {
  controller: AbortController;
  subscribers: Set<{
    emit: MarketStreamEmit;
    onError: (error: Error) => void;
    onStatus: (status: MarketStreamProviderStatus) => void;
  }>;
}

const activeMarketStreams = new Map<string, ActiveMarketStream>();
const MAX_LOCAL_OANDA_STREAMS = 16;
const MAX_LOCAL_EXCHANGE_STREAMS = 64;

function subscribeMarketStream(
  request: MarketStreamRequest,
  emit: MarketStreamEmit,
  onError: (error: Error) => void,
  onStatus: (status: MarketStreamProviderStatus) => void,
): () => void {
  const key = `${request.providerId}:${request.symbol}`;
  let active = activeMarketStreams.get(key);
  if (!active && request.providerId === "oanda-v20") {
    const activeOandaCount = [...activeMarketStreams.keys()].filter((streamKey) => streamKey.startsWith("oanda-v20:")).length;
    if (activeOandaCount >= MAX_LOCAL_OANDA_STREAMS) {
      throw new MarketDataProviderApiError("OANDA v20 stream capacity reached on this server. Close another chart stream and retry.", 503);
    }
  }
  if (!active && isCryptoStreamingProviderId(request.providerId)) {
    const activeExchangeCount = [...activeMarketStreams.keys()].filter((streamKey) =>
      streamKey.startsWith("binance-") || streamKey.startsWith("bybit-") ||
      streamKey.startsWith("okx-") || streamKey.startsWith("bingx-"),
    ).length;
    if (activeExchangeCount >= MAX_LOCAL_EXCHANGE_STREAMS) {
      throw new MarketDataProviderApiError("Public exchange stream capacity reached on this server. Close another chart session and retry.", 503);
    }
  }
  if (!active) {
    active = { controller: new AbortController(), subscribers: new Set() };
    activeMarketStreams.set(key, active);
    const current = active;
    const emitQuote = (quote: MarketStreamQuote) => {
      for (const subscriber of current.subscribers) subscriber.emit(quote);
    };
    const emitStatus = (status: MarketStreamConnectionStatus, error?: string) => {
      const update: MarketStreamProviderStatus = { providerId: request.providerId, status, ...(error ? { error } : {}) };
      for (const subscriber of current.subscribers) subscriber.onStatus(update);
    };
    const upstream = isCryptoStreamingProviderId(request.providerId)
      ? streamExchangeMarketQuote(request as ExchangeMarketStreamRequest, emitQuote, emitStatus, current.controller.signal)
      : request.providerId === "capital-com"
        ? streamCapitalComQuote(request.symbol, emitQuote, current.controller.signal)
        : streamOandaQuote(request.symbol, emitQuote, current.controller.signal);
    void upstream.then(() => {
      if (!current.controller.signal.aborted) {
        const error = new MarketDataProviderApiError("The upstream market stream ended unexpectedly");
        for (const subscriber of current.subscribers) subscriber.onError(error);
      }
    }).catch((error: unknown) => {
      if (!current.controller.signal.aborted) {
        const streamError = error instanceof Error ? error : new Error("Market stream failed");
        for (const subscriber of current.subscribers) subscriber.onError(streamError);
      }
    }).finally(() => {
      if (activeMarketStreams.get(key) === current) activeMarketStreams.delete(key);
    });
  }

  const subscriber = { emit, onError, onStatus };
  active.subscribers.add(subscriber);
  return () => {
    const current = activeMarketStreams.get(key);
    if (!current) return;
    current.subscribers.delete(subscriber);
    if (current.subscribers.size === 0) {
      current.controller.abort();
      activeMarketStreams.delete(key);
    }
  };
}

function subscribeMarketStreams(
  requests: readonly MarketStreamRequest[],
  emit: MarketStreamEmit,
  onError: (error: Error) => void,
  onStatus: (status: MarketStreamProviderStatus) => void,
): () => void {
  const unsubscribe: Array<() => void> = [];
  try {
    for (const request of requests) unsubscribe.push(subscribeMarketStream(request, emit, onError, onStatus));
  } catch (error: unknown) {
    for (const stop of unsubscribe) stop();
    throw error;
  }
  return () => { for (const stop of unsubscribe) stop(); };
}

export function createMarketStreamResponse(request: MarketStreamRequest): Response {
  return createMultiMarketStreamResponse([request]);
}

export function createMultiMarketStreamResponse(requests: readonly MarketStreamRequest[]): Response {
  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let keepAlive: ReturnType<typeof setInterval> | null = null;
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (message: string) => {
        if (closed) return;
        try { controller.enqueue(encoder.encode(message)); } catch { cleanup(); }
      };
      const cleanup = () => {
        if (closed) return;
        closed = true;
        if (keepAlive) clearInterval(keepAlive);
        unsubscribe?.();
        unsubscribe = null;
      };
      const fail = (error: Error) => {
        if (closed) return;
        send(`event: stream-error\ndata: ${JSON.stringify({ error: error.message })}\n\n`);
        cleanup();
        try { controller.close(); } catch { /* The client may have disconnected. */ }
      };
      send(": atlas market stream connected\n\n");
      keepAlive = setInterval(() => send(": keepalive\n\n"), 15_000);
      try {
        unsubscribe = subscribeMarketStreams(
          requests,
          (quote) => send(encodeSseQuote(quote)),
          fail,
          (status) => send(`event: provider-status\ndata: ${JSON.stringify(status)}\n\n`),
        );
      } catch (error: unknown) {
        fail(error instanceof Error ? error : new Error("Market stream failed"));
      }
    },
    cancel() {
      if (closed) return;
      closed = true;
      if (keepAlive) clearInterval(keepAlive);
      unsubscribe?.();
      unsubscribe = null;
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
