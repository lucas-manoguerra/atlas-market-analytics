import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createDefaultChartSettings } from "../domain/chart-settings/chart-settings.defaults";
import { CHART_SETTINGS_STORAGE_KEY } from "../domain/chart-settings/chart-settings.types";
import { useChartSettings } from "./use-chart-settings";

afterEach(() => localStorage.clear());

describe("useChartSettings", () => {
  it("loads saved settings and persists only when a draft is applied", async () => {
    const saved = createDefaultChartSettings();
    saved.canvas.background.color = "#20242f";
    localStorage.setItem(CHART_SETTINGS_STORAGE_KEY, JSON.stringify(saved));
    const { result } = renderHook(() => useChartSettings());

    await waitFor(() => expect(result.current.loadStatus).toBe("loaded"));
    expect(result.current.settings.canvas.background.color).toBe("#20242f");

    act(() => result.current.open());
    const draft = createDefaultChartSettings();
    draft.canvas.background.color = "#ffffff";
    act(() => result.current.updateDraft(draft));
    expect(result.current.settings.canvas.background.color).toBe("#20242f");
    expect(result.current.draft?.canvas.background.color).toBe("#ffffff");

    act(() => result.current.apply());
    expect(result.current.settings.canvas.background.color).toBe("#ffffff");
    expect(result.current.draft).toBeNull();
    expect(JSON.parse(localStorage.getItem(CHART_SETTINGS_STORAGE_KEY) ?? "{}")).toMatchObject({
      version: 1, canvas: { background: { color: "#ffffff" } },
    });
  });

  it("persists direct scale actions without opening a draft", async () => {
    const { result } = renderHook(() => useChartSettings());
    await waitFor(() => expect(result.current.loadStatus).toBe("empty"));
    const next = createDefaultChartSettings();
    next.scales.price.mode = "percentage";
    next.scales.price.autoScale = false;
    act(() => result.current.updateApplied(next));

    expect(result.current.draft).toBeNull();
    expect(result.current.settings.scales.price).toMatchObject({ mode: "percentage", autoScale: false });
    expect(JSON.parse(localStorage.getItem(CHART_SETTINGS_STORAGE_KEY) ?? "{}")).toMatchObject({
      scales: { price: { mode: "percentage", autoScale: false } },
    });
  });

  it("discards cancelled changes without persisting them", async () => {
    const { result } = renderHook(() => useChartSettings());
    await waitFor(() => expect(result.current.loadStatus).toBe("empty"));
    act(() => result.current.open());
    const draft = createDefaultChartSettings();
    draft.canvas.background.color = "#ffffff";
    act(() => result.current.updateDraft(draft));
    act(() => result.current.cancel());

    expect(result.current.settings.canvas.background.color).toBe("#131722");
    expect(result.current.draft).toBeNull();
    expect(localStorage.getItem(CHART_SETTINGS_STORAGE_KEY)).toBeNull();
  });

  it("protects future-version preferences from direct chart scale actions", async () => {
    const future = JSON.stringify({ version: 2, future: { retained: true } });
    localStorage.setItem(CHART_SETTINGS_STORAGE_KEY, future);
    const { result } = renderHook(() => useChartSettings());
    await waitFor(() => expect(result.current.loadStatus).toBe("unsupported-version"));
    const next = createDefaultChartSettings();
    next.scales.price.mode = "logarithmic";
    act(() => result.current.updateApplied(next));
    expect(result.current.settings.scales.price.mode).toBe("logarithmic");
    expect(localStorage.getItem(CHART_SETTINGS_STORAGE_KEY)).toBe(future);
  });

  it("does not overwrite a preference created by a newer schema version", async () => {
    const future = JSON.stringify({ version: 2, future: { retained: true } });
    localStorage.setItem(CHART_SETTINGS_STORAGE_KEY, future);
    const { result } = renderHook(() => useChartSettings());

    await waitFor(() => expect(result.current.loadStatus).toBe("unsupported-version"));
    expect(result.current.persistenceWarning).toMatch(/newer Atlas version/);
    act(() => result.current.open());
    const draft = createDefaultChartSettings();
    draft.canvas.background.color = "#ffffff";
    act(() => result.current.updateDraft(draft));
    act(() => result.current.apply());

    expect(result.current.settings.canvas.background.color).toBe("#ffffff");
    expect(localStorage.getItem(CHART_SETTINGS_STORAGE_KEY)).toBe(future);
    expect(result.current.persistenceWarning).toMatch(/could not save/);
  });
});
