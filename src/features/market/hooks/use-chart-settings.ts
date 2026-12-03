"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { createDefaultChartSettings } from "../domain/chart-settings/chart-settings.defaults";
import { normalizeChartSettings } from "../domain/chart-settings/chart-settings.persistence";
import {
  loadChartSettings,
  saveChartSettings,
  type ChartSettingsLoadResult,
} from "../domain/chart-settings/chart-settings.persistence";
import { CHART_SETTINGS_STORAGE_KEY } from "../domain/chart-settings/chart-settings.types";
import type { ChartSettings } from "../domain/chart-settings/chart-settings.types";

const STORAGE_UNAVAILABLE = "\u0000atlas-storage-unavailable";
const storageSubscribers = new Set<() => void>();

function subscribeToChartSettings(listener: () => void): () => void {
  storageSubscribers.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === CHART_SETTINGS_STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    storageSubscribers.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function getChartSettingsSnapshot(): string | null {
  try {
    return window.localStorage.getItem(CHART_SETTINGS_STORAGE_KEY);
  } catch {
    return STORAGE_UNAVAILABLE;
  }
}

function getServerChartSettingsSnapshot(): string | null {
  return null;
}

function notifyChartSettingsChanged(): void {
  storageSubscribers.forEach((listener) => listener());
}

function readSettingsSnapshot(raw: string | null): ChartSettingsLoadResult {
  if (raw === STORAGE_UNAVAILABLE) {
    return { settings: createDefaultChartSettings(), status: "unavailable", canPersist: false };
  }
  return loadChartSettings({
    getItem: () => raw,
    setItem: () => undefined,
  });
}

export function useChartSettings() {
  const rawSnapshot = useSyncExternalStore(
    subscribeToChartSettings,
    getChartSettingsSnapshot,
    getServerChartSettingsSnapshot,
  );
  const loadResult = useMemo(() => readSettingsSnapshot(rawSnapshot), [rawSnapshot]);
  const [memorySettings, setMemorySettings] = useState<ChartSettings | null>(null);
  const [draft, setDraft] = useState<ChartSettings | null>(null);
  const [persistenceWarning, setPersistenceWarning] = useState<string | null>(
    loadResult.status === "unsupported-version"
      ? "Preferences were saved by a newer Atlas version. They are protected from being overwritten."
      : loadResult.status === "unavailable"
        ? "Browser storage is unavailable. Changes will apply for this session only."
        : null,
  );
  const settings = memorySettings ?? loadResult.settings;
  const activePersistenceWarning = persistenceWarning ?? (
    loadResult.status === "unsupported-version"
      ? "Preferences were saved by a newer Atlas version. They are protected from being overwritten."
      : loadResult.status === "unavailable"
        ? "Browser storage is unavailable. Changes will apply for this session only."
        : null
  );

  const open = useCallback(() => {
    setDraft(normalizeChartSettings(settings));
  }, [settings]);

  const updateDraft = useCallback((nextDraft: ChartSettings) => {
    setDraft((current) => current === null ? null : normalizeChartSettings(nextDraft));
  }, []);

  const persistApplied = useCallback((nextSettings: ChartSettings) => {
    const applied = normalizeChartSettings(nextSettings);
    setMemorySettings(applied);
    try {
      if (saveChartSettings(applied, window.localStorage)) {
        setMemorySettings(null);
        setPersistenceWarning(null);
        notifyChartSettingsChanged();
      } else {
        setPersistenceWarning("Settings were applied, but browser storage could not save them.");
      }
    } catch {
      setPersistenceWarning("Settings were applied, but browser storage is unavailable.");
    }
  }, []);

  const apply = useCallback(() => {
    if (draft === null) return;
    persistApplied(draft);
    setDraft(null);
  }, [draft, persistApplied]);

  const updateApplied = useCallback((nextSettings: ChartSettings) => {
    if (draft !== null) return;
    persistApplied(nextSettings);
  }, [draft, persistApplied]);

  const cancel = useCallback(() => {
    setDraft(null);
  }, []);

  return {
    settings,
    draft,
    isOpen: draft !== null,
    loadStatus: loadResult.status,
    persistenceWarning: activePersistenceWarning,
    open,
    updateDraft,
    apply,
    updateApplied,
    cancel,
  };
}
