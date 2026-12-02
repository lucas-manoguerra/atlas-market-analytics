"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { MARKET_CATALOG, type MarketInstrument, type MarketProductType, type MarketSymbol } from "@/features/market/domain/market.types";
import {
  MARKET_SYMBOL_SEARCH_PROVIDERS,
  type MarketSymbolSearchProvider,
} from "@/features/market/domain/market-data-provider";
import { useDashboardStore } from "@/store/dashboard-store";

interface SymbolSearchDialogProps {
  onClose: () => void;
}

interface SymbolSearchResult {
  key: string;
  provider: MarketSymbolSearchProvider;
  instrument: MarketInstrument;
  ticker: string;
}

const PRODUCT_LABELS: Record<MarketProductType, string> = {
  spot: "SPOT CRYPTO",
  perpetual: "SWAP CRYPTO",
  future: "FUTURES",
  option: "OPTIONS",
  equity: "STOCK",
  etf: "ETF",
  cfd: "CFD",
  forex: "FOREX",
};

function parseProviderQuery(query: string): { provider: string | null; ticker: string } {
  const separator = query.indexOf(":");
  if (separator < 0) return { provider: null, ticker: query };

  return {
    provider: query.slice(0, separator).trim(),
    ticker: query.slice(separator + 1).trim(),
  };
}

export function SymbolSearchDialog({ onClose }: SymbolSearchDialogProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("ALL");
  const inputRef = useRef<HTMLInputElement>(null);
  const setSelectedSymbol = useDashboardStore((state) => state.setSelectedSymbol);
  const setProviderId = useDashboardStore((state) => state.setProviderId);

  const allResults = useMemo<SymbolSearchResult[]>(() => {
    return MARKET_SYMBOL_SEARCH_PROVIDERS.flatMap((provider) =>
      provider.supportedSymbols.flatMap((symbol) => {
        const instrument = MARKET_CATALOG.find((item) => item.symbol === symbol);
        if (!instrument) return [];
        return [{
          key: `${provider.id}:${symbol}`,
          provider,
          instrument,
          ticker: provider.tickerForSymbol(symbol),
        }];
      }),
    );
  }, []);

  const results = useMemo(() => {
    const parsed = parseProviderQuery(query.trim());
    const normalized = parsed.ticker.toLocaleUpperCase();
    const providerFilter = parsed.provider?.toLocaleUpperCase();
    return allResults.filter((result) => {
      const providerMatches = !providerFilter ||
        result.provider.exchangeCode.includes(providerFilter) ||
        result.provider.id.toLocaleUpperCase().includes(providerFilter) ||
        result.provider.displayName.toLocaleUpperCase().includes(providerFilter);
      const categoryMatches = category === "ALL" ||
        (category === "SPOT" && result.provider.productType === "spot") ||
        (category === "FUTURES" && ["perpetual", "future"].includes(result.provider.productType)) ||
        (category === "CRYPTO" && result.instrument.category === "Crypto") ||
        (category === "ETF" && result.provider.productType === "etf") ||
        (category === "CFD" && result.provider.productType === "cfd");
      const searchText = [
        result.ticker,
        result.instrument.symbol,
        result.instrument.name,
        result.instrument.category,
        result.provider.displayName,
        result.provider.exchangeCode,
        PRODUCT_LABELS[result.provider.productType],
      ].join(" ").toLocaleUpperCase();
      return providerMatches && categoryMatches && (!normalized || searchText.includes(normalized));
    });
  }, [allResults, category, query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const selectResult = useCallback((result: SymbolSearchResult) => {
    setSelectedSymbol(result.instrument.symbol as MarketSymbol);
    setProviderId(result.provider.id as Parameters<typeof setProviderId>[0]);
    onClose();
  }, [onClose, setProviderId, setSelectedSymbol]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Enter" && results[0]) selectResult(results[0]);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, results, selectResult]);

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
            placeholder="EXCHANGE:SYMBOL · e.g. BYBIT:BTCUSDT.P"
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
        <div className="symbol-dialog-section-label">SYMBOLS · {results.length} · CONNECTED PROVIDERS</div>
        <div className="symbol-dialog-results" role="listbox" aria-label="Symbol search results">
          {results.map((result) => (
            <button
              type="button"
              role="option"
              aria-selected="false"
              className="symbol-result-row"
              key={result.key}
              onClick={() => selectResult(result)}
            >
              <span className={`symbol-result-icon ${result.instrument.category.toLowerCase()}`}>
                {result.instrument.ticker.slice(0, 1)}
              </span>
              <span className="symbol-result-name">
                <strong>{result.ticker}</strong>
                <small>{result.instrument.name} · {PRODUCT_LABELS[result.provider.productType]}</small>
              </span>
              <span className="symbol-result-market">{result.provider.displayName}</span>
              <span className="symbol-result-exchange">{result.provider.exchangeCode}</span>
            </button>
          ))}
          {results.length === 0 ? <div className="symbol-empty">No symbols match this search. Check the exchange prefix or product filter.</div> : null}
        </div>
        <footer className="symbol-dialog-footer">
          Type to search · Prefix with EXCHANGE: to filter · Enter selects the first result · {allResults.length} mapped provider instruments
        </footer>
      </section>
    </div>
  );
}
