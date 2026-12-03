"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Activity,
  AlignJustify,
  Bell,
  ChevronDown,
  CircleHelp,
  Clock3,
  Database,
  LineChart,
  Maximize2,
  MoreHorizontal,
  Search,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Moon,
  SquareStack,
  Star,
} from "lucide-react";
import { useDashboardStore } from "@/store/dashboard-store";
import { MARKET_SYMBOLS, TIMEFRAMES, isBinanceSupportedSymbol, type MarketProductType } from "@/features/market/domain/market.types";
import { MARKET_DATA_PROVIDER_OPTIONS, getMarketDataProviderOption, isMarketDataProviderId } from "@/features/market/domain/market-data-provider";
import { useMarketData } from "@/features/market/hooks/use-market-data";
import { useMarketStream } from "@/features/market/hooks/use-market-stream";
import { applyMarketStreamQuote } from "@/features/market/domain/market-stream.types";
import { formatCurrency, formatPercent } from "@/shared/lib/formatters";
import { CandlestickChart, type ChartMode } from "@/features/market/components/candlestick-chart";
import { BottomPanel } from "./bottom-panel";
import { DrawingToolbar, type DrawingTool } from "./drawing-toolbar";
import { MarketWatchlist } from "./market-watchlist";
import { SymbolSearchDialog } from "./symbol-search-dialog";
import { ChartSettingsDialog } from "./chart-settings-dialog";
import { PriceScaleContextMenu } from "./price-scale-context-menu";
import { useChartSettings } from "@/features/market/hooks/use-chart-settings";
import type { ChartSettingsCategory } from "@/features/market/domain/chart-settings/chart-settings.types";

type AppTheme = "dark" | "light";

function subscribeToTheme(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("atlas-theme-change", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("atlas-theme-change", onChange);
  };
}

function getThemeSnapshot(): AppTheme {
  return window.localStorage.getItem("atlas.theme") === "light" ? "light" : "dark";
}

function getServerThemeSnapshot(): AppTheme {
  return "dark";
}

type ChartRange = "1D" | "5D" | "1M" | "3M" | "6M" | "YTD" | "1Y" | "5Y" | "All";

const CHART_RANGES: Array<{ id: ChartRange; bars: number }> = [
  { id: "1D", bars: 24 },
  { id: "5D", bars: 40 },
  { id: "1M", bars: 80 },
  { id: "3M", bars: 120 },
  { id: "6M", bars: 144 },
  { id: "YTD", bars: 160 },
  { id: "1Y", bars: 160 },
  { id: "5Y", bars: 160 },
  { id: "All", bars: 160 },
];

const PRODUCT_TYPE_LABELS: Record<MarketProductType, string> = {
  spot: "Spot",
  perpetual: "Perpetual",
  future: "Futures",
  option: "Options",
  equity: "Equity",
  etf: "ETF",
  cfd: "CFD",
  forex: "FX",
  index: "Index",
  commodity: "Commodity",
  "mutual-fund": "Mutual fund",
  "fixed-income": "Fixed income",
  other: "Other",
};


function formatChartPrice(value: number | undefined, precision: "auto" | number): string {
  if (value === undefined) return "—";
  return value.toLocaleString("en-US", precision === "auto"
    ? undefined
    : { minimumFractionDigits: precision, maximumFractionDigits: precision });
}

const TOOL_LABELS: Record<DrawingTool, string> = {
  cursor: "Cursor",
  crosshair: "Crosshair",
  trendline: "Trend line",
  horizontal: "Horizontal line",
  fib: "Fibonacci retracement",
  brush: "Brush",
  text: "Text note",
  measure: "Measure",
  magnet: "Magnet mode",
  hide: "Hide drawings",
  delete: "Remove drawings",
};

