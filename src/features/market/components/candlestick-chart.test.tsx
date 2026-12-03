import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { LineStyle, PriceScaleMode } from "lightweight-charts";
import { createDefaultChartSettings } from "@/features/market/domain/chart-settings/chart-settings.defaults";
import { CandlestickChart } from "./candlestick-chart";

const chartMocks = vi.hoisted(() => {
  const series = { setData: vi.fn(), update: vi.fn(), applyOptions: vi.fn() };
  const priceScale = { applyOptions: vi.fn() };
  const timeScale = { fitContent: vi.fn(), setVisibleLogicalRange: vi.fn() };
  const chart = {
    addSeries: vi.fn(() => series),
    applyOptions: vi.fn(),
    priceScale: vi.fn(() => priceScale),
    timeScale: vi.fn(() => timeScale),
    remove: vi.fn(),
  };
  return { chart, series, priceScale, createChart: vi.fn(() => chart) };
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
