import type { Achievement } from "./api";

export const xpPerLevel = 100;

export function achievementStats(rows: Achievement[]) {
  const xp = rows.reduce((total, row) => total + row.earned_xp, 0);
  const unlocked = rows.filter((row) => row.unlocked).length;
  return {
    xp,
    level: 1 + Math.floor(xp / xpPerLevel),
    levelProgress: xp % xpPerLevel,
    unlocked,
    locked: rows.length - unlocked,
  };
}
