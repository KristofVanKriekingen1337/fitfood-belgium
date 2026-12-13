import { expect, it } from "vitest";
import {
  groupNutrition,
  periodStart,
  nutritionSummary,
  trainingSummary,
  bodySummary,
} from "./model";

it("groups on Monday and excludes missing days from an observed average", () => {
  const facts = [
    { day: "2026-03-29", actual: 10, target: 20, partial: false },
    { day: "2026-03-30", actual: null, target: 100, partial: false },
    { day: "2026-03-31", actual: 0, target: 80, partial: false },
    { day: "2026-04-01", actual: 40, target: 80, partial: true },
  ];
  expect(groupNutrition(facts, "weekly", "average")).toEqual([
    { day: "2026-03-23", actual: 10, target: 20, partial: false },
    {
      day: "2026-03-30",
      actual: 20,
      target: (100 + 80 + 80) / 3,
      partial: true,
    },
  ]);
  expect(periodStart("2026-03-30", "days7")).toBe("2026-03-24");
});

it("summarizes observed days including zero and preserves the final target and partial flag", () => {
  expect(nutritionSummary([])).toEqual({
    average: null,
    target: null,
    count: 0,
    partial: false,
  });
  expect(
    nutritionSummary([
      { day: "2026-03-29", actual: 0, target: 20, partial: false },
      { day: "2026-03-30", actual: 10, target: 30, partial: true },
      { day: "2026-03-31", actual: null, target: 40, partial: false },
    ]),
  ).toEqual({ average: 5, count: 2, target: 40, partial: true });
});

it("counts days with completed sets and excludes prescription-only days", () => {
  expect(
    trainingSummary([{ completed_sets: 0 }, { completed_sets: 3 }]),
  ).toEqual({ sets: 3, active: 1 });
});
it("needs two measured days to show change", () => {
  expect(bodySummary([])).toEqual({ latest: null, change: null });
  expect(bodySummary([{ actual: 72 }])).toEqual({ latest: 72, change: null });
  expect(bodySummary([{ actual: 72 }, { actual: 72 }])).toEqual({
    latest: 72,
    change: 0,
  });
});
