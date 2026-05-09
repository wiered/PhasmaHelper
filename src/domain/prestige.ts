import type { PrestigeLevel } from "./types";

export type PrestigeCalculation = {
  playerLevel: number;
  averageGain: number;
  xpNeeded: number;
  games: number;
};

const DEFAULT_AVERAGE_GAIN = 1000;

export const calculatePrestige = (
  prestigeLevels: PrestigeLevel[],
  rawPlayerLevel: number,
  rawAverageGain: number,
): PrestigeCalculation => {
  const sortedLevels = [...prestigeLevels].sort((a, b) => a.level - b.level);
  const maxLevel = sortedLevels[sortedLevels.length - 1];

  if (maxLevel === undefined) {
    return {
      playerLevel: 1,
      averageGain: DEFAULT_AVERAGE_GAIN,
      xpNeeded: 0,
      games: 1,
    };
  }

  const hasLevel = (level: number) =>
    Number.isInteger(level) &&
    level >= 1 &&
    level <= 100 &&
    sortedLevels.some((entry) => entry.level === level);
  const playerLevel = hasLevel(rawPlayerLevel) ? rawPlayerLevel : 1;
  const averageGain =
    Number.isFinite(rawAverageGain) && rawAverageGain > 0
      ? rawAverageGain
      : DEFAULT_AVERAGE_GAIN;
  const playerLevelData =
    sortedLevels.find((entry) => entry.level === playerLevel) ?? sortedLevels[0];
  const xpNeeded = Math.max(0, maxLevel.total - playerLevelData.total);

  return {
    playerLevel,
    averageGain,
    xpNeeded,
    games: Math.floor(xpNeeded / averageGain) + 1,
  };
};
