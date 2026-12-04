import { expect, it } from "vitest";
import { asDecimal, balancedFats, metricValue, safeUrl } from "./model";

const example = {
  kcal: 200,
  protein: 15,
  carbs: null,
  fat: 10,
  saturated: 2,
  unsaturated: 8,
};

it("preserves unknown nutrients, prevents division by zero and checks reported fats", () => {
  expect(metricValue(example, "protein_per_kcal")).toBe(7.5);
  expect(metricValue(example, "fat_ratio")).toBe(4);
  expect(metricValue({ ...example, kcal: 0 }, "protein_per_kcal")).toBeNull();
  expect(metricValue({ ...example, saturated: 0 }, "fat_ratio")).toBeNull();
  expect(metricValue(example, "carbs_per_kcal")).toBeNull();
  expect(balancedFats({ ...example, fat: 9.5 })).toBe(true);
  expect(balancedFats({ ...example, fat: 9.4 })).toBe(false);
});

it("reads localized decimals and only accepts safe purchase link schemes", () => {
  expect(asDecimal("1,25")).toBe(1.25);
  expect(asDecimal("")).toBeNull();
  expect(asDecimal("1,2.5")).toBeNaN();
  expect(safeUrl("javascript:alert(1)")).toBe(false);
  expect(safeUrl("https://example.test/")).toBe(true);
});
