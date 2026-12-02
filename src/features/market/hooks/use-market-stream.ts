"use client";

import { useEffect, useState } from "react";
import { useDashboardStore } from "@/store/dashboard-store";
import { isMarketStreamQuote, type MarketStreamQuote, type StreamingProviderId } from "@/features/market/domain/market-stream.types";

export type MarketStreamStatus = "disabled" | "connecting" | "live" | "reconnecting" | "error";

interface MarketStreamState {
  key: string | null;
  quote: MarketStreamQuote | null;
  status: MarketStreamStatus;
  error: string | null;
}

const INITIAL_STATE: MarketStreamState = { key: null, quote: null, status: "disabled", error: null };

export function useMarketStream(): MarketStreamState {
  const selectedInstrument = useDashboardStore((state) => state.selectedInstrument);
  const selectedSymbol = useDashboardStore((state) => state.selectedSymbol);
  const providerId = useDashboardStore((state) => state.providerId);
  const isStreamingProvider = selectedInstrument.productType === "cfd" &&
    (providerId === "capital-com" || providerId === "oanda-v20");
  const symbol = selectedInstrument.providerSymbol ?? selectedSymbol;

  const [state, setState] = useState<MarketStreamState>(INITIAL_STATE);
  const streamKey = isStreamingProvider ? `${providerId}:${symbol}` : null;

  useEffect(() => {
    if (!isStreamingProvider || typeof EventSource === "undefined") return;

    const streamProvider = providerId as StreamingProviderId;
    const key = `${streamProvider}:${symbol}`;
    const params = new URLSearchParams({ provider: streamProvider, productType: "cfd", symbol, providerSymbol: symbol });
    const source = new EventSource(`/api/market/stream?${params.toString()}`);
    source.onopen = () => setState({ key, quote: null, status: "connecting", error: null });
    source.addEventListener("quote", (event) => {
      try {
        const quote: unknown = JSON.parse((event as MessageEvent<string>).data);
        if (!isMarketStreamQuote(quote) || quote.providerId !== streamProvider || quote.symbol !== symbol) return;
        setState({ key, quote, status: "live", error: null });
      } catch {
        setState((current) => current.key === key ? { ...current, error: "Received an invalid market stream update" } : current);
      }
    });
    source.addEventListener("stream-error", (event) => {
      let message = "Market stream unavailable";
      try {
        const payload = JSON.parse((event as MessageEvent<string>).data) as { error?: unknown };
        if (typeof payload.error === "string") message = payload.error;
      } catch { /* Keep the fallback message. */ }
      setState((current) => current.key === key ? { ...current, status: "error", error: message } : current);
    });
    source.onerror = () => setState((current) => current.key === key
      ? { ...current, status: "reconnecting" }
      : { key, quote: null, status: "reconnecting", error: null });

    return () => source.close();
  }, [isStreamingProvider, providerId, symbol]);

  if (!isStreamingProvider) return INITIAL_STATE;
  if (typeof EventSource === "undefined") return { ...INITIAL_STATE, status: "error", error: "This browser does not support live market streaming" };
  return state.key === streamKey ? state : { ...INITIAL_STATE, key: streamKey, status: "connecting" };
}
