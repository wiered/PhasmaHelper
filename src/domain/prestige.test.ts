import { describe, expect, it } from "vitest";
import bundledCatalog from "../data/bundledCatalog.json";
import { validateCatalog } from "./catalog";
import { calculatePrestige } from "./prestige";

const catalog = validateCatalog(bundledCatalog);

describe("prestige calculator", () => {
  it("calculates xp and approximate games for valid inputs", () => {
    const result = calculatePrestige(catalog.prestige_levels, 50, 2000);
    const level50 = catalog.prestige_levels.find((level) => level.level === 50);
    const maxLevel = catalog.prestige_levels[catalog.prestige_levels.length - 1];

    expect(result.xpNeeded).toBe((maxLevel?.total ?? 0) - (level50?.total ?? 0));
    expect(result.games).toBe(Math.floor(result.xpNeeded / 2000) + 1);
  });

  it("clamps invalid player level to 1", () => {
    const result = calculatePrestige(catalog.prestige_levels, 101, 1000);

    expect(result.playerLevel).toBe(1);
  });

  it("uses default average gain for negative or zero input", () => {
    expect(calculatePrestige(catalog.prestige_levels, 20, -1).averageGain).toBe(1000);
    expect(calculatePrestige(catalog.prestige_levels, 20, 0).averageGain).toBe(1000);
  });

  it("does not assume exactly 100 catalog levels", () => {
    const result = calculatePrestige(
      [
        { level: 1, increment: 0, total: 0 },
        { level: 2, increment: 100, total: 100 },
      ],
      2,
      50,
    );

    expect(result.xpNeeded).toBe(0);
    expect(result.games).toBe(1);
  });
});
