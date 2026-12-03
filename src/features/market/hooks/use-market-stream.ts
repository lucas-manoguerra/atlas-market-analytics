"use client";

import { useEffect, useState } from "react";
import { useDashboardStore } from "@/store/dashboard-store";
import {
  isMarketStreamQuote,
  type MarketStreamConnectionStatus,
  type MarketStreamQuote,
  type StreamingProviderId,
} from "@/features/market/domain/market-stream.types";

export type MarketStreamStatus = "disabled" | "connecting" | "live" | "reconnecting" | "error";

interface MarketStreamState {
  key: string | null;
  quotes: MarketStreamQuote[];
  providerStatuses: Partial<Record<StreamingProviderId, MarketStreamConnectionStatus>>;
  error: string | null;
}

interface MarketStreamResult extends MarketStreamState {
  quote: MarketStreamQuote | null;
  status: MarketStreamStatus;
}

const NO_EXCHANGE_PROVIDER_IDS: readonly StreamingProviderId[] = [];

const EXCHANGE_PROVIDER_IDS = {
  spot: ["binance-spot", "bybit-spot", "okx-spot", "bingx-spot"],
  spotBinanceFdusd: ["binance-spot"],
  spotOkxQuote: ["okx-spot"],
  perpetual: ["binance-usdm-futures", "bybit-linear", "okx-swap", "bingx-swap", "bitunix-futures"],
  perpetualUsdc: ["binance-usdm-futures", "bybit-linear", "bingx-swap", "bitunix-futures"],
} as const satisfies Record<"spot" | "spotBinanceFdusd" | "spotOkxQuote" | "perpetual" | "perpetualUsdc", readonly StreamingProviderId[]>;

function exchangeProvidersForSelection(productType: string, quoteAsset: string): readonly StreamingProviderId[] {
  if (productType === "spot") {
    if (quoteAsset === "USDT" || quoteAsset === "USDC") return EXCHANGE_PROVIDER_IDS.spot;
    if (quoteAsset === "FDUSD") return EXCHANGE_PROVIDER_IDS.spotBinanceFdusd;
    if (quoteAsset === "EUR" || quoteAsset === "BTC") return EXCHANGE_PROVIDER_IDS.spotOkxQuote;
    return NO_EXCHANGE_PROVIDER_IDS;
  }
  if (productType === "perpetual") {
    if (quoteAsset === "USDC") return EXCHANGE_PROVIDER_IDS.perpetualUsdc;
    if (quoteAsset === "USDT") return EXCHANGE_PROVIDER_IDS.perpetual;
  }
  return NO_EXCHANGE_PROVIDER_IDS;
}

const INITIAL_STATE: MarketStreamState = { key: null, quotes: [], providerStatuses: {}, error: null };

function initialStreamState(key: string, providers: readonly StreamingProviderId[]): MarketStreamState {
  return {
    key,
    quotes: [],
    providerStatuses: Object.fromEntries(providers.map((id) => [id, "connecting"])),
    error: null,
  };
}

const STREAMING_PROVIDER_ID_SET = new Set<StreamingProviderId>([
  ...EXCHANGE_PROVIDER_IDS.spot, ...EXCHANGE_PROVIDER_IDS.perpetual, "capital-com", "oanda-v20",
]);

function providersForSelection(value: string): value is StreamingProviderId {
  return STREAMING_PROVIDER_ID_SET.has(value as StreamingProviderId);
}

function isConnectionStatus(value: unknown): value is MarketStreamConnectionStatus {
  return value === "connecting" || value === "live" || value === "reconnecting";
}

