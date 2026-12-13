import { expect, it } from "vitest";
import { achievementStats } from "./achievement-stats";

it("counts awarded XP independently of current badge values and handles level boundaries", () => {
  const badge = {
    id: "ten_workouts",
    points: 75,
    threshold: 10,
    progress: 11,
    unlocked: true,
    earned_xp: 100,
  };
  expect(achievementStats([])).toEqual({
    xp: 0,
    level: 1,
    levelProgress: 0,
    unlocked: 0,
    locked: 0,
  });
  expect(
    achievementStats([
      badge,
      {
        ...badge,
        id: "hundred_workouts",
        threshold: 100,
        unlocked: false,
        earned_xp: 0,
      },
    ]),
  ).toEqual({ xp: 100, level: 2, levelProgress: 0, unlocked: 1, locked: 1 });
  expect(achievementStats([{ ...badge, earned_xp: 25 }]).levelProgress).toBe(
    25,
  );
});
