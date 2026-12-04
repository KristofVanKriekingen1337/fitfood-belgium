import { expect, it } from "vitest";
import { groupNutrition, periodStart } from "./model";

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
