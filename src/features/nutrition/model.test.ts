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

it("keeps portions separate from actual amounts and reads earlier diary entries", () => {
  const legacy = {
    origin: "food",
    quantity: 2,
    portion_count: null,
    portion_size: null,
  } as const;
  expect(
    foodMeasurement({
      ...legacy,
      unit: "One sachet",
      components: [{ basis: "g", basis_quantity: 38 }],
    }),
  ).toEqual({ basis: "g", amount: 76, count: 2, sizeName: "One sachet" });
  expect(
    foodMeasurement({ ...legacy, unit: "ml", components: [], quantity: 250 }),
  ).toEqual({ basis: "ml", amount: 250, count: null, sizeName: null });
  expect(
    foodMeasurement({
      ...legacy,
      unit: "g",
      components: [],
      quantity: 85,
      portion_count: 2.5,
      portion_size: "One sachet",
    }),
  ).toEqual({ basis: "g", amount: 85, count: 2.5, sizeName: "One sachet" });
  expect(
    foodMeasurement({ ...legacy, unit: "Old size", components: [] }),
  ).toBeUndefined();
});
