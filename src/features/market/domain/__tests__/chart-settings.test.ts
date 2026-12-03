import { describe, expect, it } from "vitest";
import { createDefaultChartSettings } from "../chart-settings/chart-settings.defaults";
import {
  CHART_SETTINGS_STORAGE_KEY,
  CHART_SETTINGS_VERSION,
} from "../chart-settings/chart-settings.types";
import {
  loadChartSettings,
  normalizeChartSettings,
  saveChartSettings,
  serializeChartSettings,
  type ChartSettingsStorage,
} from "../chart-settings/chart-settings.persistence";
import {
  applyChartSettingsDraft,
  cancelChartSettingsDraft,
  createChartSettingsSession,
  openChartSettingsDraft,
  updateChartSettingsDraft,
} from "../chart-settings/chart-settings-session";

function createStorage(initial: string | null = null): ChartSettingsStorage & { value: string | null } {
  return {
    value: initial,
    getItem(key) {
      expect(key).toBe(CHART_SETTINGS_STORAGE_KEY);
      return this.value;
    },
    setItem(key, value) {
      expect(key).toBe(CHART_SETTINGS_STORAGE_KEY);
      this.value = value;
    },
  };
}

describe("chart settings defaults and normalization", () => {
  it("provides independent defaults aligned with the existing chart appearance", () => {
    const first = createDefaultChartSettings();
    const second = createDefaultChartSettings();
    first.canvas.background.color = "#ffffff";

    expect(second).toMatchObject({
      version: CHART_SETTINGS_VERSION,
      symbol: { timeZone: "UTC", precision: "auto" },
      scales: { price: { position: "right", mode: "normal", autoScale: true } },
      canvas: {
        background: { type: "solid", color: "#131722" },
        scaleText: { color: "#787b86", fontSize: 11 },
        margins: { top: 0.08, bottom: 0.22 },
      },
      trading: {}, alerts: {}, events: {},
    });
  });

  it("merges missing fields with defaults and normalizes valid overrides", () => {
    const settings = normalizeChartSettings({
      symbol: { precision: 4, timeZone: "America/Argentina/Buenos_Aires" },
      canvas: { background: { color: "#FFFFFF" }, margins: { top: 0.2, bottom: 0.3 } },
      scales: { price: { mode: "logarithmic", position: "left" }, grid: { horizontal: false } },
    });

    expect(settings.symbol).toMatchObject({ precision: 4, timeZone: "America/Argentina/Buenos_Aires" });
    expect(settings.canvas).toMatchObject({
      background: { color: "#ffffff" },
      margins: { top: 0.2, bottom: 0.3 },
    });
    expect(settings.scales).toMatchObject({
      price: { mode: "logarithmic", position: "left", autoScale: true },
      grid: { horizontal: false, vertical: true },
    });
    expect(settings.statusLine.showOhlc).toBe(true);
  });

  it("rejects invalid colors, time zones, precision and enum values without discarding valid fields", () => {
    const settings = normalizeChartSettings({
      symbol: { precision: 99, timeZone: "Mars/Olympus" },
      canvas: {
        background: { color: "url(javascript:alert(1))" },
        scaleText: { fontSize: 99, color: "red" },
        watermark: { opacity: 9, mode: "remote" },
      },
      scales: { price: { mode: "unsupported", position: "center" } },
    });

    expect(settings.symbol).toMatchObject({ precision: "auto", timeZone: "UTC" });
    expect(settings.canvas).toMatchObject({
      background: { color: "#131722" },
      scaleText: { color: "#787b86", fontSize: 18 },
      watermark: { opacity: 1, mode: "atlas" },
    });
    expect(settings.scales.price).toMatchObject({ mode: "normal", position: "right" });
  });

  it("clamps margins and prevents the chart drawing area from collapsing", () => {
    const settings = normalizeChartSettings({ canvas: { margins: { top: 0.8, bottom: 0.8 } } });
    expect(settings.canvas.margins).toEqual({ top: 0.4, bottom: 0.3 });
    expect(settings.canvas.margins.top + settings.canvas.margins.bottom).toBeLessThanOrEqual(0.7);
  });
});

