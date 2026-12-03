"use client";

import { useEffect, useMemo, useRef, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  type IChartApi,
  type ISeriesApi,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import type { Candle } from "@/features/market/domain/market.types";
import type { ChartSettings } from "@/features/market/domain/chart-settings/chart-settings.types";
import { createCandlestickData, createCandlestickPoint, previousCloseForLiveCandle, type CandlestickStyleSettings } from "./chart-candle-styles";
import { formatChartTick, formatChartTime } from "./chart-time-formatters";

export type ChartMode = "candles" | "line";

interface CandlestickChartProps {
  candles: Candle[];
  liveCandle?: Candle | null;
  symbol: string;
  mode?: ChartMode;
  showSma?: boolean;
  showVolume?: boolean;
  visibleBars?: number;
  settings: ChartSettings;
  theme?: "dark" | "light";
  onPriceScaleContextMenu?: (position: { x: number; y: number }) => void;
}


function toLineStyle(style: ChartSettings["canvas"]["grid"]["horizontal"]["style"]): LineStyle {
  if (style === "dashed") return LineStyle.Dashed;
  if (style === "dotted") return LineStyle.Dotted;
  return LineStyle.Solid;
}

function toPriceScaleMode(mode: ChartSettings["scales"]["price"]["mode"]): PriceScaleMode {
  if (mode === "percentage") return PriceScaleMode.Percentage;
  if (mode === "indexed-to-100") return PriceScaleMode.IndexedTo100;
  if (mode === "logarithmic") return PriceScaleMode.Logarithmic;
  return PriceScaleMode.Normal;
}

function calculateSma(candles: readonly Candle[], period: number) {
  return candles.flatMap((candle, index) => {
    if (index < period - 1) return [];
    const average = candles
      .slice(index - period + 1, index + 1)
      .reduce((sum, item) => sum + item.close, 0) / period;

    return [{ time: candle.time as UTCTimestamp, value: average }];
  });
}

export function CandlestickChart({
  candles,
  liveCandle = null,
  symbol,
  mode = "candles",
  showSma = false,
  showVolume = true,
  visibleBars,
  settings,
  theme = "dark",
  onPriceScaleContextMenu,
}: CandlestickChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const lineSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const smaSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const candleStyleSettings = useMemo<CandlestickStyleSettings>(() => ({
    candles: settings.symbol.candles,
    colorBarsByPreviousClose: settings.symbol.colorBarsByPreviousClose,
  }), [settings.symbol.candles, settings.symbol.colorBarsByPreviousClose]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      width: container.clientWidth,
      height: Math.max(280, container.clientHeight),
      layout: {
        background: { type: ColorType.Solid, color: theme === "dark" ? "#131722" : "#ffffff" },
        textColor: theme === "dark" ? "#787b86" : "#667085",
        fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
        fontSize: 11,
        attributionLogo: true,
      },
      grid: {
        vertLines: { color: theme === "dark" ? "rgba(42, 46, 57, 0.72)" : "rgba(16, 24, 40, 0.09)" },
        horzLines: { color: theme === "dark" ? "rgba(42, 46, 57, 0.72)" : "rgba(16, 24, 40, 0.09)" },
      },
      rightPriceScale: {
        borderColor: theme === "dark" ? "#2a2e39" : "#e4e7ec",
        scaleMargins: { top: 0.08, bottom: 0.22 },
        entireTextOnly: true,
      },
      timeScale: {
        borderColor: theme === "dark" ? "#2a2e39" : "#e4e7ec",
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 5,
        barSpacing: 7,
        minBarSpacing: 2,
      },
      crosshair: {
        mode: 0,
        vertLine: {
          color: "#7584a0",
          width: 1,
          style: 3,
          labelBackgroundColor: theme === "dark" ? "#363a45" : "#475467",
        },
        horzLine: {
          color: "#7584a0",
          width: 1,
          style: 3,
          labelBackgroundColor: theme === "dark" ? "#363a45" : "#475467",
        },
      },
      localization: {
        locale: "en-US",
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    });

    const candlesSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#089981",
      downColor: "#f23645",
      borderUpColor: "#089981",
      borderDownColor: "#f23645",
      wickUpColor: "#089981",
      wickDownColor: "#f23645",
      priceLineColor: "#2962ff",
      lastValueVisible: true,
    });

    const lineSeries = chart.addSeries(LineSeries, {
      color: "#2962ff",
      lineWidth: 2,
      lastValueVisible: true,
      priceLineVisible: true,
      crosshairMarkerVisible: true,
    });

    const smaSeries = chart.addSeries(LineSeries, {
      color: "#f5b544",
      lineWidth: 2,
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
      lastValueVisible: false,
      priceLineVisible: false,
    });

    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
      visible: false,
      autoScale: true,
    });

    chartRef.current = chart;
    candleSeriesRef.current = candlesSeries;
    lineSeriesRef.current = lineSeries;
    smaSeriesRef.current = smaSeries;
    volumeSeriesRef.current = volumeSeries;

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      chart.applyOptions({
        width: Math.max(280, Math.floor(entry.contentRect.width)),
        height: Math.max(260, Math.floor(entry.contentRect.height)),
      });
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      lineSeriesRef.current = null;
      smaSeriesRef.current = null;
      volumeSeriesRef.current = null;
    };
  }, [theme]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    const priceScale = settings.scales.price;
    const activePriceScale = priceScale.position;
    const precision = settings.symbol.precision;
    const priceFormatter = precision === "auto" ? null : (price: number) => new Intl.NumberFormat("en-US", {
      minimumFractionDigits: precision,
      maximumFractionDigits: precision,
    }).format(price);
    const timeZone = settings.symbol.timeZone;
    const borderColor = settings.canvas.separators.color === "#2a2e39" && theme === "light" ? "#e4e7ec" : settings.canvas.separators.color;
    chart.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: settings.canvas.background.color === "#131722" && theme === "light" ? "#ffffff" : settings.canvas.background.color },
        textColor: settings.canvas.scaleText.color === "#787b86" && theme === "light" ? "#667085" : settings.canvas.scaleText.color,
        fontSize: settings.canvas.scaleText.fontSize,
      },
      grid: {
        vertLines: {
          visible: settings.scales.grid.vertical,
          color: settings.canvas.grid.vertical.color === "#2a2e39" && theme === "light" ? "rgba(16, 24, 40, 0.09)" : settings.canvas.grid.vertical.color,
          style: toLineStyle(settings.canvas.grid.vertical.style),
        },
        horzLines: {
          visible: settings.scales.grid.horizontal,
          color: settings.canvas.grid.horizontal.color === "#2a2e39" && theme === "light" ? "rgba(16, 24, 40, 0.09)" : settings.canvas.grid.horizontal.color,
          style: toLineStyle(settings.canvas.grid.horizontal.style),
        },
      },
      leftPriceScale: {
        visible: priceScale.visible && activePriceScale === "left",
        borderColor,
      },
      rightPriceScale: {
        visible: priceScale.visible && activePriceScale === "right",
        borderColor,
      },
      timeScale: {
        visible: settings.scales.time.visible,
        timeVisible: settings.scales.time.showTime,
        borderColor,
        tickMarkFormatter: (time: Time) => formatChartTick(time, timeZone, "en-US", settings.scales.time.showTime),
      },
      localization: {
        locale: "en-US",
        timeFormatter: (time: Time) => formatChartTime(time, timeZone, "en-US", settings.scales.time.showTime),
        priceFormatter,
      },
    });
    chart.priceScale(activePriceScale).applyOptions({
      mode: toPriceScaleMode(priceScale.mode),
      autoScale: priceScale.autoScale,
      invertScale: priceScale.inverted,
      scaleMargins: settings.canvas.margins,
      borderColor,
      visible: priceScale.visible,
    });
    candleSeriesRef.current?.applyOptions({
      priceScaleId: activePriceScale,
      priceLineVisible: priceScale.showCurrentPriceLine,
      lastValueVisible: priceScale.showLastValue,
    });
    lineSeriesRef.current?.applyOptions({
      priceScaleId: activePriceScale,
      priceLineVisible: priceScale.showCurrentPriceLine,
      lastValueVisible: priceScale.showLastValue,
    });
    smaSeriesRef.current?.applyOptions({ priceScaleId: activePriceScale });
  }, [settings, theme]);

  useEffect(() => {
    if (candles.length === 0) return;

    const timeScale = chartRef.current?.timeScale();
    const previousRange = timeScale?.getVisibleLogicalRange() ?? null;
    const candleData = createCandlestickData(candles, candleStyleSettings);
    const lineData = candles.map((candle) => ({
      time: candle.time as UTCTimestamp,
      value: candle.close,
    }));
    const volumeData = candles.map((candle) => ({
      time: candle.time as UTCTimestamp,
      value: candle.volume,
      color: candle.close >= candle.open
        ? "rgba(8, 153, 129, 0.36)"
        : "rgba(242, 54, 69, 0.36)",
    }));

    candleSeriesRef.current?.setData(candleData);
    lineSeriesRef.current?.setData(lineData);
    smaSeriesRef.current?.setData(calculateSma(candles, 20));
    volumeSeriesRef.current?.setData(volumeData);
    if (timeScale && previousRange) {
      timeScale.setVisibleLogicalRange(previousRange);
    } else if (timeScale && visibleBars) {
      const lastIndex = candles.length - 1;
      timeScale.setVisibleLogicalRange({ from: Math.max(0, lastIndex - visibleBars + 1), to: lastIndex });
    } else {
      timeScale?.fitContent();
    }
  }, [candles, visibleBars, candleStyleSettings]);

  useEffect(() => {
    if (!liveCandle || candles.length === 0) return;
    const latestHistorical = candles[candles.length - 1];
    if (!latestHistorical || liveCandle.time < latestHistorical.time) return;
    candleSeriesRef.current?.update(createCandlestickPoint(
      liveCandle,
      candleStyleSettings,
      previousCloseForLiveCandle(candles, liveCandle),
    ));
    lineSeriesRef.current?.update({ time: liveCandle.time as UTCTimestamp, value: liveCandle.close });
    volumeSeriesRef.current?.update({
      time: liveCandle.time as UTCTimestamp,
      value: liveCandle.volume,
      color: liveCandle.close >= liveCandle.open
        ? "rgba(8, 153, 129, 0.36)"
        : "rgba(242, 54, 69, 0.36)",
    });
    const smaInput = [...candles.slice(-19), liveCandle];
    const latestSma = calculateSma(smaInput, 20).at(-1);
    if (latestSma) smaSeriesRef.current?.update(latestSma);
  }, [candles, liveCandle, candleStyleSettings]);

  useEffect(() => {
    candleSeriesRef.current?.applyOptions({ visible: mode === "candles" });
    lineSeriesRef.current?.applyOptions({ visible: mode === "line" });
    smaSeriesRef.current?.applyOptions({ visible: showSma });
    volumeSeriesRef.current?.applyOptions({ visible: showVolume });
  }, [mode, showSma, showVolume]);

  const openPriceScaleMenuAtKeyboard = () => {
    const container = containerRef.current;
    const chart = chartRef.current;
    if (!container || !chart || !settings.scales.price.visible || !onPriceScaleContextMenu) return;
    const bounds = container.getBoundingClientRect();
    const scaleWidth = chart.priceScale(settings.scales.price.position).width();
    const x = settings.scales.price.position === "right" ? bounds.right - scaleWidth / 2 : bounds.left + scaleWidth / 2;
    onPriceScaleContextMenu({ x, y: bounds.top + Math.min(100, bounds.height / 3) });
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) {
      event.preventDefault();
      openPriceScaleMenuAtKeyboard();
    }
  };

  const handleContextMenu = (event: ReactMouseEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    const chart = chartRef.current;
    if (!container || !chart || !settings.scales.price.visible || !onPriceScaleContextMenu) return;
    const bounds = container.getBoundingClientRect();
    const scaleWidth = chart.priceScale(settings.scales.price.position).width();
    const onPriceScale = settings.scales.price.position === "right"
      ? event.clientX >= bounds.right - scaleWidth
      : event.clientX <= bounds.left + scaleWidth;
    if (!onPriceScale) return;
    event.preventDefault();
    onPriceScaleContextMenu({ x: event.clientX, y: event.clientY });
  };

  return (
    <div
      ref={containerRef}
      className="candlestick-chart"
      role="img"
      aria-label={`${mode === "candles" ? "Candlestick" : "Line"} chart for ${symbol}, showing ${candles.length} data points`}
      onContextMenu={handleContextMenu}
      onKeyDown={handleKeyDown}
      tabIndex={0}
    />
  );
}
