import { createDefaultChartSettings } from "./chart-settings.defaults";
import {
  CHART_SETTINGS_STORAGE_KEY,
  CHART_SETTINGS_VERSION,
  type ChartLineStyle,
  type ChartScaleMode,
  type ChartSettings,
  type ChartVisibilityMode,
} from "./chart-settings.types";

export interface ChartSettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export type ChartSettingsLoadStatus = "empty" | "loaded" | "migrated" | "invalid" | "unsupported-version" | "unavailable";

export interface ChartSettingsLoadResult {
  settings: ChartSettings;
  status: ChartSettingsLoadStatus;
  canPersist: boolean;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function readRecord(value: unknown): Record<string, unknown> {
  return asRecord(value) ?? {};
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function readColor(value: unknown, fallback: string): string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : fallback;
}

function readNumber(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

function readEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && allowed.some((candidate) => candidate === value)
    ? value as T
    : fallback;
}

function readTimeZone(value: unknown, fallback: string): string {
  if (typeof value !== "string" || value.length > 80) return fallback;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return fallback;
  }
}

function readPrecision(value: unknown, fallback: ChartSettings["symbol"]["precision"]): ChartSettings["symbol"]["precision"] {
  if (value === "auto") return "auto";
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 12 ? value : fallback;
}

function normalizeCandleElement(value: unknown, fallback: ChartSettings["symbol"]["candles"]["body"]) {
  const candidate = readRecord(value);
  const colors = readRecord(candidate.colors);
  return {
    enabled: readBoolean(candidate.enabled, fallback.enabled),
    colors: {
      up: readColor(colors.up, fallback.colors.up),
      down: readColor(colors.down, fallback.colors.down),
    },
  };
}

