import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { LineStyle, PriceScaleMode } from "lightweight-charts";
import { createDefaultChartSettings } from "@/features/market/domain/chart-settings/chart-settings.defaults";
import { CandlestickChart } from "./candlestick-chart";

const chartMocks = vi.hoisted(() => {
  const series = { setData: vi.fn(), update: vi.fn(), applyOptions: vi.fn() };
  const priceScale = { applyOptions: vi.fn(), width: vi.fn(() => 70) };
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

  it("opens the price scale menu only for a context click inside the active axis", async () => {
    const onPriceScaleContextMenu = vi.fn();
    const { container } = render(<CandlestickChart candles={[]} symbol="BTCUSDT" settings={createDefaultChartSettings()} onPriceScaleContextMenu={onPriceScaleContextMenu} />);
    const chartElement = container.querySelector(".candlestick-chart");
    if (!chartElement) throw new Error("Chart container was not rendered");
    vi.spyOn(chartElement, "getBoundingClientRect").mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, right: 500, bottom: 300, width: 500, height: 300, toJSON: () => ({}),
    });

    fireEvent.contextMenu(chartElement, { clientX: 300, clientY: 120 });
    expect(onPriceScaleContextMenu).not.toHaveBeenCalled();
    fireEvent.contextMenu(chartElement, { clientX: 470, clientY: 120 });
    expect(onPriceScaleContextMenu).toHaveBeenCalledWith({ x: 470, y: 120 });
  });

  it("detects the left price axis after the scale is moved", () => {
    const settings = createDefaultChartSettings();
    settings.scales.price.position = "left";
    const onPriceScaleContextMenu = vi.fn();
    const { container } = render(<CandlestickChart candles={[]} symbol="BTCUSDT" settings={settings} onPriceScaleContextMenu={onPriceScaleContextMenu} />);
    const chartElement = container.querySelector(".candlestick-chart");
    if (!chartElement) throw new Error("Chart container was not rendered");
    vi.spyOn(chartElement, "getBoundingClientRect").mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, right: 500, bottom: 300, width: 500, height: 300, toJSON: () => ({}),
    });
    fireEvent.contextMenu(chartElement, { clientX: 30, clientY: 120 });
    expect(onPriceScaleContextMenu).toHaveBeenCalledWith({ x: 30, y: 120 });
  });

  it("supports Shift+F10 as a keyboard entry to the active price scale menu", () => {
    const onPriceScaleContextMenu = vi.fn();
    const { container } = render(<CandlestickChart candles={[]} symbol="BTCUSDT" settings={createDefaultChartSettings()} onPriceScaleContextMenu={onPriceScaleContextMenu} />);
    const chartElement = container.querySelector(".candlestick-chart");
    if (!chartElement) throw new Error("Chart container was not rendered");
    vi.spyOn(chartElement, "getBoundingClientRect").mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, right: 500, bottom: 300, width: 500, height: 300, toJSON: () => ({}),
    });
    fireEvent.keyDown(chartElement, { key: "F10", shiftKey: true });
    expect(onPriceScaleContextMenu).toHaveBeenCalledWith({ x: 465, y: 100 });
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
