"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { ChartSettings, ChartSettingsCategory } from "../../domain/chart-settings/chart-settings.types";
import { getChartTimeZones } from "../chart-time-formatters";

const AVAILABLE_TIME_ZONES = getChartTimeZones();

const DEFERRED_CATEGORY_DETAILS = {
  trading: {
    title: "Trading",
    summary: "Atlas currently provides read-only public market data. Broker order entry, position management and paper-trading execution are not implemented.",
    capability: "The Trading Panel tab is a layout scaffold only; no order, account or position state is connected to the chart.",
  },
  alerts: {
    title: "Alerts",
    summary: "An alert-rule engine, trigger evaluation and notification delivery are not implemented yet.",
    capability: "The Alert toolbar action is an informational placeholder. No alert settings can be applied or persisted.",
  },
  events: {
    title: "Events",
    summary: "No earnings, dividends or economic-calendar event feed is connected to the chart.",
    capability: "There are no event markers or event-overlay preferences available to configure.",
  },
} as const;

const CATEGORIES: Array<{ id: ChartSettingsCategory; label: string }> = [
  { id: "symbol", label: "Symbol" },
  { id: "statusLine", label: "Status line" },
  { id: "scales", label: "Scales and lines" },
  { id: "canvas", label: "Canvas" },
  { id: "trading", label: "Trading" },
  { id: "alerts", label: "Alerts" },
  { id: "events", label: "Events" },
];

interface ChartSettingsDialogProps {
  draft: ChartSettings;
  persistenceWarning: string | null;
  onChange: (settings: ChartSettings) => void;
  onApply: () => void;
  onCancel: () => void;
  initialCategory?: ChartSettingsCategory;
}

function updateCanvas(draft: ChartSettings, update: (canvas: ChartSettings["canvas"]) => ChartSettings["canvas"]): ChartSettings {
  return { ...draft, canvas: update(draft.canvas) };
}

