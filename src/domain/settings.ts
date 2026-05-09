import type { Settings } from "./types";

export const defaultSettings: Settings = {
  plain_text: false,
  appearance: "dark",
  color_theme: "blue",
  ghosts_window_alpha: 0.8,
  cursed_items_window_alpha: 0.8,
};

export type SettingsAction =
  | { type: "replace"; settings: Settings }
  | { type: "setPlainText"; value: boolean }
  | { type: "setAppearance"; value: Settings["appearance"] }
  | { type: "setGhostsWindowAlpha"; value: number }
  | { type: "setCursedItemsWindowAlpha"; value: number };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const normalizeAppearance = (value: unknown): Settings["appearance"] => {
  if (typeof value !== "string") {
    return defaultSettings.appearance;
  }

  const normalized = value.toLowerCase();
  if (normalized === "system" || normalized === "dark" || normalized === "light") {
    return normalized;
  }

  return defaultSettings.appearance;
};

const normalizeBoolean = (value: unknown, fallback: boolean) => {
  if (typeof value === "boolean") {
    return value;
  }
  if (value === 0 || value === "0") {
    return false;
  }
  if (value === 1 || value === "1") {
    return true;
  }
  return fallback;
};

const normalizeAlpha = (value: unknown, fallback: number) => {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) {
    return fallback;
  }
  return Math.min(1, Math.max(0.2, numeric));
};

export const validateSettings = (value: unknown): Settings => {
  if (!isRecord(value)) {
    return defaultSettings;
  }

  return {
    plain_text: normalizeBoolean(value.plain_text, defaultSettings.plain_text),
    appearance: normalizeAppearance(value.appearance),
    color_theme:
      typeof value.color_theme === "string" && value.color_theme.trim() !== ""
        ? value.color_theme
        : defaultSettings.color_theme,
    ghosts_window_alpha: normalizeAlpha(
      value.ghosts_window_alpha,
      defaultSettings.ghosts_window_alpha,
    ),
    cursed_items_window_alpha: normalizeAlpha(
      value.cursed_items_window_alpha,
      defaultSettings.cursed_items_window_alpha,
    ),
  };
};

export const settingsReducer = (
  state: Settings,
  action: SettingsAction,
): Settings => {
  switch (action.type) {
    case "replace":
      return action.settings;
    case "setPlainText":
      return { ...state, plain_text: action.value };
    case "setAppearance":
      return { ...state, appearance: action.value };
    case "setGhostsWindowAlpha":
      return { ...state, ghosts_window_alpha: normalizeAlpha(action.value, state.ghosts_window_alpha) };
    case "setCursedItemsWindowAlpha":
      return {
        ...state,
        cursed_items_window_alpha: normalizeAlpha(action.value, state.cursed_items_window_alpha),
      };
  }
};