export function TradingWorkspace() {
  const selectedSymbol = useDashboardStore((state) => state.selectedSymbol);
  const instrument = useDashboardStore((state) => state.selectedInstrument);
  const timeframe = useDashboardStore((state) => state.timeframe);
  const providerId = useDashboardStore((state) => state.providerId);
  const setTimeframe = useDashboardStore((state) => state.setTimeframe);
  const setProviderId = useDashboardStore((state) => state.setProviderId);
  const { data, error, isLoading } = useMarketData();
  const { quote, status: streamStatus } = useMarketStream();
  const chartSettings = useChartSettings();
  const chartSettingsButtonRef = useRef<HTMLButtonElement>(null);

  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, getServerThemeSnapshot);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);
  const [activeTool, setActiveTool] = useState<DrawingTool>("cursor");
  const [chartMode, setChartMode] = useState<ChartMode>("candles");
  const [chartRange, setChartRange] = useState<ChartRange>("All");
  const [showVolume, setShowVolume] = useState(true);
  const [showSma, setShowSma] = useState(false);
  const [indicatorMenuOpen, setIndicatorMenuOpen] = useState(false);
  const [activeRightPanel, setActiveRightPanel] = useState<"watchlist" | "details">("watchlist");
  const [notification, setNotification] = useState("All systems operational");
  const [chartSettingsInitialCategory, setChartSettingsInitialCategory] = useState<ChartSettingsCategory>("canvas");
  const [priceScaleMenuPosition, setPriceScaleMenuPosition] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      const target = event.target;
      const isTyping = target instanceof HTMLElement &&
        (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

      if ((event.key === "/" || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k")) && !isTyping) {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        setIndicatorMenuOpen(false);
      }
    };

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const marketSnapshot = data?.symbol === selectedSymbol && data.providerId === providerId && data.productType === instrument.productType &&
    (!(instrument.productType === "equity" || instrument.productType === "etf" || instrument.productType === "commodity") || data.exchange === instrument.exchange && data.marketRegion === instrument.marketRegion) &&
    (instrument.productType !== "cfd" || data.exchange === instrument.exchange && data.providerSymbol === instrument.providerSymbol)
    ? data : undefined;
  const liveCandle = useMemo(() => marketSnapshot && quote
    ? applyMarketStreamQuote(marketSnapshot.candles, quote, timeframe)
    : null, [marketSnapshot, quote, timeframe]);
  const positive = (marketSnapshot?.changePercent ?? instrument.changePercent) >= 0;
  const activePrice = quote?.price ?? marketSnapshot?.price ?? instrument.price;
  const displayTicker = marketSnapshot?.ticker ?? instrument.ticker;
  const displayName = marketSnapshot?.name ?? instrument.name;
  const quoteCurrency = marketSnapshot?.quoteCurrency ?? instrument.quoteCurrency;
  const latestCandle = liveCandle ?? marketSnapshot?.candles.at(-1);
  const indicatorSma20 = useMemo(() => {
    const candles = marketSnapshot?.candles ?? [];
    const values = [...candles];
    if (liveCandle) {
      if (values.at(-1)?.time === liveCandle.time) values[values.length - 1] = liveCandle;
      else values.push(liveCandle);
    }
    const closes = values.slice(-20);
    return closes.length === 20 ? closes.reduce((sum, candle) => sum + candle.close, 0) / 20 : undefined;
  }, [marketSnapshot, liveCandle]);
  const isCryptoAvailable = isBinanceSupportedSymbol(selectedSymbol);
  const isTwelveDataAvailable = (instrument.productType === "equity" || instrument.productType === "etf" || instrument.productType === "commodity") && providerId === "twelve-data";
  const isAlphaVantageAvailable = (instrument.productType === "equity" || instrument.productType === "etf") && providerId === "alpha-vantage";
  const isCapitalComAvailable = instrument.productType === "cfd" && providerId === "capital-com";
  const isOandaAvailable = instrument.productType === "cfd" && providerId === "oanda-v20";
  const isExchangeStreamAvailable = instrument.productType === "spot"
    ? ["binance-spot", "bybit-spot", "okx-spot", "bingx-spot"].includes(providerId)
    : instrument.productType === "perpetual"
      ? ["binance-usdm-futures", "bybit-linear", "okx-swap", "bingx-swap"].includes(providerId)
      : false;
  const isMockAvailable = MARKET_SYMBOLS.some((symbol) => symbol === selectedSymbol);
  const selectedProvider = getMarketDataProviderOption(providerId);
  const selectedProviderOption = MARKET_DATA_PROVIDER_OPTIONS.find((option) => option.id === providerId);
  const supportedTimeframes: readonly (typeof TIMEFRAMES)[number][] = selectedProviderOption && "supportedTimeframes" in selectedProviderOption
    ? selectedProviderOption.supportedTimeframes
    : TIMEFRAMES;
  const isPublicProvider = providerId !== "mock";

  return (
    <main className="trading-terminal" data-theme={theme}>
      <header className="terminal-topbar">
        <Link className="terminal-brand" href="/" aria-label="Atlas terminal home">
          <span className="terminal-brand-mark">A</span>
          <span>ATLAS</span>
        </Link>
        <span className="terminal-topbar-divider" aria-hidden="true" />
        <button type="button" className="terminal-symbol-picker" onClick={() => setSearchOpen(true)}>
          <span className="terminal-symbol-avatar">{instrument.ticker.slice(0, 1)}</span>
          <span className="terminal-symbol-copy">
            <strong>{instrument.ticker}</strong>
            <small>{PRODUCT_TYPE_LABELS[instrument.productType].toUpperCase()} · {instrument.category.toUpperCase()}{instrument.marketRegion ? " · " + instrument.marketRegion.toUpperCase() : ""}</small>
          </span>
          <ChevronDown size={13} />
        </button>
        <button type="button" className="terminal-search-shortcut" onClick={() => setSearchOpen(true)}>
          <Search size={14} />
          <span>Search Symbol</span>
          <kbd>/</kbd>
        </button>
        <span className="terminal-topbar-divider hide-compact" aria-hidden="true" />
        <nav className="terminal-timeframes" aria-label="Chart timeframe">
          {TIMEFRAMES.map((item) => (
            <button
              type="button"
              key={item}
              className={timeframe === item ? "terminal-timeframe active" : "terminal-timeframe"}
              aria-pressed={timeframe === item}
              disabled={!supportedTimeframes.includes(item)}
              onClick={() => setTimeframe(item)}
            >
              {item}
            </button>
          ))}
          <button type="button" className="terminal-timeframe-more" aria-label="More timeframes"><ChevronDown size={13} /></button>
        </nav>
        <div className="terminal-topbar-spacer" />
        <div className="terminal-main-actions">
          <button
            type="button"
            className="terminal-toolbar-button"
            onClick={() => setChartMode((mode) => mode === "candles" ? "line" : "candles")}
            title={chartMode === "candles" ? "Switch to line chart" : "Switch to candlestick chart"}
          >
            <LineChart size={15} /><span>{chartMode === "candles" ? "Candles" : "Line"}</span><ChevronDown size={12} />
          </button>
          <div className="terminal-menu-anchor">
            <button
              type="button"
              className={indicatorMenuOpen ? "terminal-toolbar-button active" : "terminal-toolbar-button"}
              onClick={() => setIndicatorMenuOpen((open) => !open)}
              aria-expanded={indicatorMenuOpen}
            >
              <Activity size={15} /><span>Indicators</span>
            </button>
            {indicatorMenuOpen ? (
              <div className="terminal-indicator-menu">
                <strong>Chart indicators</strong>
                <label><input type="checkbox" checked={showVolume} onChange={(event) => setShowVolume(event.target.checked)} /> Volume</label>
                <label><input type="checkbox" checked={showSma} onChange={(event) => setShowSma(event.target.checked)} /> Moving average · SMA 20</label>
                <small>Changes are applied directly to the chart.</small>
              </div>
            ) : null}
          </div>
          <label className="terminal-provider-picker">
            <Database size={14} aria-hidden="true" />
            <span className="sr-only">Market data provider</span>
            <select
              aria-label="Market data provider"
              value={providerId}
              onChange={(event) => {
                const nextProviderId = event.currentTarget.value;
                if (isMarketDataProviderId(nextProviderId)) setProviderId(nextProviderId);
              }}
            >
              {MARKET_DATA_PROVIDER_OPTIONS.map((option) => (
                <option key={option.id} value={option.id} disabled={option.id === "mock"
                  ? !isMockAvailable
                  : option.id === "twelve-data"
                    ? !isTwelveDataAvailable
                    : option.id === "alpha-vantage"
                      ? !isAlphaVantageAvailable
                      : option.id === "capital-com"
                        ? !isCapitalComAvailable
                        : option.id === "oanda-v20"
                          ? !isOandaAvailable
                          : !isCryptoAvailable}>
                  {option.displayName}
                </option>
              ))}
            </select>
          </label>
          <Link className="terminal-toolbar-button provider-shortcut" href="/providers">
            <span>Providers</span><ChevronDown size={12} />
          </Link>
          <button
            type="button"
            className="terminal-icon-button"
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            aria-pressed={theme === "light"}
            onClick={() => { window.localStorage.setItem("atlas.theme", theme === "dark" ? "light" : "dark"); window.dispatchEvent(new Event("atlas-theme-change")); }}
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button ref={chartSettingsButtonRef} type="button" className="terminal-icon-button" aria-label="Chart settings" title="Chart settings" onClick={() => { setPriceScaleMenuPosition(null); setChartSettingsInitialCategory("canvas"); chartSettings.open(); }}><Settings2 size={16} /></button>
          <button type="button" className="terminal-icon-button" aria-label="Notifications" title="Notifications"><Bell size={16} /></button>
        </div>
      </header>

      <div className="terminal-subbar">
        <div className="subbar-symbol-info">
          <strong>{displayName}</strong>
          <span>{displayTicker}</span>
          <span className="subbar-exchange">{selectedProvider.displayName.toUpperCase()}</span>
          {isPublicProvider && marketSnapshot ? <span className="subbar-quote-currency">QUOTE: {quoteCurrency}</span> : null}
        </div>
        <span className="subbar-separator" />
        <span className="subbar-live"><span /> {isPublicProvider ? (isExchangeStreamAvailable || isCapitalComAvailable || isOandaAvailable ? streamStatus === "live" ? "LIVE STREAM" : marketSnapshot ? "PUBLIC MARKET DATA" : streamStatus === "error" ? "STREAM UNAVAILABLE" : "CONNECTING LIVE FEED" : marketSnapshot ? "PUBLIC MARKET DATA" : `CONNECTING ${selectedProvider.displayName.toUpperCase()}`) : "SIMULATED DATA"}</span>
        <div className="subbar-spacer" />
        <button className="subbar-action" type="button" onClick={() => setNotification("Alert builder is part of the next analysis module.")}><Bell size={13} /> Alert</button>
        <button className="subbar-action" type="button" onClick={() => setNotification("Snapshot export will be enabled with workspace persistence.")}><Maximize2 size={13} /> Snapshot</button>
        <button className="subbar-icon" type="button" aria-label="More chart actions"><MoreHorizontal size={17} /></button>
      </div>

      <div className="terminal-workspace">
        <DrawingToolbar activeTool={activeTool} onSelect={(tool) => {
          setActiveTool(tool);
          setNotification(tool === "cursor" ? "Cursor selected" : `${TOOL_LABELS[tool]} selected · drawing interaction is next`);
        }} />

        <section className="terminal-chart-column" aria-label="Chart workspace">
          <div className="terminal-chart-head">
            {chartSettings.settings.statusLine.showSymbol ? (
              <div className="terminal-chart-instrument">
                <span className={`terminal-chart-coin ${instrument.category.toLowerCase()}`}>{instrument.ticker.slice(0, 1)}</span>
                <div>
                  <strong>{displayTicker}</strong>
                  <small>{displayName} · {PRODUCT_TYPE_LABELS[marketSnapshot?.productType ?? instrument.productType]}</small>
                  {chartSettings.settings.statusLine.showTimeframe ? <small className="terminal-status-timeframe">{timeframe}</small> : null}
                </div>
                <button className="terminal-favorite" type="button" aria-label="Add to favorites"><Star size={15} /></button>
              </div>
            ) : chartSettings.settings.statusLine.showTimeframe ? <span className="terminal-status-timeframe">{timeframe}</span> : null}
            <div className="terminal-price-summary">
              <strong>{marketSnapshot || quote || !isPublicProvider ? formatCurrency(activePrice, { currency: quoteCurrency, maximumFractionDigits: chartSettings.settings.symbol.precision === "auto" ? selectedSymbol === "EURUSD" ? 4 : 2 : chartSettings.settings.symbol.precision }) : "—"}</strong>
              {chartSettings.settings.statusLine.showChange ? <span className={positive ? "positive" : "negative"}>{marketSnapshot || !isPublicProvider ? formatPercent(marketSnapshot?.changePercent ?? instrument.changePercent) : "—"}</span> : null}
            </div>
            {chartSettings.settings.statusLine.showOhlc ? (
              <div className="terminal-ohlc">
                <span>O <b>{formatChartPrice(latestCandle?.open, chartSettings.settings.symbol.precision)}</b></span>
                <span>H <b>{formatChartPrice(latestCandle?.high, chartSettings.settings.symbol.precision)}</b></span>
                <span>L <b>{formatChartPrice(latestCandle?.low, chartSettings.settings.symbol.precision)}</b></span>
                <span>C <b>{formatChartPrice(latestCandle?.close, chartSettings.settings.symbol.precision)}</b></span>
              </div>
            ) : null}
            {chartSettings.settings.statusLine.showVolume ? (
              <div className="terminal-status-metric"><small>VOL 24H</small><b>{formatCurrency(marketSnapshot?.volume24h ?? instrument.volume24h, { currency: marketSnapshot?.volumeCurrency ?? instrument.volumeCurrency, maximumFractionDigits: 0 })}</b></div>
            ) : null}
            {chartSettings.settings.statusLine.showIndicatorValues && showSma ? (
              <div className="terminal-status-metric"><small>SMA 20</small><b>{formatChartPrice(indicatorSma20, chartSettings.settings.symbol.precision)}</b></div>
            ) : null}
          </div>

          <div className="terminal-chart-stage">
            {error ? (
              <div className="terminal-chart-state error" role="alert">
                <strong>Market data unavailable</strong><span>{error.message}</span>
              </div>
            ) : isLoading && !marketSnapshot ? (
              <div className="terminal-chart-state" role="status">Loading market data…</div>
            ) : marketSnapshot ? (
              <CandlestickChart
                candles={marketSnapshot.candles}
                liveCandle={liveCandle}
                symbol={displayTicker}
                mode={chartMode}
                showSma={showSma}
                showVolume={showVolume}
                visibleBars={CHART_RANGES.find((item) => item.id === chartRange)?.bars}
                settings={chartSettings.settings}
                theme={theme}
                onPriceScaleContextMenu={(position) => {
                  const menuWidth = 250;
                  const menuHeight = 470;
                  setPriceScaleMenuPosition({
                    x: Math.max(8, Math.min(position.x, window.innerWidth - menuWidth - 8)),
                    y: Math.max(8, Math.min(position.y, window.innerHeight - menuHeight - 8)),
                  });
                }}
              />
            ) : null}
            {chartSettings.settings.canvas.watermark.visible && chartSettings.settings.canvas.watermark.mode === "atlas" ? (
              <div
                className="chart-provider-watermark"
                style={{ color: chartSettings.settings.canvas.watermark.color, opacity: chartSettings.settings.canvas.watermark.opacity }}
              >
                ATLAS <span>·</span> {isPublicProvider ? selectedProvider.displayName.toUpperCase() : "SIMULATED FEED"}
              </div>
            ) : null}
          </div>

          <div className="terminal-chart-bottomline">
            <div className="chart-range-presets">
              <span>Range</span>
              {CHART_RANGES.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={chartRange === item.id ? "active" : ""}
                  aria-pressed={chartRange === item.id}
                  onClick={() => setChartRange(item.id)}
                >
                  {item.id}
                </button>
              ))}
            </div>
            <div className="chart-timezone"><Clock3 size={12} /> {chartSettings.settings.symbol.timeZone}</div>
          </div>
          <BottomPanel />
        </section>

        <aside className="terminal-right-dock" aria-label="Market side panel">
          <div className="terminal-right-rail">
            <button type="button" className={activeRightPanel === "watchlist" ? "right-rail-button active" : "right-rail-button"} aria-label="Watchlist and symbol details" onClick={() => setActiveRightPanel("watchlist")}><AlignJustify size={17} /></button>
            <button type="button" className={activeRightPanel === "details" ? "right-rail-button active" : "right-rail-button"} aria-label="Market details" onClick={() => setActiveRightPanel("details")}><SquareStack size={17} /></button>
            <Link className="right-rail-button" href="/providers" aria-label="Provider catalogue"><Database size={17} /></Link>
            <button type="button" className="right-rail-button" aria-label="Help and keyboard shortcuts" onClick={() => setNotification("Keyboard shortcuts: / opens market search · Shift+F10 opens the price-scale menu when the chart is focused · Esc closes dialogs.")}><CircleHelp size={17} /></button>
            <div className="right-rail-spacer" />
            <button type="button" className="right-rail-button" aria-label="Workspace settings" onClick={() => setNotification("Workspace settings are coming in a later iteration.")}><SlidersHorizontal size={17} /></button>
          </div>
          <div className="terminal-right-panel">
            {activeRightPanel === "watchlist" ? (
              <MarketWatchlist />
            ) : (
              <div className="terminal-details-empty">
                <Sparkles size={20} />
                <strong>Market details</strong>
                <span>Fundamentals, news, and instrument metadata will appear here when the selected provider supports them.</span>
                <Link href="/providers">Explore compatible providers</Link>
              </div>
            )}
          </div>
        </aside>
      </div>

      <footer className="terminal-statusbar">
        <span><span className="terminal-status-dot" /> {notification}</span>
        <span className="terminal-status-right"><span>ATLAS TERMINAL</span><span>{isPublicProvider ? `${selectedProvider.displayName.toUpperCase()} ${(isExchangeStreamAvailable || isCapitalComAvailable || isOandaAvailable) && streamStatus === "live" ? "STREAM" : "DATA"}` : "SIMULATED DATA"}</span><span>{chartSettings.settings.symbol.timeZone}</span></span>
      </footer>

      {searchOpen ? <SymbolSearchDialog onClose={() => setSearchOpen(false)} /> : null}
      {priceScaleMenuPosition && !chartSettings.draft ? (
        <PriceScaleContextMenu
          settings={chartSettings.settings}
          position={priceScaleMenuPosition}
          submenuSide={priceScaleMenuPosition.x > window.innerWidth - 450 ? "left" : "right"}
          onUpdate={chartSettings.updateApplied}
          onClose={() => setPriceScaleMenuPosition(null)}
          onOpenSettings={() => {
            setPriceScaleMenuPosition(null);
            setChartSettingsInitialCategory("scales");
            chartSettings.open();
          }}
        />
      ) : null}
      {chartSettings.draft ? (
        <ChartSettingsDialog
          draft={chartSettings.draft}
          persistenceWarning={chartSettings.persistenceWarning}
          initialCategory={chartSettingsInitialCategory}
          onChange={chartSettings.updateDraft}
          onApply={() => {
            chartSettings.apply();
            chartSettingsButtonRef.current?.focus();
          }}
          onCancel={() => {
            chartSettings.cancel();
            chartSettingsButtonRef.current?.focus();
          }}
        />
      ) : null}
    </main>
  );
}
