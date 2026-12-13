import { it, expect } from "vitest";
import {
  dashboardSchema,
  template,
  methods,
  progress,
  initials,
  unit,
  newSlot,
} from "./dashboard-model";
it("requires three independent compatible metrics and ordered dates", () => {
  const config = template("general");
  expect(dashboardSchema.safeParse(config).success).toBe(true);
  expect(
    dashboardSchema.safeParse({ ...config, slots: config.slots.slice(0, 2) })
      .success,
  ).toBe(false);
  expect(
    dashboardSchema.safeParse({
      ...config,
      period: "custom",
      from: "2026-03-06",
      to: "2026-03-04",
    }).success,
  ).toBe(false);
  const strength = template("strength");
  expect(dashboardSchema.safeParse(strength).success).toBe(false);
  const exercise = {
    ...newSlot("exercise", "hold"),
    ref: "12345678-0000-4000-8000-000000000001",
    allowed: ["hold"],
  };
  strength.slots[2] = exercise;
  expect(dashboardSchema.safeParse(strength).success).toBe(true);
  expect(unit(exercise)).toBe("s");
  expect(methods("exercise", "weight")).not.toContain("total");
  exercise.field = "weight";
  expect(dashboardSchema.safeParse(strength).success).toBe(false);
});
it("does not turn a deadline into progress", () => {
  const goal = { id: "a", name: "Handstand", deadline: "2026-12-30" };
  expect(progress(goal)).toBeNull();
  expect(progress({ ...goal, target: 60, current: 45 })).toBe(75);
  expect(initials("Élodie Van Damme")).toBe("ÉD");
});
