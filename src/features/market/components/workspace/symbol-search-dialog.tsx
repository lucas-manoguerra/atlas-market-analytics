"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import type { MarketProductType, MarketSymbol } from "@/features/market/domain/market.types";
import type { MarketDataProviderId } from "@/features/market/domain/market-data-provider";
import { useDashboardStore } from "@/store/dashboard-store";

interface SymbolSearchDialogProps {
  onClose: () => void;
}

interface SymbolSearchResult {
  id: string;
  providerId: string;
  exchange: string;
  ticker: string;
  providerSymbol: string;
  name: string;
  baseAsset: string;
  quoteAsset: string;
  productType: MarketProductType;
  feedAvailable: boolean;
}

const PRODUCT_LABELS: Record<MarketProductType, string> = {
  spot: "SPOT",
  perpetual: "PERPETUAL",
  future: "FUTURES",
  option: "OPTIONS",
  equity: "STOCK",
  etf: "ETF",
  cfd: "CFD",
  forex: "FOREX",
};

function canonicalSymbol(result: SymbolSearchResult): MarketSymbol | null {
  if (!result.feedAvailable || result.quoteAsset !== "USDT") return null;
  if (result.baseAsset === "BTC") return "BTCUSD";
  if (result.baseAsset === "ETH") return "ETHUSD";
  if (result.baseAsset === "SOL") return "SOLUSD";
  return null;
}

