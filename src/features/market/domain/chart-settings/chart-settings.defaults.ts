import type { ChartSettings } from "./chart-settings.types";
import { CHART_SETTINGS_VERSION } from "./chart-settings.types";

const DEFAULT_CHART_SETTINGS: ChartSettings = {
  version: CHART_SETTINGS_VERSION,
  symbol: {
    colorBarsByPreviousClose: false,
    candles: {
      body: { enabled: false, colors: { up: "#089981", down: "#f23645" } },
      borders: { enabled: false, colors: { up: "#089981", down: "#f23645" } },
      wicks: { enabled: false, colors: { up: "#089981", down: "#f23645" } },
    },
    dataAdjustments: {
      useSettlementAsDailyClose: false,
      adjustContractChanges: false,
    },
    precision: "auto",
    timeZone: "UTC",
  },
  statusLine: {
    showSymbol: true,
    showTimeframe: true,
    showOhlc: true,
    showChange: true,
    showVolume: true,
    showIndicatorValues: true,
  },
  scales: {
    price: {
      visible: true,
      position: "right",
      mode: "normal",
      autoScale: true,
      inverted: false,
      lockPriceToBarRatio: false,
      showCurrentPriceLine: true,
      showLastValue: true,
      showHighLowLabels: false,
    },
    time: { visible: true, showTime: true },
    grid: { horizontal: true, vertical: true },
  },
  canvas: {
    background: { type: "solid", color: "#131722" },
    grid: {
      horizontal: { color: "#2a2e39", style: "solid" },
      vertical: { color: "#2a2e39", style: "solid" },
    },
    scaleText: { color: "#787b86", fontSize: 11 },
    separators: { color: "#2a2e39", style: "solid" },
    watermark: { visible: true, color: "#777b87", opacity: 0.2, mode: "atlas" },
    navigationVisibility: "always",
    panelVisibility: "always",
    margins: { top: 0.08, bottom: 0.22 },
  },
  trading: {},
  alerts: {},
  events: {},
};

export function createDefaultChartSettings(): ChartSettings {
  return structuredClone(DEFAULT_CHART_SETTINGS);
}
