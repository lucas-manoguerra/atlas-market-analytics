export const CHART_SETTINGS_VERSION = 1 as const;
export const CHART_SETTINGS_STORAGE_KEY = "atlas.chart-settings";

export type ChartSettingsVersion = typeof CHART_SETTINGS_VERSION;
export type ChartScaleMode = "normal" | "percentage" | "indexed-to-100" | "logarithmic";
export type ChartLineStyle = "solid" | "dashed" | "dotted";
export type ChartVisibilityMode = "always" | "hover" | "hidden";
export type ChartSettingsCategory = "symbol" | "statusLine" | "scales" | "canvas" | "trading" | "alerts" | "events";
export type ChartPrecision = "auto" | number;

export interface CandleDirectionColors {
  up: string;
  down: string;
}

export interface CandleElementSettings {
  enabled: boolean;
  colors: CandleDirectionColors;
}

export interface SymbolChartSettings {
  colorBarsByPreviousClose: boolean;
  candles: {
    body: CandleElementSettings;
    borders: CandleElementSettings;
    wicks: CandleElementSettings;
  };
  dataAdjustments: {
    useSettlementAsDailyClose: boolean;
    adjustContractChanges: boolean;
  };
  precision: ChartPrecision;
  timeZone: string;
}

export interface StatusLineSettings {
  showSymbol: boolean;
  showTimeframe: boolean;
  showOhlc: boolean;
  showChange: boolean;
  showVolume: boolean;
  showIndicatorValues: boolean;
}

export interface ScalesSettings {
  price: {
    visible: boolean;
    position: "left" | "right";
    mode: ChartScaleMode;
    autoScale: boolean;
    inverted: boolean;
    lockPriceToBarRatio: boolean;
    showCurrentPriceLine: boolean;
    showLastValue: boolean;
    showHighLowLabels: boolean;
  };
  time: {
    visible: boolean;
    showTime: boolean;
  };
  grid: {
    horizontal: boolean;
    vertical: boolean;
  };
}

export interface CanvasSettings {
  background: {
    type: "solid";
    color: string;
  };
  grid: {
    horizontal: { color: string; style: ChartLineStyle };
    vertical: { color: string; style: ChartLineStyle };
  };
  scaleText: {
    color: string;
    fontSize: number;
  };
  separators: {
    color: string;
    style: ChartLineStyle;
  };
  watermark: {
    visible: boolean;
    color: string;
    opacity: number;
    mode: "atlas" | "none";
  };
  navigationVisibility: ChartVisibilityMode;
  panelVisibility: ChartVisibilityMode;
  margins: {
    top: number;
    bottom: number;
  };
}

/** Independent extension points remain empty until their backing product capabilities exist. */
export type TradingSettings = Record<string, never>;
export type AlertsSettings = Record<string, never>;
export type EventsSettings = Record<string, never>;

export interface ChartSettings {
  version: ChartSettingsVersion;
  symbol: SymbolChartSettings;
  statusLine: StatusLineSettings;
  scales: ScalesSettings;
  canvas: CanvasSettings;
  trading: TradingSettings;
  alerts: AlertsSettings;
  events: EventsSettings;
}