export function SymbolSearchDialog({ onClose }: SymbolSearchDialogProps) {
  const [query, setQuery] = useState("BTC");
  const [category, setCategory] = useState("ALL");
  const [results, setResults] = useState<SymbolSearchResult[]>([]);
  const [unavailableProviders, setUnavailableProviders] = useState<string[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const setSelectedSymbol = useDashboardStore((state) => state.setSelectedSymbol);
  const setProviderId = useDashboardStore((state) => state.setProviderId);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setLoading(true);
      setResults([]);
      setNextOffset(null);
      setUnavailableProviders([]);
      try {
        const response = await fetch(`/api/market/symbols?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error("Symbol directory request failed");
        if (typeof payload !== "object" || payload === null) throw new Error("Invalid symbol directory response");
        const candidate = payload as { results?: unknown; unavailableProviders?: unknown; nextOffset?: unknown };
        setResults(Array.isArray(candidate.results) ? candidate.results as SymbolSearchResult[] : []);
        setNextOffset(typeof candidate.nextOffset === "number" ? candidate.nextOffset : null);
        setUnavailableProviders(Array.isArray(candidate.unavailableProviders)
          ? candidate.unavailableProviders.filter((provider): provider is string => typeof provider === "string")
          : []);
      } catch (error: unknown) {
        if (error instanceof Error && error.name === "AbortError") return;
        setResults([]);
        setNextOffset(null);
        setUnavailableProviders([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [query]);

  const loadMore = useCallback(async () => {
    if (nextOffset === null || loadingMore) return;
    setLoadingMore(true);
    try {
      const response = await fetch(`/api/market/symbols?q=${encodeURIComponent(query)}&offset=${nextOffset}`, {
        headers: { Accept: "application/json" },
      });
      const payload: unknown = await response.json();
      if (!response.ok || typeof payload !== "object" || payload === null) {
        throw new Error("Unable to load more symbols");
      }
      const candidate = payload as { results?: unknown; nextOffset?: unknown };
      if (Array.isArray(candidate.results)) {
        setResults((current) => [...current, ...(candidate.results as SymbolSearchResult[])]);
      }
      setNextOffset(typeof candidate.nextOffset === "number" ? candidate.nextOffset : null);
    } catch {
      // Keep the current page visible so the user can retry loading the next page.
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, nextOffset, query]);

  const selectResult = useCallback((result: SymbolSearchResult) => {
    const symbol = canonicalSymbol(result);
    if (!symbol) return;
    setSelectedSymbol(symbol);
    setProviderId(result.providerId as MarketDataProviderId);
    onClose();
  }, [onClose, setProviderId, setSelectedSymbol]);

  const filteredResults = results.filter((result) => {
    const categoryMatches = category === "ALL" ||
      (category === "SPOT" && result.productType === "spot") ||
      (category === "FUTURES" && ["perpetual", "future"].includes(result.productType)) ||
      (category === "CRYPTO" && result.productType !== "equity" && result.productType !== "etf" &&
        result.productType !== "cfd" && result.productType !== "forex");
    return categoryMatches;
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Enter") {
        const firstSelectable = filteredResults.find((result) => canonicalSymbol(result) !== null);
        if (firstSelectable) selectResult(firstSelectable);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [filteredResults, onClose, selectResult]);

  const categories = ["ALL", "SPOT", "FUTURES", "CRYPTO"];

  return (
    <div className="symbol-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="symbol-dialog" role="dialog" aria-modal="true" aria-labelledby="symbol-dialog-title">
        <header className="symbol-dialog-header">
          <h2 id="symbol-dialog-title">Search Symbol</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close symbol search"><X size={16} /></button>
        </header>
        <label className="symbol-dialog-search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Search symbol or exchange</span>
          <input
            ref={inputRef}
            aria-label="Search symbol or exchange"
            value={query}
            onChange={(event) => setQuery(event.target.value.toLocaleUpperCase())}
            placeholder="EXCHANGE:SYMBOL · e.g. BINGX:BTCUSDT.P"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
          />
          <kbd>ESC</kbd>
        </label>
        <nav className="symbol-dialog-categories" aria-label="Filter symbol categories">
          {categories.map((item) => (
            <button
              type="button"
              key={item}
              className={category === item ? "active" : ""}
              onClick={() => setCategory(item)}
            >
              {item === "ALL" ? "Todos" : item === "SPOT" ? "Spot" : item === "FUTURES" ? "Futuros" : "Cripto"}
            </button>
          ))}
        </nav>
        <div className="symbol-dialog-section-label">
          SYMBOLS · {filteredResults.length}{loading ? " · UPDATING" : ""} · PUBLIC EXCHANGES
        </div>
        <div className="symbol-dialog-results" role="listbox" aria-label="Symbol search results">
          {filteredResults.map((result) => {
            const canSelect = canonicalSymbol(result) !== null;
            return (
              <button
                type="button"
                role="option"
                aria-selected="false"
                aria-disabled={!canSelect}
                className={canSelect ? "symbol-result-row" : "symbol-result-row discovery-only"}
                key={result.id}
                onClick={() => selectResult(result)}
                disabled={!canSelect}
                title={canSelect ? "Load live market data" : "Discovered in the public catalogue; live chart feed is not connected yet"}
              >
                <span className="symbol-result-icon crypto" aria-hidden="true">{result.baseAsset.slice(0, 1)}</span>
                <span className="symbol-result-name">
                  <strong>{result.ticker}</strong>
                  <small>{result.name} · {PRODUCT_LABELS[result.productType]}</small>
                </span>
                <span className="symbol-result-market">{result.exchange}</span>
                <span className={canSelect ? "symbol-result-exchange live" : "symbol-result-exchange"}>
                  {canSelect ? "LIVE" : "CATALOG"}
                </span>
              </button>
            );
          })}
          {!loading && filteredResults.length === 0
            ? <div className="symbol-empty">No symbols match this search. Check the exchange prefix or try another ticker.</div>
            : null}
          {loading && filteredResults.length === 0
            ? <div className="symbol-empty">Searching public exchange directories…</div>
            : null}
          {nextOffset !== null ? (
            <button type="button" className="symbol-load-more" onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? "Loading…" : "Load more symbols"}
            </button>
          ) : null}
        </div>
        {unavailableProviders.length > 0 ? (
          <div className="symbol-dialog-footer">Temporarily unavailable: {unavailableProviders.join(", ")}</div>
        ) : null}
        <footer className="symbol-dialog-footer">
          Uppercase search · EXCHANGE:SYMBOL filters a provider · LIVE means the chart feed is connected
        </footer>
      </section>
    </div>
  );
}
