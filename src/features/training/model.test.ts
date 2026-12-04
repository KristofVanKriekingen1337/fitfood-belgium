import { expect, it } from "vitest";
import { completedSets, unitFor } from "./model";
import type { Actual } from "./model";

it("counts explicitly completed sets only, including completed extra sets", () => {
  const exercise: Actual = {
    id: "exercise-row",
    exercise_id: "exercise",
    name_en: "Pull-ups",
    name_nl: null,
    fields: ["reps"],
    rest_seconds: 90,
    sets: [
      { status: "completed", actual: { reps: 8 } },
      { status: "pending", actual: { reps: 12 } },
      { status: "skipped", actual: { reps: 12 } },
      { status: "completed", actual: { reps: 5 } },
    ],
  };
  expect(
    completedSets({ actual: [exercise] }).map((set) => set.actual.reps),
  ).toEqual([8, 5]);
  expect(unitFor("weight", true).multiplier * 100).toBeCloseTo(220.46, 2);
});
