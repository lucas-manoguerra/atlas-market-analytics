import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { LineStyle, PriceScaleMode } from "lightweight-charts";
import { createDefaultChartSettings } from "@/features/market/domain/chart-settings/chart-settings.defaults";
import { CandlestickChart } from "./candlestick-chart";

const chartMocks = vi.hoisted(() => {
  const series = { setData: vi.fn(), update: vi.fn(), applyOptions: vi.fn() };
  const priceScale = { applyOptions: vi.fn() };
  const timeScale = { fitContent: vi.fn(), setVisibleLogicalRange: vi.fn(), getVisibleLogicalRange: vi.fn<() => { from: number; to: number } | null>(() => null) };
  const chart = {
    addSeries: vi.fn(() => series),
    applyOptions: vi.fn(),
    priceScale: vi.fn(() => priceScale),
    timeScale: vi.fn(() => timeScale),
    remove: vi.fn(),
  };
  return { chart, series, priceScale, timeScale, createChart: vi.fn(() => chart) };
});

vi.mock("lightweight-charts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("lightweight-charts")>();
  return { ...actual, createChart: chartMocks.createChart };
});

class ResizeObserverMock {
  observe() {}
  disconnect() {}
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("ResizeObserver", ResizeObserverMock);
});

describe("CandlestickChart settings adapter", () => {
  it("applies independent candle colors and preserves the visible range when styles change", async () => {
    const settings = createDefaultChartSettings();
    const candles = [
      { time: 1, open: 100, high: 112, low: 98, close: 110, volume: 10 },
      { time: 2, open: 110, high: 115, low: 105, close: 108, volume: 12 },
    ];
    const visibleRange = { from: 0.5, to: 1.5 };
    chartMocks.timeScale.getVisibleLogicalRange.mockReturnValue(visibleRange);
    const { rerender } = render(<CandlestickChart candles={candles} symbol="BTCUSDT" settings={settings} />);
    await waitFor(() => expect(chartMocks.series.setData).toHaveBeenCalled());
    chartMocks.series.setData.mockClear();
    chartMocks.timeScale.setVisibleLogicalRange.mockClear();

    const updated = createDefaultChartSettings();
    updated.symbol.candles.body = { enabled: true, colors: { up: "#123456", down: "#654321" } };
    rerender(<CandlestickChart candles={candles} symbol="BTCUSDT" settings={updated} />);
    await waitFor(() => expect(chartMocks.series.setData).toHaveBeenCalled());
    expect(chartMocks.series.setData.mock.calls[0]?.[0]).toEqual(expect.arrayContaining([
      expect.objectContaining({ time: 1, color: "#123456", open: 100, close: 110 }),
      expect.objectContaining({ time: 2, color: "#654321", open: 110, close: 108 }),
    ]));
    expect(chartMocks.timeScale.setVisibleLogicalRange).toHaveBeenCalledWith(visibleRange);
  });

  it("applies symbol precision and timezone formatting through public chart options", async () => {
    const settings = createDefaultChartSettings();
    settings.symbol.precision = 4;
    settings.symbol.timeZone = "America/Argentina/Buenos_Aires";
    render(<CandlestickChart candles={[]} symbol="BTCUSDT" settings={settings} />);

    await waitFor(() => expect(chartMocks.chart.applyOptions).toHaveBeenCalled());
    const options = chartMocks.chart.applyOptions.mock.calls.at(-1)?.[0] as {
      localization?: { priceFormatter?: ((price: number) => string) | null; timeFormatter?: (time: number) => string };
      timeScale?: { tickMarkFormatter?: (time: number) => string };
    };
    expect(options.localization?.priceFormatter?.(123.456789)).toBe("123.4568");
    expect(options.localization?.timeFormatter?.(Date.UTC(2026, 11, 3, 15, 30) / 1_000)).toContain("12:30");
    expect(options.timeScale?.tickMarkFormatter?.(Date.UTC(2026, 11, 3, 15, 30) / 1_000)).toContain("Dec");
  });

  it("applies canvas, grid, scale and price-line preferences without recreating the chart", async () => {
    const settings = createDefaultChartSettings();
    settings.canvas.background.color = "#ffffff";
    settings.canvas.scaleText = { color: "#112233", fontSize: 14 };
    settings.canvas.grid.horizontal.style = "dotted";
    settings.scales.grid.vertical = false;
    settings.scales.time.visible = false;
    settings.scales.price.position = "left";
    settings.scales.price.mode = "logarithmic";
    settings.scales.price.autoScale = false;
    settings.scales.price.showCurrentPriceLine = false;
    settings.scales.price.showLastValue = false;
    settings.canvas.margins = { top: 0.12, bottom: 0.2 };

    const { unmount, rerender } = render(<CandlestickChart candles={[]} symbol="DOGEUSDT" settings={settings} />);

    await waitFor(() => expect(chartMocks.chart.applyOptions).toHaveBeenCalled());
    expect(chartMocks.chart.applyOptions).toHaveBeenCalledWith(expect.objectContaining({
      layout: expect.objectContaining({
        background: { type: "solid", color: "#ffffff" }, textColor: "#112233", fontSize: 14,
      }),
      grid: {
        vertLines: expect.objectContaining({ visible: false }),
        horzLines: expect.objectContaining({ visible: true, style: LineStyle.Dotted }),
      },
      leftPriceScale: expect.objectContaining({ visible: true }),
      rightPriceScale: expect.objectContaining({ visible: false }),
      timeScale: expect.objectContaining({ visible: false }),
    }));
    expect(chartMocks.chart.priceScale).toHaveBeenCalledWith("left");
    expect(chartMocks.priceScale.applyOptions).toHaveBeenCalledWith(expect.objectContaining({
      mode: PriceScaleMode.Logarithmic,
      autoScale: false,
      scaleMargins: { top: 0.12, bottom: 0.2 },
    }));
    expect(chartMocks.series.applyOptions).toHaveBeenCalledWith(expect.objectContaining({
      priceScaleId: "left", priceLineVisible: false, lastValueVisible: false,
    }));
    expect(chartMocks.createChart).toHaveBeenCalledOnce();

    const updatedSettings = createDefaultChartSettings();
    updatedSettings.canvas.background.color = "#000000";
    rerender(<CandlestickChart candles={[]} symbol="DOGEUSDT" settings={updatedSettings} />);
    await waitFor(() => expect(chartMocks.chart.applyOptions).toHaveBeenCalledTimes(2));
    expect(chartMocks.createChart).toHaveBeenCalledOnce();

    unmount();
    expect(chartMocks.chart.remove).toHaveBeenCalledOnce();
  });
});
