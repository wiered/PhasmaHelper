import { describe, expect, it } from "vitest";
import { defaultSettings, validateSettings } from "./settings";

describe("settings", () => {
  it("falls back to defaults for missing settings", () => {
    expect(validateSettings(null)).toEqual(defaultSettings);
  });

  it("normalizes legacy and invalid setting values", () => {
    expect(
      validateSettings({
        plain_text: "1",
        appearance: "Light",
        color_theme: "green",
        ghosts_window_alpha: 5,
        cursed_items_window_alpha: "invalid",
      }),
    ).toEqual({
      plain_text: true,
      appearance: "light",
      color_theme: "green",
      ghosts_window_alpha: 1,
      cursed_items_window_alpha: 0.8,
    });
  });
});