export function normalizeChartSettings(value: unknown): ChartSettings {
  const defaults = createDefaultChartSettings();
  const root = readRecord(value);
  const symbol = readRecord(root.symbol);
  const candles = readRecord(symbol.candles);
  const adjustments = readRecord(symbol.dataAdjustments);
  const statusLine = readRecord(root.statusLine);
  const scales = readRecord(root.scales);
  const priceScale = readRecord(scales.price);
  const timeScale = readRecord(scales.time);
  const gridScales = readRecord(scales.grid);
  const canvas = readRecord(root.canvas);
  const background = readRecord(canvas.background);
  const canvasGrid = readRecord(canvas.grid);
  const horizontalGrid = readRecord(canvasGrid.horizontal);
  const verticalGrid = readRecord(canvasGrid.vertical);
  const scaleText = readRecord(canvas.scaleText);
  const separators = readRecord(canvas.separators);
  const watermark = readRecord(canvas.watermark);
  const margins = readRecord(canvas.margins);

  const topMargin = readNumber(margins.top, defaults.canvas.margins.top, 0.02, 0.4);
  const requestedBottomMargin = readNumber(margins.bottom, defaults.canvas.margins.bottom, 0, 0.4);
  const bottomMargin = topMargin + requestedBottomMargin > 0.7
    ? Math.max(0, Math.round((0.7 - topMargin) * 10_000) / 10_000)
    : requestedBottomMargin;

  return {
    version: CHART_SETTINGS_VERSION,
    symbol: {
      colorBarsByPreviousClose: readBoolean(symbol.colorBarsByPreviousClose, defaults.symbol.colorBarsByPreviousClose),
      candles: {
        body: normalizeCandleElement(candles.body, defaults.symbol.candles.body),
        borders: normalizeCandleElement(candles.borders, defaults.symbol.candles.borders),
        wicks: normalizeCandleElement(candles.wicks, defaults.symbol.candles.wicks),
      },
      dataAdjustments: {
        useSettlementAsDailyClose: readBoolean(adjustments.useSettlementAsDailyClose, defaults.symbol.dataAdjustments.useSettlementAsDailyClose),
        adjustContractChanges: readBoolean(adjustments.adjustContractChanges, defaults.symbol.dataAdjustments.adjustContractChanges),
      },
      precision: readPrecision(symbol.precision, defaults.symbol.precision),
      timeZone: readTimeZone(symbol.timeZone, defaults.symbol.timeZone),
    },
    statusLine: {
      showSymbol: readBoolean(statusLine.showSymbol, defaults.statusLine.showSymbol),
      showTimeframe: readBoolean(statusLine.showTimeframe, defaults.statusLine.showTimeframe),
      showOhlc: readBoolean(statusLine.showOhlc, defaults.statusLine.showOhlc),
      showChange: readBoolean(statusLine.showChange, defaults.statusLine.showChange),
      showVolume: readBoolean(statusLine.showVolume, defaults.statusLine.showVolume),
      showIndicatorValues: readBoolean(statusLine.showIndicatorValues, defaults.statusLine.showIndicatorValues),
    },
    scales: {
      price: {
        visible: readBoolean(priceScale.visible, defaults.scales.price.visible),
        position: readEnum(priceScale.position, ["left", "right"], defaults.scales.price.position),
        mode: readEnum<ChartScaleMode>(priceScale.mode, ["normal", "percentage", "indexed-to-100", "logarithmic"], defaults.scales.price.mode),
        autoScale: readBoolean(priceScale.autoScale, defaults.scales.price.autoScale),
        inverted: readBoolean(priceScale.inverted, defaults.scales.price.inverted),
        lockPriceToBarRatio: readBoolean(priceScale.lockPriceToBarRatio, defaults.scales.price.lockPriceToBarRatio),
        showCurrentPriceLine: readBoolean(priceScale.showCurrentPriceLine, defaults.scales.price.showCurrentPriceLine),
        showLastValue: readBoolean(priceScale.showLastValue, defaults.scales.price.showLastValue),
        showHighLowLabels: readBoolean(priceScale.showHighLowLabels, defaults.scales.price.showHighLowLabels),
      },
      time: {
        visible: readBoolean(timeScale.visible, defaults.scales.time.visible),
        showTime: readBoolean(timeScale.showTime, defaults.scales.time.showTime),
      },
      grid: {
        horizontal: readBoolean(gridScales.horizontal, defaults.scales.grid.horizontal),
        vertical: readBoolean(gridScales.vertical, defaults.scales.grid.vertical),
      },
    },
    canvas: {
      background: {
        type: "solid",
        color: readColor(background.color, defaults.canvas.background.color),
      },
      grid: {
        horizontal: {
          color: readColor(horizontalGrid.color, defaults.canvas.grid.horizontal.color),
          style: readEnum<ChartLineStyle>(horizontalGrid.style, ["solid", "dashed", "dotted"], defaults.canvas.grid.horizontal.style),
        },
        vertical: {
          color: readColor(verticalGrid.color, defaults.canvas.grid.vertical.color),
          style: readEnum<ChartLineStyle>(verticalGrid.style, ["solid", "dashed", "dotted"], defaults.canvas.grid.vertical.style),
        },
      },
      scaleText: {
        color: readColor(scaleText.color, defaults.canvas.scaleText.color),
        fontSize: readNumber(scaleText.fontSize, defaults.canvas.scaleText.fontSize, 8, 18),
      },
      separators: {
        color: readColor(separators.color, defaults.canvas.separators.color),
        style: readEnum<ChartLineStyle>(separators.style, ["solid", "dashed", "dotted"], defaults.canvas.separators.style),
      },
      watermark: {
        visible: readBoolean(watermark.visible, defaults.canvas.watermark.visible),
        color: readColor(watermark.color, defaults.canvas.watermark.color),
        opacity: readNumber(watermark.opacity, defaults.canvas.watermark.opacity, 0, 1),
        mode: readEnum(watermark.mode, ["atlas", "none"], defaults.canvas.watermark.mode),
      },
      navigationVisibility: readEnum<ChartVisibilityMode>(canvas.navigationVisibility, ["always", "hover", "hidden"], defaults.canvas.navigationVisibility),
      panelVisibility: readEnum<ChartVisibilityMode>(canvas.panelVisibility, ["always", "hover", "hidden"], defaults.canvas.panelVisibility),
      margins: { top: topMargin, bottom: bottomMargin },
    },
    trading: {},
    alerts: {},
    events: {},
  };
}

