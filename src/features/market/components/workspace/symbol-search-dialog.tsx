"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Button, Chip, InputGroup, Modal, useOverlayState } from "@heroui/react";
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
  const selectedInstrument = useDashboardStore((state) => state.selectedInstrument);
  const providerId = useDashboardStore((state) => state.providerId);
  const [query, setQuery] = useState(() =>
    `${selectedInstrument.exchange ?? providerId.toUpperCase()}:${selectedInstrument.ticker}`,
  );
  const [category, setCategory] = useState("ALL");
  const [results, setResults] = useState<SymbolSearchResult[]>([]);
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
      try {
        const response = await fetch(`/api/market/symbols?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error("Symbol directory request failed");
        if (typeof payload !== "object" || payload === null) throw new Error("Invalid symbol directory response");
        const candidate = payload as { results?: unknown; nextOffset?: unknown };
        setResults(Array.isArray(candidate.results) ? candidate.results as SymbolSearchResult[] : []);
        setNextOffset(typeof candidate.nextOffset === "number" ? candidate.nextOffset : null);
      } catch (error: unknown) {
        if (error instanceof Error && error.name === "AbortError") return;
        setResults([]);
        setNextOffset(null);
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
      <Modal.Backdrop className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/60 px-4 pb-6 pt-[clamp(28px,10vh,110px)] backdrop-blur-[2px]" isDismissable>
        <Modal.Container className="symbol-dialog-container mx-auto" placement="top" scroll="inside">
          <Modal.Dialog className="symbol-dialog flex w-full max-h-[min(76vh,760px)] flex-col overflow-hidden rounded-[20px] border border-[#3a3f4b] bg-[#1e222d] text-[#e5e8ef] shadow-[0_18px_60px_rgba(0,0,0,.48)] light:border-[#d0d5dd] light:bg-white light:text-[#344054] light:shadow-[0_18px_60px_rgba(16,24,40,.2)]" aria-label="Search Symbol">
            <Modal.Body className="flex min-h-0 flex-1 flex-col overflow-hidden p-0">
              <InputGroup
                aria-label="Search symbol or exchange"
                variant="secondary"
                className="mx-[13px] my-[10px] h-[42px] w-auto shrink-0 rounded-[11px] border-[#424957] bg-[#131722] text-[#858b98] shadow-none focus-within:border-[#424957] focus-within:ring-0 focus-within:outline-none light:border-[#d0d5dd] light:bg-white light:text-[#667085] light:focus-within:border-[#d0d5dd]"
              >
                <InputGroup.Prefix className="border-0 px-[10px] text-[#858b98] light:text-[#667085]">
                  <Search size={16} aria-hidden="true" />
                </InputGroup.Prefix>
                <InputGroup.Input
                  ref={inputRef}
                  autoFocus
                  aria-label="Search symbol or exchange"
                  value={query}
                  onChange={(event) => setQuery(event.currentTarget.value.toLocaleUpperCase())}
                  placeholder="EXCHANGE:SYMBOL · e.g. BINGX:BTCUSDT.P"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  className="h-full min-w-0 rounded-none px-0 text-[11px] text-[#e2e5ec] placeholder:text-[#707684] light:text-[#1d2939] light:placeholder:text-[#98a2b3]"
                />
                <InputGroup.Suffix className="border-0 px-[10px]">
                  <kbd>ESC</kbd>
                </InputGroup.Suffix>
              </InputGroup>
              <nav className="flex min-h-[38px] shrink-0 items-center gap-[5px] overflow-x-auto overflow-y-hidden border-b border-[#303744] px-[13px] pb-[9px] [scrollbar-width:thin] light:border-[#e4e7ec]" aria-label="Filter symbol categories">
                {categories.map((item) => (
                  <Button
                    type="button"
                    key={item}
                    size="sm"
                    variant={category === item ? "secondary" : "ghost"}
                    className={`h-[25px] min-h-[25px] shrink-0 rounded-full border px-2 text-[9px] ${category === item ? "border-[#8db1ff] bg-[#e8eef8] text-[#1849a9]" : "border-[#3a4250] bg-[#252a36] text-[#b5b9c3] hover:bg-[#343a48] hover:text-[#f1f3f8] light:border-[#e4e7ec] light:bg-[#f9fafb] light:text-[#475467] light:hover:bg-[#eef2f6] light:hover:text-[#1d2939]"}`}
                    aria-pressed={category === item}
                    onPress={() => setCategory(item)}
                  >
                    <Chip size="sm" variant="soft" color={category === item ? "accent" : "default"}>
                      {item === "ALL" ? "Todos" : item === "SPOT" ? "Spot" : item === "FUTURES" ? "Futuros" : item === "CRYPTO" ? "Cripto" : item === "STOCKS" ? "Acciones" : item === "ETFS" ? "ETFs" : item === "INDICES" ? "Índices" : item === "COMMODITIES" ? "Materias primas" : item === "FUNDS" ? "Fondos" : item === "BONDS" ? "Renta fija" : item === "CFDS" ? "CFDs" : "Otros"}
                    </Chip>
                  </Button>
                ))}
              </nav>
              <div className="min-h-[23px] shrink-0 px-[15px] pb-[6px] pt-2 text-[8px] font-bold tracking-[.1em] text-[#828896] light:text-[#667085]">
                SYMBOLS · {filteredResults.length}{loading ? " · UPDATING" : ""} · PROVIDER DIRECTORIES
              </div>
              <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-[7px] pb-[7px] [scrollbar-gutter:stable]" role="listbox" aria-label="Symbol search results">
                {filteredResults.map((result) => {
                  const canSelect = marketInstrument(result) !== null;
                  return (
                    <button
                      type="button"
                      role="option"
                      aria-selected="false"
                      aria-disabled={!canSelect}
                      className={`grid min-h-12 w-full grid-cols-[27px_minmax(0,1fr)_75px_55px] items-center gap-2.5 rounded px-[9px] py-[5px] text-left hover:bg-[#2a2e39] focus-visible:bg-[#2a2e39] light:hover:bg-[#f2f4f7] light:focus-visible:bg-[#f2f4f7] disabled:cursor-not-allowed disabled:opacity-55 ${canSelect ? "cursor-pointer" : "cursor-not-allowed"}` }
                      key={result.id}
                      onClick={() => selectResult(result)}
                      disabled={!canSelect}
                      title={result.feedLabel === "EOD" || result.feedLabel === "PERIODIC" ? "Load periodic market data" : result.feedLabel === "DELAYED" ? "Load delayed market data" : canSelect ? "Load live market data" : "Discovered in the public catalogue; live chart feed is not connected yet"}
                    >
                      <span className={`grid size-[25px] place-items-center rounded-full text-[10px] font-bold ${result.category === "Equity" ? "bg-[#3a3b43] text-[#e1e2e8] light:bg-[#eef2f6] light:text-[#475467]" : result.category === "Forex" ? "bg-[#433448] text-[#e6d3f5] light:bg-[#f4ebff] light:text-[#6941c6]" : "bg-[#293d5f] text-[#c4d9ff] light:bg-[#e8eef8] light:text-[#1849a9]"}`} aria-hidden="true">{result.baseAsset.slice(0, 1)}</span>
                      <span className="flex min-w-0 flex-col gap-[3px]">
                        <strong className="text-[10px] text-[#e2e5ec] light:text-[#1d2939]">{result.ticker}</strong>
                        <small className="overflow-hidden text-ellipsis whitespace-nowrap text-[9px] text-[#8b909d] light:text-[#667085]">{result.name} · {PRODUCT_LABELS[result.productType]}</small>
                      </span>
                      <span className="text-[9px] text-[#a4a9b4] light:text-[#667085]">{result.exchange || result.marketRegion || result.providerId.toUpperCase()}</span>
                      <span className="text-right text-[8px] text-[#757b89]">
                        {result.feedLabel ?? (canSelect ? "LIVE" : "CATALOG")}
                      </span>
                    </button>
                  );
                })}
                {!loading && filteredResults.length === 0
                  ? <div className="p-[25px] text-center text-[11px] text-[#9ca1ad] light:text-[#667085]">No symbols match this search. Check the exchange prefix or try another ticker.</div>
                  : null}
                {loading && filteredResults.length === 0
                  ? <div className="p-[25px] text-center text-[11px] text-[#9ca1ad] light:text-[#667085]">Searching public exchange directories…</div>
                  : null}
                {nextOffset !== null ? (
                  <Button type="button" className="text-[#8db1ff] light:text-[#1849a9]" variant="ghost" onPress={loadMore} isDisabled={loadingMore}>
                    {loadingMore ? "Loading…" : "Load more symbols"}
                  </Button>
                ) : null}
              </div>
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal.Root>
  );
}
