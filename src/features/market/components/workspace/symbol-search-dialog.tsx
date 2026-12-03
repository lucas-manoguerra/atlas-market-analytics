"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { Button, Chip, Input, Modal, useOverlayState } from "@heroui/react";
import type { MarketInstrument, MarketProductType } from "@/features/market/domain/market.types";
import { isMarketDataProviderId } from "@/features/market/domain/market-data-provider";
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
  category: "Crypto" | "Equity" | "Forex" | "CFD" | "Index" | "Commodity" | "Fund" | "Fixed Income" | "Other";
  marketRegion?: string;
  feedLabel?: "LIVE" | "EOD" | "PERIODIC" | "DELAYED" | "CATALOG";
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
  index: "INDEX",
  commodity: "COMMODITY",
  "mutual-fund": "MUTUAL FUND",
  "fixed-income": "FIXED INCOME",
  other: "OTHER",
};

function marketInstrument(result: SymbolSearchResult): MarketInstrument | null {
  if (!result.feedAvailable || !isMarketDataProviderId(result.providerId)) return null;
  const canonicalSymbol = result.quoteAsset === "USDT"
    ? result.baseAsset === "BTC" ? "BTCUSD"
      : result.baseAsset === "ETH" ? "ETHUSD"
        : result.baseAsset === "SOL" ? "SOLUSD"
          : null
    : null;
  return {
    symbol: canonicalSymbol ?? result.providerSymbol,
    ticker: result.ticker,
    name: result.name,
    category: result.category ?? (result.productType === "forex" ? "Forex" : result.productType === "equity" || result.productType === "etf" ? "Equity" : "Crypto"),
    productType: result.productType,
    quoteCurrency: result.quoteAsset,
    volumeCurrency: result.quoteAsset,
    price: 0,
    changePercent: 0,
    volume24h: 0,
    marketCap: 0,
    exchange: result.exchange || undefined,
    providerSymbol: result.providerSymbol,
    baseAsset: result.baseAsset,
    quoteAsset: result.quoteAsset,
    marketRegion: result.marketRegion,
  };
}