function migrateVersionZero(value: Record<string, unknown>): unknown {
  const legacyCanvas = readRecord(value.canvas);
  const legacySymbol = readRecord(value.symbol);
  const legacyScales = readRecord(value.scales);
  const legacyGrid = readRecord(legacyScales.grid);
  const legacyCanvasGrid = readRecord(legacyCanvas.grid);
  const legacyBackground = readRecord(legacyCanvas.background);
  const legacyScaleText = readRecord(legacyCanvas.scaleText);
  const legacyMargins = readRecord(legacyCanvas.margins);

  return {
    ...value,
    version: CHART_SETTINGS_VERSION,
    symbol: {
      ...legacySymbol,
      timeZone: legacySymbol.timeZone ?? legacySymbol.timezone,
    },
    scales: {
      ...legacyScales,
      grid: {
        ...legacyGrid,
        horizontal: legacyGrid.horizontal ?? legacyCanvasGrid.horizontalVisible ?? legacyCanvas.showHorizontalGridLines,
        vertical: legacyGrid.vertical ?? legacyCanvasGrid.verticalVisible ?? legacyCanvas.showVerticalGridLines,
      },
    },
    canvas: {
      ...legacyCanvas,
      background: {
        ...legacyBackground,
        color: legacyBackground.color ?? legacyCanvas.backgroundColor,
      },
      scaleText: {
        ...legacyScaleText,
        color: legacyScaleText.color ?? legacyCanvas.scaleTextColor,
        fontSize: legacyScaleText.fontSize ?? legacyCanvas.fontSize,
      },
      margins: {
        ...legacyMargins,
        top: legacyMargins.top ?? legacyCanvas.topMargin,
        bottom: legacyMargins.bottom ?? legacyCanvas.bottomMargin,
      },
    },
  };
}

function unsupportedVersion(raw: string): number | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    const version = asRecord(parsed)?.version;
    return typeof version === "number" && Number.isInteger(version) && version > CHART_SETTINGS_VERSION
      ? version
      : null;
  } catch {
    return null;
  }
}

export function loadChartSettings(storage: ChartSettingsStorage): ChartSettingsLoadResult {
  let raw: string | null;
  try {
    raw = storage.getItem(CHART_SETTINGS_STORAGE_KEY);
  } catch {
    return { settings: createDefaultChartSettings(), status: "unavailable", canPersist: false };
  }

  if (raw === null) return { settings: createDefaultChartSettings(), status: "empty", canPersist: true };
  const futureVersion = unsupportedVersion(raw);
  if (futureVersion !== null) {
    return { settings: createDefaultChartSettings(), status: "unsupported-version", canPersist: false };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    const root = asRecord(parsed);
    if (!root) return { settings: createDefaultChartSettings(), status: "invalid", canPersist: true };
    const version = root.version;
    if (version === CHART_SETTINGS_VERSION) {
      return { settings: normalizeChartSettings(root), status: "loaded", canPersist: true };
    }
    if (version === undefined || version === 0) {
      return { settings: normalizeChartSettings(migrateVersionZero(root)), status: "migrated", canPersist: true };
    }
    return { settings: createDefaultChartSettings(), status: "invalid", canPersist: true };
  } catch {
    return { settings: createDefaultChartSettings(), status: "invalid", canPersist: true };
  }
}

export function saveChartSettings(settings: ChartSettings, storage: ChartSettingsStorage): boolean {
  try {
    const existing = storage.getItem(CHART_SETTINGS_STORAGE_KEY);
    if (existing !== null && unsupportedVersion(existing) !== null) return false;
    storage.setItem(CHART_SETTINGS_STORAGE_KEY, JSON.stringify(normalizeChartSettings(settings)));
    return true;
  } catch {
    return false;
  }
}

export function serializeChartSettings(settings: ChartSettings): string {
  return JSON.stringify(normalizeChartSettings(settings));
}