describe("chart settings persistence", () => {
  it("loads defaults when storage is empty", () => {
    const result = loadChartSettings(createStorage());
    expect(result.status).toBe("empty");
    expect(result.canPersist).toBe(true);
    expect(result.settings).toEqual(createDefaultChartSettings());
  });

  it("serializes and restores the complete versioned settings model", () => {
    const storage = createStorage();
    const settings = createDefaultChartSettings();
    settings.symbol.candles.body.enabled = true;
    settings.symbol.candles.body.colors.up = "#123456";
    settings.canvas.watermark.opacity = 0.45;

    expect(saveChartSettings(settings, storage)).toBe(true);
    const result = loadChartSettings(storage);
    expect(result.status).toBe("loaded");
    expect(result.settings).toEqual(settings);
    expect(JSON.parse(serializeChartSettings(settings))).toMatchObject({ version: CHART_SETTINGS_VERSION });
  });

  it("migrates an unversioned legacy preference object without losing supported values", () => {
    const storage = createStorage(JSON.stringify({
      symbol: { timezone: "America/Argentina/Buenos_Aires", precision: 3 },
      canvas: {
        backgroundColor: "#20242f",
        showHorizontalGridLines: false,
        showVerticalGridLines: true,
        topMargin: 0.12,
        bottomMargin: 0.18,
      },
    }));
    const result = loadChartSettings(storage);

    expect(result.status).toBe("migrated");
    expect(result.settings).toMatchObject({
      version: CHART_SETTINGS_VERSION,
      symbol: { timeZone: "America/Argentina/Buenos_Aires", precision: 3 },
      canvas: { background: { color: "#20242f" }, margins: { top: 0.12, bottom: 0.18 } },
      scales: { grid: { horizontal: false, vertical: true } },
    });
  });

  it("recovers from malformed JSON and unsupported legacy versions", () => {
    expect(loadChartSettings(createStorage("{bad json")).status).toBe("invalid");
    expect(loadChartSettings(createStorage(JSON.stringify([1, 2]))).status).toBe("invalid");
    expect(loadChartSettings(createStorage(JSON.stringify({ version: -1 }))).status).toBe("invalid");
  });

  it("does not overwrite preferences written by a newer application version", () => {
    const futureSettings = JSON.stringify({ version: CHART_SETTINGS_VERSION + 1, future: { enabled: true } });
    const storage = createStorage(futureSettings);
    const loaded = loadChartSettings(storage);

    expect(loaded.status).toBe("unsupported-version");
    expect(loaded.canPersist).toBe(false);
    expect(saveChartSettings(createDefaultChartSettings(), storage)).toBe(false);
    expect(storage.value).toBe(futureSettings);
  });

  it("handles storage access failures without throwing", () => {
    const storage: ChartSettingsStorage = {
      getItem: () => { throw new Error("Storage disabled"); },
      setItem: () => { throw new Error("Storage disabled"); },
    };
    expect(loadChartSettings(storage)).toMatchObject({ status: "unavailable", canPersist: false });
    expect(saveChartSettings(createDefaultChartSettings(), storage)).toBe(false);
  });
});

describe("chart settings draft lifecycle", () => {
  it("keeps changes in a draft until apply is explicitly selected", () => {
    const session = openChartSettingsDraft(createChartSettingsSession());
    const draft = createDefaultChartSettings();
    draft.canvas.background.color = "#ffffff";
    const edited = updateChartSettingsDraft(session, draft);

    expect(edited.applied.canvas.background.color).toBe("#131722");
    expect(edited.draft?.canvas.background.color).toBe("#ffffff");

    const applied = applyChartSettingsDraft(edited);
    expect(applied.applied.canvas.background.color).toBe("#ffffff");
    expect(applied.draft).toBeNull();
  });

  it("discards pending changes on cancel and preserves the applied settings", () => {
    const session = openChartSettingsDraft(createChartSettingsSession());
    const draft = createDefaultChartSettings();
    draft.canvas.background.color = "#ffffff";
    const edited = updateChartSettingsDraft(session, draft);
    const cancelled = cancelChartSettingsDraft(edited);

    expect(cancelled.applied.canvas.background.color).toBe("#131722");
    expect(cancelled.draft).toBeNull();
  });

  it("does not mutate or apply draft changes when no edit session is open", () => {
    const session = createChartSettingsSession();
    const draft = createDefaultChartSettings();
    draft.canvas.background.color = "#ffffff";

    expect(updateChartSettingsDraft(session, draft)).toBe(session);
    expect(applyChartSettingsDraft(session)).toBe(session);
    expect(cancelChartSettingsDraft(session)).toBe(session);
  });
});
