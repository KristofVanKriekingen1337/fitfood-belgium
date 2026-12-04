import { expect, it } from "vitest";
import {
  foodMeasurement,
  localClock,
  localDay,
  moveDay,
  summarize,
} from "./model";

const blank = {
  kcal: null,
  protein: null,
  carbs: null,
  fat: null,
  saturated: null,
  unsaturated: null,
};

it("keeps observed zero, partial, missing and planned values distinct", () => {
  const results = summarize([
    {
      status: "consumed",
      values_per_unit: { ...blank, kcal: 0, protein: 2.5 },
      quantity: 1.5,
    },
    { status: "consumed", values_per_unit: { ...blank, kcal: 0 }, quantity: 1 },
    {
      status: "planned",
      values_per_unit: { ...blank, kcal: 200, protein: 3 },
      quantity: 4,
    },
  ]);
  expect(results.kcal).toEqual({ value: 0, partial: false });
  expect(results.protein).toEqual({ value: 3.75, partial: true });
  expect(results.carbs).toEqual({ value: null, partial: true });
  expect(summarize([]).kcal).toEqual({ value: null, partial: false });
});

it("uses the chosen timezone and moves whole local calendar days", () => {
  const date = new Date("2026-03-28T23:15:00Z");
  expect(localDay("Europe/Brussels", date)).toBe("2026-03-29");
  expect(localClock("Europe/Brussels", date)).toBe("00:15");
  expect(moveDay("2026-03-29", 1)).toBe("2026-03-30");
});

it("keeps recorded size weights and direct measurements distinct", () => {
  expect(
    foodMeasurement({
      origin: "food",
      unit: "One sachet",
      components: [{ basis: "g", basis_quantity: 38 }],
    }),
  ).toEqual({ basis: "g", size: 38 });
  expect(
    foodMeasurement({ origin: "food", unit: "ml", components: [] }),
  ).toEqual({ basis: "ml" });
  expect(
    foodMeasurement({ origin: "food", unit: "Old size", components: [] }),
  ).toBeUndefined();
});
