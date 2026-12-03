"use client";

import { useDashboardStore } from "@/store/dashboard-store";
import { MARKET_CATALOG } from "@/features/market/domain/market.types";
import { getMarketDataProviderOption } from "@/features/market/domain/market-data-provider";
import { useMarketData } from "@/features/market/hooks/use-market-data";
import { useMarketStream } from "@/features/market/hooks/use-market-stream";
import { MarketReferenceLinks } from "./market-reference-links";
import { formatCurrency, formatPercent } from "@/shared/lib/formatters";
import { ArrowDownRight, ArrowUpRight, ChevronDown, Ellipsis, Plus } from "lucide-react";

export function MarketWatchlist() {
  const selectedSymbol = useDashboardStore((state) => state.selectedSymbol);
  const selectedInstrument = useDashboardStore((state) => state.selectedInstrument);
  const providerId = useDashboardStore((state) => state.providerId);
  const setSelectedSymbol = useDashboardStore((state) => state.setSelectedSymbol);
  const setSelectedInstrument = useDashboardStore((state) => state.setSelectedInstrument);
  const { data } = useMarketData();
  const { quote: streamQuote, quotes: streamQuotes, providerStatuses } = useMarketStream();
  const selectedProvider = getMarketDataProviderOption(providerId);
  const isPublicProvider = providerId !== "mock";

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
        {[...MARKET_CATALOG.map((item) => item.symbol === selectedInstrument.symbol ? selectedInstrument : item), ...(MARKET_CATALOG.some((item) => item.symbol === selectedInstrument.symbol) ? [] : [selectedInstrument])].map((instrument) => {
          const isSelected = selectedSymbol === instrument.symbol;
          const selectedSnapshot = data?.symbol === selectedSymbol && data.providerId === providerId && data.productType === instrument.productType &&
            (!(instrument.productType === "equity" || instrument.productType === "etf" || instrument.productType === "commodity") || data.exchange === instrument.exchange && data.marketRegion === instrument.marketRegion) &&
            (instrument.productType !== "cfd" || data.exchange === instrument.exchange && data.providerSymbol === instrument.providerSymbol)
            ? data : undefined;
          const matchingStreamQuote = isSelected && streamQuote?.symbol === (instrument.providerSymbol ?? instrument.symbol) ? streamQuote : null;
          const liveInstrument = matchingStreamQuote
            ? { ...(selectedSnapshot ?? instrument), price: matchingStreamQuote.price }
            : isSelected && selectedSnapshot ? selectedSnapshot : instrument;
          const isProviderLive = isSelected && isPublicProvider && (selectedSnapshot !== undefined || matchingStreamQuote !== null);
          const positive = liveInstrument.changePercent >= 0;
          const ChangeIcon = positive ? ArrowUpRight : ArrowDownRight;

          return (
            <button
              type="button"
              className={isSelected ? "market-watchlist-row selected" : "market-watchlist-row"}
              key={instrument.symbol}
              onClick={() => instrument.exchange || instrument.providerSymbol
                ? setSelectedInstrument(instrument, providerId)
                : setSelectedSymbol(instrument.symbol)}
              aria-pressed={isSelected}
              aria-label={`Select ${instrument.ticker}, ${instrument.name}`}
            >
              <span className={`watchlist-symbol-avatar ${instrument.category.toLowerCase()}`} aria-hidden="true">
                {instrument.ticker.slice(0, 1)}
              </span>
              <span className="watchlist-symbol-copy">
                <strong>{liveInstrument.ticker}</strong>
                <small>{isProviderLive
                  ? matchingStreamQuote ? "LIVE STREAM" : selectedProvider.displayName.toUpperCase()
                  : isSelected && isPublicProvider
                    ? "CONNECTING " + selectedProvider.displayName.toUpperCase()
                    : "ATLAS DEMO"}</small>
              </span>
              <span className="watchlist-last">{isSelected && isPublicProvider && !selectedSnapshot && !matchingStreamQuote
                ? "—"
                : formatCurrency(liveInstrument.price, { currency: liveInstrument.quoteCurrency, maximumFractionDigits: instrument.symbol === "EURUSD" ? 4 : 2 }).replace(liveInstrument.quoteCurrency, "").trim()}</span>
              <span className={positive ? "watchlist-percent positive" : "watchlist-percent negative"}>
                {isSelected && isPublicProvider && !selectedSnapshot && !matchingStreamQuote ? "—" : <><ChangeIcon size={11} /> {formatPercent(liveInstrument.changePercent)}</>}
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
        {[selectedInstrument].filter((instrument) => instrument.symbol === selectedSymbol).map((instrument) => {
          const hasExchangeStream = instrument.productType === "spot"
            ? ["binance-spot", "bybit-spot", "okx-spot", "bingx-spot"].includes(providerId)
            : instrument.productType === "perpetual"
              ? ["binance-usdm-futures", "bybit-linear", "okx-swap", "bingx-swap"].includes(providerId)
              : false;
          const selectedSnapshot = data?.symbol === selectedSymbol && data.providerId === providerId && data.productType === instrument.productType &&
            (!(instrument.productType === "equity" || instrument.productType === "etf" || instrument.productType === "commodity") || data.exchange === instrument.exchange && data.marketRegion === instrument.marketRegion) &&
            (instrument.productType !== "cfd" || data.exchange === instrument.exchange && data.providerSymbol === instrument.providerSymbol)
            ? data : undefined;
          const matchingStreamQuote = streamQuote && (instrument.productType === "spot" || instrument.productType === "perpetual" ||
            streamQuote.symbol === (instrument.providerSymbol ?? instrument.symbol)) ? streamQuote : null;
          const liveInstrument = matchingStreamQuote
            ? { ...(selectedSnapshot ?? instrument), price: matchingStreamQuote.price }
            : selectedSnapshot ?? instrument;

          return (
            <div className="instrument-details-content" key={instrument.symbol}>
              <div className="instrument-details-title">
                <span className={`watchlist-symbol-avatar large ${instrument.category.toLowerCase()}`}>{instrument.ticker.slice(0, 1)}</span>
                <div><strong>{liveInstrument.name}</strong><small>{liveInstrument.ticker} · {instrument.category}</small></div>
              </div>
              <strong className="instrument-details-price">
                {isPublicProvider && !selectedSnapshot && !matchingStreamQuote ? "—" : formatCurrency(liveInstrument.price, { currency: liveInstrument.quoteCurrency, maximumFractionDigits: instrument.symbol === "EURUSD" ? 4 : 2 })}
              </strong>
              <span className={liveInstrument.changePercent >= 0 ? "instrument-details-change positive" : "instrument-details-change negative"}>
                {isPublicProvider && !selectedSnapshot && !matchingStreamQuote ? "—" : formatPercent(liveInstrument.changePercent) + " today"}
              </span>
              <div className="instrument-detail-grid">
                <div><span>24h Volume</span><strong>{liveInstrument.volume24h > 0 ? formatCurrency(liveInstrument.volume24h, { currency: liveInstrument.volumeCurrency, maximumFractionDigits: 0 }) : "—"}</strong></div>
                <div><span>Market cap</span><strong>{liveInstrument.marketCap > 0 ? formatCurrency(liveInstrument.marketCap, { currency: liveInstrument.quoteCurrency, maximumFractionDigits: 0 }) : "—"}</strong></div>
              </div>
              {isPublicProvider ? (
                <span className="watchlist-data-source-note">
                  {matchingStreamQuote
                    ? `${instrument.productType === "spot" || instrument.productType === "perpetual" ? "Live exchange stream" : "Live broker stream"} · Quote ${liveInstrument.quoteCurrency}`
                    : selectedSnapshot
                    ? `Public ${liveInstrument.productType} data · Quote ${liveInstrument.quoteCurrency} · Volume ${liveInstrument.volumeCurrency}`
                    : `Awaiting ${selectedProvider.displayName} · No live snapshot for this instrument`}
                </span>
              ) : <span className="watchlist-data-source-note">Atlas Demo data</span>}
              {hasExchangeStream ? (
                <div className="watchlist-stream-venues" aria-label="Realtime exchange quotes">
                  <strong>REALTIME EXCHANGES</strong>
                  {(instrument.productType === "spot"
                    ? ["binance-spot", "bybit-spot", "okx-spot", "bingx-spot"] as const
                    : ["binance-usdm-futures", "bybit-linear", "okx-swap", "bingx-swap"] as const)
                    .map((id) => {
                      const venueQuote = streamQuotes.find((item) => item.providerId === id);
                      const venueStatus = providerStatuses[id] ?? "connecting";
                      const venueName = getMarketDataProviderOption(id).displayName;
                      return (
                        <div key={id}>
                          <span>{venueName}</span>
                          <b>{venueQuote ? formatCurrency(venueQuote.price, { currency: instrument.quoteCurrency, maximumFractionDigits: venueQuote.price >= 1 ? 2 : 8 }) : venueStatus === "reconnecting" ? "RECONNECTING" : "CONNECTING"}</b>
                          <i className={venueQuote ? "live" : "pending"}>{venueQuote ? "LIVE" : venueStatus.toUpperCase()}</i>
                        </div>
                      );
                    })}
                </div>
              ) : null}
              <MarketReferenceLinks instrument={instrument} />
            </div>
          );
        })}
      </div>
    </section>
  );
}
