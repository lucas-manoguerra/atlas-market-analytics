"use client";

import { useDashboardStore } from "@/store/dashboard-store";
import { MARKET_CATALOG } from "@/features/market/domain/market.types";
import { formatCurrency, formatPercent } from "@/shared/lib/formatters";
import { ArrowDownRight, ArrowUpRight, ChevronDown, Ellipsis, Plus } from "lucide-react";

export function MarketWatchlist() {
  const selectedSymbol = useDashboardStore((state) => state.selectedSymbol);
  const setSelectedSymbol = useDashboardStore((state) => state.setSelectedSymbol);

  return (
    <section className="market-watchlist" aria-labelledby="market-watchlist-title">
      <header className="watchlist-header">
        <div className="watchlist-title-row">
          <button type="button" className="watchlist-dropdown" aria-label="Select watchlist">
            <strong id="market-watchlist-title">Main watchlist</strong>
            <ChevronDown size={14} />
          </button>
          <div className="watchlist-header-actions">
            <button type="button" className="watchlist-action" aria-label="Add symbol" title="Add symbol"><Plus size={15} /></button>
            <button type="button" className="watchlist-action" aria-label="Watchlist options" title="Watchlist options"><Ellipsis size={16} /></button>
          </div>
        </div>
        <div className="watchlist-columns">
          <span>Symbol</span>
          <span>Last</span>
          <span>Chg %</span>
        </div>
      </header>

      <div className="market-watchlist-rows">
        {MARKET_CATALOG.map((instrument) => {
          const positive = instrument.changePercent >= 0;
          const ChangeIcon = positive ? ArrowUpRight : ArrowDownRight;
          const isSelected = selectedSymbol === instrument.symbol;

          return (
            <button
              type="button"
              className={isSelected ? "market-watchlist-row selected" : "market-watchlist-row"}
              key={instrument.symbol}
              onClick={() => setSelectedSymbol(instrument.symbol)}
              aria-pressed={isSelected}
              aria-label={`Select ${instrument.ticker}, ${instrument.name}`}
            >
              <span className={`watchlist-symbol-avatar ${instrument.category.toLowerCase()}`} aria-hidden="true">
                {instrument.ticker.slice(0, 1)}
              </span>
              <span className="watchlist-symbol-copy">
                <strong>{instrument.ticker}</strong>
                <small>{instrument.category === "Crypto" ? "BINANCE" : instrument.category === "Forex" ? "OANDA" : "NASDAQ"}</small>
              </span>
              <span className="watchlist-last">{formatCurrency(instrument.price, { maximumFractionDigits: instrument.symbol === "EURUSD" ? 4 : 2 }).replace("$", "")}</span>
              <span className={positive ? "watchlist-percent positive" : "watchlist-percent negative"}>
                <ChangeIcon size={11} /> {formatPercent(instrument.changePercent)}
              </span>
            </button>
          );
        })}
      </div>

      <button type="button" className="watchlist-add-symbol" disabled>
        <Plus size={14} /> Add symbol <span>DEMO</span>
      </button>

      <div className="watchlist-instrument-details">
        <div className="watchlist-details-heading">
          <span>SYMBOL DETAILS</span>
          <button type="button" aria-label="More symbol details"><Ellipsis size={15} /></button>
        </div>
        {MARKET_CATALOG.filter((instrument) => instrument.symbol === selectedSymbol).map((instrument) => (
          <div className="instrument-details-content" key={instrument.symbol}>
            <div className="instrument-details-title">
              <span className={`watchlist-symbol-avatar large ${instrument.category.toLowerCase()}`}>{instrument.ticker.slice(0, 1)}</span>
              <div><strong>{instrument.name}</strong><small>{instrument.ticker} · {instrument.category}</small></div>
            </div>
            <strong className="instrument-details-price">{formatCurrency(instrument.price, { maximumFractionDigits: instrument.symbol === "EURUSD" ? 4 : 2 })}</strong>
            <span className={instrument.changePercent >= 0 ? "instrument-details-change positive" : "instrument-details-change negative"}>
              {formatPercent(instrument.changePercent)} today
            </span>
            <div className="instrument-detail-grid">
              <div><span>24h Volume</span><strong>{formatCurrency(instrument.volume24h, { maximumFractionDigits: 0 })}</strong></div>
              <div><span>Market cap</span><strong>{instrument.marketCap > 0 ? formatCurrency(instrument.marketCap, { maximumFractionDigits: 0 }) : "—"}</strong></div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
