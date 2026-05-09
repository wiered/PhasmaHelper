import { invoke } from "@tauri-apps/api/core";
import { defaultSettings, validateSettings } from "../domain/settings";
import type { Settings } from "../domain/types";

export const loadSettings = async (): Promise<Settings> => {
  try {
    const saved = await invoke<unknown | null>("load_settings");
    return saved === null ? defaultSettings : validateSettings(saved);
  } catch {
    return defaultSettings;
  }
};

export const saveSettings = async (settings: Settings): Promise<void> => {
  await invoke("save_settings", { settings });
};