export function SymbolSearchDialog({ onClose }: SymbolSearchDialogProps) {
  const modalState = useOverlayState({
    isOpen: true,
    onOpenChange: (isOpen) => { if (!isOpen) onClose(); },
  });
  const [query, setQuery] = useState("BTC");
  const [category, setCategory] = useState("ALL");
  const [results, setResults] = useState<SymbolSearchResult[]>([]);
  const [unavailableProviders, setUnavailableProviders] = useState<string[]>([]);
  const [unconfiguredProviders, setUnconfiguredProviders] = useState<string[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const setSelectedInstrument = useDashboardStore((state) => state.setSelectedInstrument);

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
      setUnconfiguredProviders([]);
      try {
        const response = await fetch(`/api/market/symbols?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error("Symbol directory request failed");
        if (typeof payload !== "object" || payload === null) throw new Error("Invalid symbol directory response");
        const candidate = payload as { results?: unknown; unavailableProviders?: unknown; unconfiguredProviders?: unknown; nextOffset?: unknown };
        setResults(Array.isArray(candidate.results) ? candidate.results as SymbolSearchResult[] : []);
        setNextOffset(typeof candidate.nextOffset === "number" ? candidate.nextOffset : null);
        setUnconfiguredProviders(Array.isArray(candidate.unconfiguredProviders)
          ? candidate.unconfiguredProviders.filter((provider): provider is string => typeof provider === "string")
          : []);
        setUnavailableProviders(Array.isArray(candidate.unavailableProviders)
          ? candidate.unavailableProviders.filter((provider): provider is string => typeof provider === "string")
          : []);
      } catch (error: unknown) {
        if (error instanceof Error && error.name === "AbortError") return;
        setResults([]);
        setNextOffset(null);
        setUnavailableProviders([]);
        setUnconfiguredProviders([]);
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
    const instrument = marketInstrument(result);
    if (!instrument || !isMarketDataProviderId(result.providerId)) return;
    setSelectedInstrument(instrument, result.providerId);
    onClose();
  }, [onClose, setSelectedInstrument]);

  const filteredResults = results.filter((result) => {
    const categoryMatches = category === "ALL" ||
      (category === "SPOT" && result.productType === "spot") ||
      (category === "FUTURES" && ["perpetual", "future"].includes(result.productType)) ||
      (category === "CRYPTO" && result.category === "Crypto") ||
      (category === "STOCKS" && result.productType === "equity") ||
      (category === "ETFS" && result.productType === "etf") ||
      (category === "CFDS" && result.productType === "cfd") ||
      (category === "INDICES" && result.productType === "index") ||
      (category === "COMMODITIES" && result.productType === "commodity") ||
      (category === "FUNDS" && result.productType === "mutual-fund") ||
      (category === "BONDS" && result.productType === "fixed-income") ||
      (category === "OTHER" && result.productType === "other");
    return categoryMatches;
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Enter") {
        const firstSelectable = filteredResults.find((result) => marketInstrument(result) !== null);
        if (firstSelectable) selectResult(firstSelectable);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [filteredResults, onClose, selectResult]);

  const categories = ["ALL", "SPOT", "FUTURES", "CRYPTO", "STOCKS", "ETFS", "INDICES", "COMMODITIES", "FUNDS", "BONDS", "CFDS", "OTHER"];

  return (
    <Modal.Root state={modalState}>
      <Modal.Trigger className="symbol-dialog-trigger" aria-hidden="true" tabIndex={-1}><span /></Modal.Trigger>
      <Modal.Backdrop className="symbol-dialog-backdrop" isDismissable>
        <Modal.Container className="symbol-dialog-container" placement="top" scroll="inside">
          <Modal.Dialog className="symbol-dialog" aria-labelledby="symbol-dialog-title">
            <Modal.Header className="symbol-dialog-header">
              <Modal.Heading id="symbol-dialog-title">Search Symbol</Modal.Heading>
              <Button type="button" isIconOnly size="sm" variant="ghost" className="icon-button" onPress={onClose} aria-label="Close symbol search">
                <X size={16} />
              </Button>
            </Modal.Header>
            <Modal.Body className="symbol-dialog-body">
              <label className="symbol-dialog-search">
                <Search size={16} aria-hidden="true" />
                <span className="sr-only">Search symbol or exchange</span>
                <Input
                  ref={inputRef}
                  aria-label="Search symbol or exchange"
                  value={query}
                  onChange={(event) => setQuery(event.currentTarget.value.toLocaleUpperCase())}
                  placeholder="EXCHANGE:SYMBOL · e.g. BINGX:BTCUSDT.P"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  className="symbol-search-input"
                />
                <kbd>ESC</kbd>
              </label>
              <nav className="symbol-dialog-categories" aria-label="Filter symbol categories">
                {categories.map((item) => (
                  <Button
                    type="button"
                    key={item}
                    size="sm"
                    variant={category === item ? "secondary" : "ghost"}
                    className={category === item ? "symbol-category-chip active" : "symbol-category-chip"}
                    aria-pressed={category === item}
                    onPress={() => setCategory(item)}
                  >
                    <Chip size="sm" variant="soft" color={category === item ? "accent" : "default"}>
                      {item === "ALL" ? "Todos" : item === "SPOT" ? "Spot" : item === "FUTURES" ? "Futuros" : item === "CRYPTO" ? "Cripto" : item === "STOCKS" ? "Acciones" : item === "ETFS" ? "ETFs" : item === "INDICES" ? "Índices" : item === "COMMODITIES" ? "Materias primas" : item === "FUNDS" ? "Fondos" : item === "BONDS" ? "Renta fija" : item === "CFDS" ? "CFDs" : "Otros"}
                    </Chip>
                  </Button>
                ))}
              </nav>
              <div className="symbol-dialog-section-label">
                SYMBOLS · {filteredResults.length}{loading ? " · UPDATING" : ""} · PROVIDER DIRECTORIES
              </div>
              <div className="symbol-dialog-results" role="listbox" aria-label="Symbol search results">
                {filteredResults.map((result) => {
                  const canSelect = marketInstrument(result) !== null;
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
                      title={result.feedLabel === "EOD" || result.feedLabel === "PERIODIC" ? "Load periodic market data" : result.feedLabel === "DELAYED" ? "Load delayed market data" : canSelect ? "Load live market data" : "Discovered in the public catalogue; live chart feed is not connected yet"}
                    >
                      <span className="symbol-result-icon crypto" aria-hidden="true">{result.baseAsset.slice(0, 1)}</span>
                      <span className="symbol-result-name">
                        <strong>{result.ticker}</strong>
                        <small>{result.name} · {PRODUCT_LABELS[result.productType]}</small>
                      </span>
                      <span className="symbol-result-market">{result.exchange || result.marketRegion || result.providerId.toUpperCase()}</span>
                      <span className={result.feedLabel === "EOD" || result.feedLabel === "PERIODIC" ? "symbol-result-exchange eod" : result.feedLabel === "DELAYED" ? "symbol-result-exchange delayed" : canSelect ? "symbol-result-exchange live" : "symbol-result-exchange"}>
                        {result.feedLabel ?? (canSelect ? "LIVE" : "CATALOG")}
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
                  <Button type="button" className="symbol-load-more" variant="ghost" onPress={loadMore} isDisabled={loadingMore}>
                    {loadingMore ? "Loading…" : "Load more symbols"}
                  </Button>
                ) : null}
              </div>
            </Modal.Body>
            <Modal.Footer className="symbol-dialog-footer">
              {(unconfiguredProviders.length > 0 || unavailableProviders.length > 0) ? (
                <div className="symbol-dialog-provider-notices">
                  {unconfiguredProviders.length > 0 ? <span>Not enabled: {unconfiguredProviders.join(", ")} · Check provider-specific credentials and usage/licensing settings.</span> : null}
                  {unavailableProviders.length > 0 ? <span>Temporarily unavailable: {unavailableProviders.join(", ")}</span> : null}
                </div>
              ) : null}
              <div className="symbol-dialog-help-footer">Uppercase search · EXCHANGE:SYMBOL filters a provider · LIVE means the chart feed is connected</div>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal.Root>
  );
}
