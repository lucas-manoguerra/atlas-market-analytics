"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { MARKET_CATALOG, type MarketInstrument } from "@/features/market/domain/market.types";
import { useDashboardStore } from "@/store/dashboard-store";

interface SymbolSearchDialogProps {
  onClose: () => void;
}

export function SymbolSearchDialog({ onClose }: SymbolSearchDialogProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const setSelectedSymbol = useDashboardStore((state) => state.setSelectedSymbol);

  const results = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return MARKET_CATALOG;

    return MARKET_CATALOG.filter((instrument) =>
      `${instrument.symbol} ${instrument.ticker} ${instrument.name} ${instrument.category}`
        .toLocaleLowerCase()
        .includes(normalized),
    );
  }, [query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Enter" && results[0]) {
        selectInstrument(results[0]);
      }
    };

    function selectInstrument(instrument: MarketInstrument) {
      setSelectedSymbol(instrument.symbol);
      onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, results, setSelectedSymbol]);

  return (
    <div className="symbol-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="symbol-dialog" role="dialog" aria-modal="true" aria-labelledby="symbol-dialog-title">
        <header className="symbol-dialog-header">
          <h2 id="symbol-dialog-title">Search markets</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close symbol search"><X size={16} /></button>
        </header>
        <label className="symbol-dialog-search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Search by symbol or company</span>
          <input
            ref={inputRef}
            aria-label="Search by symbol or company"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search symbol, name or market…"
            autoComplete="off"
          />
          <kbd>ESC</kbd>
        </label>
        <div className="symbol-dialog-section-label">SYMBOLS · {results.length}</div>
        <div className="symbol-dialog-results">
          {results.map((instrument) => (
            <button
              type="button"
              className={`symbol-result-row`}
              key={instrument.symbol}
              onClick={() => {
                setSelectedSymbol(instrument.symbol);
                onClose();
              }}
            >
              <span className={`symbol-result-icon ${instrument.category.toLowerCase()}`}>
                {instrument.ticker.slice(0, 1)}
              </span>
              <span className="symbol-result-name">
                <strong>{instrument.ticker}</strong>
                <small>{instrument.name}</small>
              </span>
              <span className="symbol-result-market">{instrument.category}</span>
              <span className="symbol-result-exchange">{instrument.category === "Crypto" ? "CRYPTO" : instrument.category === "Forex" ? "FX" : "NASDAQ"}</span>
            </button>
          ))}
          {results.length === 0 ? <div className="symbol-empty">No markets match your search.</div> : null}
        </div>
        <footer className="symbol-dialog-footer">Type a symbol to search · Press Enter to select the first result</footer>
      </section>
    </div>
  );
}
