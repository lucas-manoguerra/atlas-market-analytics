"use client";

import { ArrowDownRight, ArrowUpRight, Plus } from "lucide-react";
import { useDashboardStore } from "@/store/dashboard-store";
import { MARKET_CATALOG } from "@/features/market/domain/market.types";
import { formatCurrency, formatPercent } from "@/shared/lib/formatters";

export function WatchlistPanel() {
  const selectedSymbol = useDashboardStore((state) => state.selectedSymbol);
  const setSelectedSymbol = useDashboardStore((state) => state.setSelectedSymbol);

  return (
    <section className="panel watchlist-panel" aria-labelledby="watchlist-title" id="watchlist">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">YOUR COLLECTION</p>
          <h2 className="panel-title" id="watchlist-title">Watchlist</h2>
        </div>
        <span className="watchlist-total">06 assets</span>
      </div>

      <div className="watchlist-list">
        {MARKET_CATALOG.map((instrument) => {
          const isSelected = selectedSymbol === instrument.symbol;
          const isPositive = instrument.changePercent >= 0;
          const ChangeIcon = isPositive ? ArrowUpRight : ArrowDownRight;

          return (
            <button
              type="button"
              className={isSelected ? "watchlist-row watchlist-row-selected" : "watchlist-row"}
              key={instrument.symbol}
              onClick={() => setSelectedSymbol(instrument.symbol)}
              aria-label={`Select ${instrument.name}`}
              aria-pressed={isSelected}
            >
              <span className={`asset-avatar asset-${instrument.ticker.replace("/", "").toLowerCase()}`} aria-hidden="true">
                {instrument.ticker.slice(0, 1)}
              </span>
              <span className="watchlist-asset">
                <strong>{instrument.ticker}</strong>
                <span>{instrument.name}</span>
              </span>
              <span className="watchlist-price">
                <strong>{formatCurrency(instrument.price, { maximumFractionDigits: instrument.symbol === "EURUSD" ? 4 : 2 })}</strong>
                <span className={isPositive ? "watchlist-change positive" : "watchlist-change negative"}>
                  <ChangeIcon size={12} aria-hidden="true" />
                  {formatPercent(instrument.changePercent)}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <button className="watchlist-add" type="button" disabled aria-label="Add asset to watchlist (coming soon)">
        <Plus size={15} aria-hidden="true" />
        <span>Add asset</span>
        <span className="coming-soon">SOON</span>
      </button>
    </section>
  );
}