export function useMarketStream(): MarketStreamResult {
  const selectedInstrument = useDashboardStore((state) => state.selectedInstrument);
  const selectedSymbol = useDashboardStore((state) => state.selectedSymbol);
  const providerId = useDashboardStore((state) => state.providerId);
  const quoteAsset = selectedInstrument.quoteAsset ?? (selectedInstrument.quoteCurrency === "USD" ? "USDT" : selectedInstrument.quoteCurrency);
  const cryptoProviders = exchangeProvidersForSelection(selectedInstrument.productType, quoteAsset);
  const isCryptoStreamingEnabled = cryptoProviders.includes(providerId as StreamingProviderId);
  const isBrokerInstrument = selectedInstrument.productType === "cfd" && (providerId === "capital-com" || providerId === "oanda-v20");
  const selectedBrokerProviderId = isBrokerInstrument ? providerId : null;
  const selectedBrokerSymbol = isBrokerInstrument ? selectedInstrument.providerSymbol ?? selectedSymbol : null;
  const baseAsset = selectedInstrument.baseAsset ?? (() => {
    const ticker = selectedInstrument.providerSymbol ?? selectedInstrument.ticker;
    const quote = selectedInstrument.quoteCurrency === "USD" ? "USD" : selectedInstrument.quoteCurrency;
    return ticker.toUpperCase().endsWith(quote) ? ticker.slice(0, -quote.length).replace(/[-/]$/, "") : selectedInstrument.name.split("/")[0]?.trim() ?? "";
  })();
  const cryptoKey = `${selectedInstrument.productType}:${baseAsset}:${quoteAsset}`;
  const streamKey = isCryptoStreamingEnabled ? cryptoKey : isBrokerInstrument
    ? `${providerId}:${selectedInstrument.providerSymbol ?? selectedSymbol}` : null;

  const [state, setState] = useState<MarketStreamState>(INITIAL_STATE);

  useEffect(() => {
    if (!streamKey || typeof EventSource === "undefined") return;

    const params = new URLSearchParams();
    const providers: readonly StreamingProviderId[] = isCryptoStreamingEnabled
      ? cryptoProviders
      : [selectedBrokerProviderId as StreamingProviderId];
    if (isCryptoStreamingEnabled) {
      params.set("providers", providers.join(","));
      params.set("productType", selectedInstrument.productType);
      params.set("baseAsset", baseAsset);
      params.set("quoteAsset", quoteAsset);
    } else {
      const symbol = selectedBrokerSymbol ?? "";
      params.set("provider", selectedBrokerProviderId ?? "");
      params.set("productType", "cfd");
      params.set("symbol", symbol);
      params.set("providerSymbol", symbol);
    }

    const source = new EventSource(`/api/market/stream?${params.toString()}`);
    source.addEventListener("quote", (event) => {
      try {
        const quote: unknown = JSON.parse((event as MessageEvent<string>).data);
        if (!isMarketStreamQuote(quote) || !providers.includes(quote.providerId)) return;
        setState((current) => {
          const base = current.key === streamKey ? current : initialStreamState(streamKey, providers);
          return {
            ...base,
            quotes: [...base.quotes.filter((item) => item.providerId !== quote.providerId), quote],
            providerStatuses: { ...base.providerStatuses, [quote.providerId]: "live" },
            error: null,
          };
        });
      } catch {
        setState((current) => current.key === streamKey ? { ...current, error: "Received an invalid market stream update" } : current);
      }
    });
    source.addEventListener("provider-status", (event) => {
      try {
        const payload: unknown = JSON.parse((event as MessageEvent<string>).data);
        if (typeof payload !== "object" || payload === null) return;
        const candidate = payload as { providerId?: unknown; status?: unknown; error?: unknown };
        if (typeof candidate.providerId !== "string" || !providers.includes(candidate.providerId as StreamingProviderId) || !isConnectionStatus(candidate.status)) return;
        setState((current) => {
          const base = current.key === streamKey ? current : initialStreamState(streamKey, providers);
          return {
            ...base,
            providerStatuses: { ...base.providerStatuses, [candidate.providerId as StreamingProviderId]: candidate.status as MarketStreamConnectionStatus },
            error: typeof candidate.error === "string" ? candidate.error : candidate.status === "connecting" || candidate.status === "live" ? null : base.error,
          };
        });
      } catch { /* Ignore malformed status messages. */ }
    });
    source.addEventListener("stream-error", (event) => {
      let message = "Market stream unavailable";
      try {
        const payload = JSON.parse((event as MessageEvent<string>).data) as { error?: unknown };
        if (typeof payload.error === "string") message = payload.error;
      } catch { /* Keep the fallback message. */ }
      setState((current) => ({
        ...(current.key === streamKey ? current : initialStreamState(streamKey, providers)),
        providerStatuses: Object.fromEntries(providers.map((id) => [id, "error"])),
        error: message,
      }));
    });
    source.onerror = () => setState((current) => {
      const base = current.key === streamKey ? current : initialStreamState(streamKey, providers);
      const status = base.error ? "error" : "reconnecting";
      return {
        ...base,
        providerStatuses: Object.fromEntries(providers.map((id) => [id, status])),
      };
    });

    return () => source.close();
  }, [baseAsset, cryptoProviders, isCryptoStreamingEnabled, quoteAsset, selectedBrokerProviderId, selectedBrokerSymbol, selectedInstrument.productType, streamKey]);

  if (!streamKey) return { ...INITIAL_STATE, quote: null, status: "disabled" };
  if (typeof EventSource === "undefined") return { ...INITIAL_STATE, key: streamKey, quote: null, status: "error", error: "This browser does not support live market streaming" };
  const current = state.key === streamKey ? state : initialStreamState(streamKey, isCryptoStreamingEnabled
    ? cryptoProviders
    : [providerId as StreamingProviderId]);
  const quote = current.quotes.find((item) => item.providerId === providerId) ?? null;
  const selectedStatus = providersForSelection(providerId) ? current.providerStatuses[providerId as StreamingProviderId] : undefined;
  const status: MarketStreamStatus = selectedStatus ?? (quote ? "live" : "connecting");
  return { ...current, quote, status };
}
