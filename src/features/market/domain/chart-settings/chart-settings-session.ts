import { createDefaultChartSettings } from "./chart-settings.defaults";
import { normalizeChartSettings } from "./chart-settings.persistence";
import type { ChartSettings } from "./chart-settings.types";

export interface ChartSettingsSession {
  applied: ChartSettings;
  draft: ChartSettings | null;
}

export function createChartSettingsSession(settings: ChartSettings = createDefaultChartSettings()): ChartSettingsSession {
  return { applied: normalizeChartSettings(settings), draft: null };
}

export function openChartSettingsDraft(session: ChartSettingsSession): ChartSettingsSession {
  return { ...session, draft: normalizeChartSettings(session.applied) };
}

export function updateChartSettingsDraft(session: ChartSettingsSession, draft: ChartSettings): ChartSettingsSession {
  if (session.draft === null) return session;
  return { ...session, draft: normalizeChartSettings(draft) };
}

export function applyChartSettingsDraft(session: ChartSettingsSession): ChartSettingsSession {
  if (session.draft === null) return session;
  return { applied: normalizeChartSettings(session.draft), draft: null };
}

export function cancelChartSettingsDraft(session: ChartSettingsSession): ChartSettingsSession {
  return session.draft === null ? session : { ...session, draft: null };
}
