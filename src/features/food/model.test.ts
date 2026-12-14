import { expect, it } from "vitest";
import {
  asDecimal,
  foodInput,
  portionValue,
  balancedFats,
  metricValue,
  safeUrl,
} from "./model";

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

it("validates the label before converting portions and leaves omitted nutrients unknown", () => {
  const label = {
    ...example,
    name: "Apple",
    category_id: "fruit",
    name_en: null,
    name_nl: null,
    brand: null,
    description: null,
    basis: "g",
    reference_amount: 30,
    fat: 1,
    saturated: 0.5,
    unsaturated: 0.65,
    fiber: null,
    sugar: 0,
    salt: null,
    servings: [{ name: "Slice", quantity: 25 }],
    links: [{ retailer: "", url: "https://shop.example/" }],
    barcodes: ["00012345"],
  };
  expect(foodInput.parse(label)).toEqual(label);
  expect(portionValue(null, 20)).toBeNull();
  expect(portionValue(0, 20)).toBe(0);
  expect(portionValue(28.4, 30)).toBe(8.52);
  for (const invalid of [
    { name: "" },
    { category_id: "" },
    { reference_amount: 0 },
    { unsaturated: 0.651 },
    { saturated: 1.01, unsaturated: null },
    { unsaturated: 1.01, saturated: null },
    { fiber: -0.1 },
    { links: [{ retailer: "", url: "https://user@host" }] },
    { servings: [{ name: "Cup", quantity: -1 }] },
  ]) {
    expect(foodInput.safeParse({ ...label, ...invalid }).success).toBe(false);
  }
});