export function ChartSettingsDialog({ draft, persistenceWarning, onChange, onApply, onCancel, initialCategory = "canvas" }: ChartSettingsDialogProps) {
  const [activeCategory, setActiveCategory] = useState<ChartSettingsCategory>(initialCategory);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();
  }, []);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
      return;
    }
    if (event.key !== "Tab") return;

    const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  const update = (next: ChartSettings) => onChange(next);
  const canvas = draft.canvas;
  const priceScale = draft.scales.price;
  const timeScale = draft.scales.time;
  const gridSettings = draft.scales.grid;
  const timeZones = [...AVAILABLE_TIME_ZONES];
  if (!timeZones.includes(draft.symbol.timeZone)) timeZones.unshift(draft.symbol.timeZone);

  return (
    <div className="chart-settings-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onCancel();
    }}>
      <div
        ref={dialogRef}
        className="chart-settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="chart-settings-title"
        onKeyDown={handleKeyDown}
      >
        <header className="chart-settings-header">
          <div>
            <span className="chart-settings-eyebrow">ATLAS · CHART PREFERENCES</span>
            <h2 id="chart-settings-title">Chart settings</h2>
          </div>
          <button ref={closeButtonRef} type="button" className="chart-settings-close" aria-label="Close chart settings" onClick={onCancel}>×</button>
        </header>

        <div className="chart-settings-body">
          <nav className="chart-settings-navigation" aria-label="Chart settings categories">
            {CATEGORIES.map((category) => (
              <button
                key={category.id}
                type="button"
                className={activeCategory === category.id ? "active" : ""}
                aria-current={activeCategory === category.id ? "page" : undefined}
                onClick={() => setActiveCategory(category.id)}
              >
                {category.label}
              </button>
            ))}
          </nav>

          <section className="chart-settings-content" aria-label={`${CATEGORIES.find((category) => category.id === activeCategory)?.label ?? "Settings"} settings`}>
            {activeCategory === "statusLine" ? (
              <div className="chart-settings-section">
                <div className="chart-settings-section-heading">
                  <h3>Status line</h3>
                  <p>Choose which instrument and market values appear above the chart. Toolbar search and timeframe controls remain available.</p>
                </div>
                <label className="chart-settings-check"><input type="checkbox" checked={draft.statusLine.showSymbol} onChange={(event) => update({ ...draft, statusLine: { ...draft.statusLine, showSymbol: event.currentTarget.checked } })} /><span>Symbol and instrument name</span></label>
                <label className="chart-settings-check"><input type="checkbox" checked={draft.statusLine.showTimeframe} onChange={(event) => update({ ...draft, statusLine: { ...draft.statusLine, showTimeframe: event.currentTarget.checked } })} /><span>Selected timeframe</span></label>
                <label className="chart-settings-check"><input type="checkbox" checked={draft.statusLine.showOhlc} onChange={(event) => update({ ...draft, statusLine: { ...draft.statusLine, showOhlc: event.currentTarget.checked } })} /><span>OHLC values</span></label>
                <label className="chart-settings-check"><input type="checkbox" checked={draft.statusLine.showChange} onChange={(event) => update({ ...draft, statusLine: { ...draft.statusLine, showChange: event.currentTarget.checked } })} /><span>Price change percentage</span></label>
                <label className="chart-settings-check"><input type="checkbox" checked={draft.statusLine.showVolume} onChange={(event) => update({ ...draft, statusLine: { ...draft.statusLine, showVolume: event.currentTarget.checked } })} /><span>24-hour volume</span></label>
                <label className="chart-settings-check"><input type="checkbox" checked={draft.statusLine.showIndicatorValues} onChange={(event) => update({ ...draft, statusLine: { ...draft.statusLine, showIndicatorValues: event.currentTarget.checked } })} /><span>Active indicator values</span></label>
              </div>
            ) : activeCategory === "scales" ? (
              <div className="chart-settings-section">
                <div className="chart-settings-section-heading">
                  <h3>Price scale</h3>
                  <p>Configure the active price axis and its behavior.</p>
                </div>
                <label className="chart-settings-check"><input type="checkbox" checked={priceScale.visible} onChange={(event) => update({ ...draft, scales: { ...draft.scales, price: { ...priceScale, visible: event.currentTarget.checked } } })} /><span>Show price scale</span></label>
                <label className="chart-settings-field"><span>Position</span><select aria-label="Price scale position" value={priceScale.position} onChange={(event) => update({ ...draft, scales: { ...draft.scales, price: { ...priceScale, position: event.currentTarget.value as typeof priceScale.position } } })}><option value="right">Right</option><option value="left">Left</option></select></label>
                <label className="chart-settings-field"><span>Scale mode</span><select aria-label="Price scale mode" value={priceScale.mode} onChange={(event) => update({ ...draft, scales: { ...draft.scales, price: { ...priceScale, mode: event.currentTarget.value as typeof priceScale.mode } } })}><option value="normal">Normal</option><option value="percentage">Percentage</option><option value="indexed-to-100">Indexed to 100</option><option value="logarithmic">Logarithmic</option></select></label>
                <label className="chart-settings-check"><input type="checkbox" checked={priceScale.autoScale} onChange={(event) => update({ ...draft, scales: { ...draft.scales, price: { ...priceScale, autoScale: event.currentTarget.checked } } })} /><span>Automatic scale</span></label>
                <label className="chart-settings-check"><input type="checkbox" checked={priceScale.inverted} onChange={(event) => update({ ...draft, scales: { ...draft.scales, price: { ...priceScale, inverted: event.currentTarget.checked } } })} /><span>Invert price scale</span></label>
                <label className="chart-settings-check" title="Lightweight Charts does not expose a public price-to-bar ratio lock API."><input type="checkbox" checked={priceScale.lockPriceToBarRatio} disabled /><span>Lock price/bar ratio · unavailable</span></label>
                <div className="chart-settings-divider" />
                <div className="chart-settings-section-heading"><h3>Price labels</h3><p>Show values and reference markers on the active price scale.</p></div>
                <label className="chart-settings-check"><input type="checkbox" checked={priceScale.showCurrentPriceLine} onChange={(event) => update({ ...draft, scales: { ...draft.scales, price: { ...priceScale, showCurrentPriceLine: event.currentTarget.checked } } })} /><span>Current price line</span></label>
                <label className="chart-settings-check"><input type="checkbox" checked={priceScale.showLastValue} onChange={(event) => update({ ...draft, scales: { ...draft.scales, price: { ...priceScale, showLastValue: event.currentTarget.checked } } })} /><span>Last price label</span></label>
                <label className="chart-settings-check" title="High/low labels require a dedicated chart primitive that is not implemented yet."><input type="checkbox" checked={priceScale.showHighLowLabels} disabled /><span>High/low labels · not implemented</span></label>
                <div className="chart-settings-divider" />
                <div className="chart-settings-section-heading"><h3>Time scale</h3><p>Configure the horizontal axis.</p></div>
                <label className="chart-settings-check"><input type="checkbox" checked={timeScale.visible} onChange={(event) => update({ ...draft, scales: { ...draft.scales, time: { ...timeScale, visible: event.currentTarget.checked } } })} /><span>Show time scale</span></label>
                <label className="chart-settings-check"><input type="checkbox" checked={timeScale.showTime} onChange={(event) => update({ ...draft, scales: { ...draft.scales, time: { ...timeScale, showTime: event.currentTarget.checked } } })} /><span>Show time in labels</span></label>
                <div className="chart-settings-divider" />
                <div className="chart-settings-section-heading"><h3>Grid lines</h3><p>Visibility is controlled here; colors and line styles are in Canvas.</p></div>
                <label className="chart-settings-check"><input type="checkbox" checked={gridSettings.horizontal} onChange={(event) => update({ ...draft, scales: { ...draft.scales, grid: { ...gridSettings, horizontal: event.currentTarget.checked } } })} /><span>Horizontal grid lines</span></label>
                <label className="chart-settings-check"><input type="checkbox" checked={gridSettings.vertical} onChange={(event) => update({ ...draft, scales: { ...draft.scales, grid: { ...gridSettings, vertical: event.currentTarget.checked } } })} /><span>Vertical grid lines</span></label>
              </div>
            ) : activeCategory === "symbol" ? (
              <div className="chart-settings-section">
                <div className="chart-settings-section-heading">
                  <h3>Candles</h3>
                  <p>Customize candle colors without changing provider OHLC values.</p>
                </div>
                <label className="chart-settings-check">
                  <input type="checkbox" checked={draft.symbol.colorBarsByPreviousClose} onChange={(event) => update({ ...draft, symbol: { ...draft.symbol, colorBarsByPreviousClose: event.currentTarget.checked } })} />
                  <span>Color bars based on previous close</span>
                </label>
                {(["body", "borders", "wicks"] as const).map((element) => {
                  const label = element === "body" ? "Body" : element === "borders" ? "Borders" : "Wicks";
                  const value = draft.symbol.candles[element];
                  return (
                    <div className="chart-settings-symbol-element" key={element}>
                      <label className="chart-settings-check">
                        <input type="checkbox" checked={value.enabled} onChange={(event) => update({ ...draft, symbol: { ...draft.symbol, candles: { ...draft.symbol.candles, [element]: { ...value, enabled: event.currentTarget.checked } } } })} />
                        <span>Customize {label.toLowerCase()}</span>
                      </label>
                      <label className="chart-settings-field">
                        <span>{label} · bullish</span>
                        <input type="color" aria-label={`${label} bullish color`} disabled={!value.enabled} value={value.colors.up} onChange={(event) => update({ ...draft, symbol: { ...draft.symbol, candles: { ...draft.symbol.candles, [element]: { ...value, colors: { ...value.colors, up: event.currentTarget.value } } } } })} />
                      </label>
                      <label className="chart-settings-field">
                        <span>{label} · bearish</span>
                        <input type="color" aria-label={`${label} bearish color`} disabled={!value.enabled} value={value.colors.down} onChange={(event) => update({ ...draft, symbol: { ...draft.symbol, candles: { ...draft.symbol.candles, [element]: { ...value, colors: { ...value.colors, down: event.currentTarget.value } } } } })} />
                      </label>
                    </div>
                  );
                })}
                <div className="chart-settings-divider" />
                <div className="chart-settings-section-heading">
                  <h3>Data adjustments</h3>
                  <p>Unavailable until the selected provider supplies settlement and contract-continuity metadata.</p>
                </div>
                <label className="chart-settings-check" title="Settlement prices are not exposed by the current chart data contract.">
                  <input type="checkbox" checked={draft.symbol.dataAdjustments.useSettlementAsDailyClose} disabled />
                  <span>Use settlement as daily close</span>
                </label>
                <label className="chart-settings-check" title="Contract adjustment requires validated historical contract mapping.">
                  <input type="checkbox" checked={draft.symbol.dataAdjustments.adjustContractChanges} disabled />
                  <span>Adjust for contract changes</span>
                </label>
                <div className="chart-settings-divider" />
                <div className="chart-settings-section-heading">
                  <h3>Format</h3>
                  <p>Change displayed price precision and chart time labels only.</p>
                </div>
                <label className="chart-settings-field">
                  <span>Precision</span>
                  <select aria-label="Price precision" value={draft.symbol.precision === "auto" ? "auto" : String(draft.symbol.precision)} onChange={(event) => update({ ...draft, symbol: { ...draft.symbol, precision: event.currentTarget.value === "auto" ? "auto" : Number(event.currentTarget.value) } })}>
                    <option value="auto">Default / Auto</option>
                    {Array.from({ length: 13 }, (_, precision) => <option key={precision} value={precision}>{precision} decimal places</option>)}
                  </select>
                </label>
                <label className="chart-settings-field">
                  <span>Time zone</span>
                  <select aria-label="Chart time zone" value={draft.symbol.timeZone} onChange={(event) => update({ ...draft, symbol: { ...draft.symbol, timeZone: event.currentTarget.value } })}>
                    {timeZones.map((timeZone) => <option key={timeZone} value={timeZone}>{timeZone}</option>)}
                  </select>
                </label>
              </div>
            ) : activeCategory === "canvas" ? (
              <div className="chart-settings-section">
                <div className="chart-settings-section-heading">
                  <h3>Background</h3>
                  <p>Set the drawing area appearance.</p>
                </div>
                <label className="chart-settings-field">
                  <span>Background color</span>
                  <input type="color" aria-label="Background color" value={canvas.background.color} onChange={(event) => update(updateCanvas(draft, (current) => ({ ...current, background: { ...current.background, color: event.currentTarget.value } })))} />
                </label>

                <div className="chart-settings-divider" />
                <div className="chart-settings-section-heading">
                  <h3>Grid</h3>
                  <p>Control horizontal and vertical guides independently.</p>
                </div>
                <div className="chart-settings-grid-row">
                  <label className="chart-settings-check"><input type="checkbox" checked={draft.scales.grid.horizontal} onChange={(event) => update({ ...draft, scales: { ...draft.scales, grid: { ...draft.scales.grid, horizontal: event.currentTarget.checked } } })} /><span>Horizontal lines</span></label>
                  <input type="color" aria-label="Horizontal grid color" value={canvas.grid.horizontal.color} onChange={(event) => update(updateCanvas(draft, (current) => ({ ...current, grid: { ...current.grid, horizontal: { ...current.grid.horizontal, color: event.currentTarget.value } } })))} />
                  <select aria-label="Horizontal grid line style" value={canvas.grid.horizontal.style} onChange={(event) => update(updateCanvas(draft, (current) => ({ ...current, grid: { ...current.grid, horizontal: { ...current.grid.horizontal, style: event.currentTarget.value as typeof current.grid.horizontal.style } } })))}>
                    <option value="solid">Solid</option><option value="dashed">Dashed</option><option value="dotted">Dotted</option>
                  </select>
                </div>
                <div className="chart-settings-grid-row">
                  <label className="chart-settings-check"><input type="checkbox" checked={draft.scales.grid.vertical} onChange={(event) => update({ ...draft, scales: { ...draft.scales, grid: { ...draft.scales.grid, vertical: event.currentTarget.checked } } })} /><span>Vertical lines</span></label>
                  <input type="color" aria-label="Vertical grid color" value={canvas.grid.vertical.color} onChange={(event) => update(updateCanvas(draft, (current) => ({ ...current, grid: { ...current.grid, vertical: { ...current.grid.vertical, color: event.currentTarget.value } } })))} />
                  <select aria-label="Vertical grid line style" value={canvas.grid.vertical.style} onChange={(event) => update(updateCanvas(draft, (current) => ({ ...current, grid: { ...current.grid, vertical: { ...current.grid.vertical, style: event.currentTarget.value as typeof current.grid.vertical.style } } })))}>
                    <option value="solid">Solid</option><option value="dashed">Dashed</option><option value="dotted">Dotted</option>
                  </select>
                </div>

                <div className="chart-settings-divider" />
                <div className="chart-settings-section-heading">
                  <h3>Scale labels</h3>
                  <p>Text shown on the price and time scales.</p>
                </div>
                <label className="chart-settings-field">
                  <span>Text color</span>
                  <input type="color" aria-label="Scale text color" value={canvas.scaleText.color} onChange={(event) => update(updateCanvas(draft, (current) => ({ ...current, scaleText: { ...current.scaleText, color: event.currentTarget.value } })))} />
                </label>
                <label className="chart-settings-field">
                  <span>Font size</span>
                  <div className="chart-settings-number"><input type="number" aria-label="Scale font size" min={8} max={18} step={1} value={canvas.scaleText.fontSize} onChange={(event) => update(updateCanvas(draft, (current) => ({ ...current, scaleText: { ...current.scaleText, fontSize: Number(event.currentTarget.value) } })))} /><span>px</span></div>
                </label>

                <div className="chart-settings-divider" />
                <div className="chart-settings-section-heading">
                  <h3>Separators</h3>
                  <p>Border between the chart and its scales.</p>
                </div>
                <label className="chart-settings-field">
                  <span>Separator color</span>
                  <input type="color" aria-label="Separator color" value={canvas.separators.color} onChange={(event) => update(updateCanvas(draft, (current) => ({ ...current, separators: { ...current.separators, color: event.currentTarget.value } })))} />
                </label>
                <div className="chart-settings-divider" />
                <div className="chart-settings-section-heading">
                  <h3>Watermark</h3>
                  <p>Control the Atlas/provider mark over the chart.</p>
                </div>
                <label className="chart-settings-check"><input type="checkbox" checked={canvas.watermark.visible && canvas.watermark.mode === "atlas"} onChange={(event) => update(updateCanvas(draft, (current) => ({ ...current, watermark: { ...current.watermark, visible: event.currentTarget.checked, mode: event.currentTarget.checked ? "atlas" : "none" } })))} /><span>Show watermark</span></label>
                <label className="chart-settings-field">
                  <span>Watermark color</span>
                  <input type="color" aria-label="Watermark color" disabled={!canvas.watermark.visible} value={canvas.watermark.color} onChange={(event) => update(updateCanvas(draft, (current) => ({ ...current, watermark: { ...current.watermark, color: event.currentTarget.value } })))} />
                </label>
                <label className="chart-settings-field">
                  <span>Opacity</span>
                  <div className="chart-settings-number"><input type="number" aria-label="Watermark opacity" min={0} max={1} step={0.05} disabled={!canvas.watermark.visible} value={canvas.watermark.opacity} onChange={(event) => update(updateCanvas(draft, (current) => ({ ...current, watermark: { ...current.watermark, opacity: Number(event.currentTarget.value) } })))} /><span>0–1</span></div>
                </label>

                <div className="chart-settings-divider" />
                <div className="chart-settings-section-heading">
                  <h3>Chart margins</h3>
                  <p>Reserve space above and below the plotted data.</p>
                </div>
                <label className="chart-settings-field">
                  <span>Top margin</span>
                  <div className="chart-settings-number"><input type="number" aria-label="Top margin" min={2} max={40} step={1} value={Math.round(canvas.margins.top * 100)} onChange={(event) => update(updateCanvas(draft, (current) => ({ ...current, margins: { ...current.margins, top: Number(event.currentTarget.value) / 100 } })))} /><span>%</span></div>
                </label>
                <label className="chart-settings-field">
                  <span>Bottom margin</span>
                  <div className="chart-settings-number"><input type="number" aria-label="Bottom margin" min={0} max={40} step={1} value={Math.round(canvas.margins.bottom * 100)} onChange={(event) => update(updateCanvas(draft, (current) => ({ ...current, margins: { ...current.margins, bottom: Number(event.currentTarget.value) / 100 } })))} /><span>%</span></div>
                </label>
              </div>
            ) : (
              <div className="chart-settings-placeholder">
                <span className="chart-settings-placeholder-status">NOT IMPLEMENTED</span>
                <h3>{DEFERRED_CATEGORY_DETAILS[activeCategory as keyof typeof DEFERRED_CATEGORY_DETAILS].title}</h3>
                <p>{DEFERRED_CATEGORY_DETAILS[activeCategory as keyof typeof DEFERRED_CATEGORY_DETAILS].summary}</p>
                <small>{DEFERRED_CATEGORY_DETAILS[activeCategory as keyof typeof DEFERRED_CATEGORY_DETAILS].capability}</small>
                <p className="chart-settings-placeholder-note">No controls are shown until Atlas has a real capability to configure. This category remains part of the versioned settings model for future extension.</p>
              </div>
            )}
          </section>
        </div>

        {persistenceWarning ? <p className="chart-settings-warning" role="status">{persistenceWarning}</p> : null}
        <footer className="chart-settings-footer">
          <button type="button" className="chart-settings-cancel" onClick={onCancel}>Cancel</button>
          <button type="button" className="chart-settings-apply" onClick={onApply}>Apply</button>
        </footer>
      </div>
    </div>
  );
}
