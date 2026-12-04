import { z } from "zod";

export const nutrientKeys = [
  "kcal",
  "protein",
  "carbs",
  "fat",
  "saturated",
  "unsaturated",
] as const;
export type NutrientKey = (typeof nutrientKeys)[number];
export type Nutrients = Record<NutrientKey, number | null>;

export const foodMetrics = [
  "name",
  ...nutrientKeys,
  "protein_per_kcal",
  "carbs_per_kcal",
  "fat_per_kcal",
  "saturated_per_kcal",
  "unsaturated_per_kcal",
  "fat_ratio",
] as const;
export type FoodMetric = (typeof foodMetrics)[number];

export type FoodCategory = { id: string; name_en: string; name_nl: string };
export type Serving = { name: string; quantity: number };
export type PurchaseLink = { retailer: string; url: string };
export type FoodInput = Nutrients & {
  name: string;
  name_en: string | null;
  name_nl: string | null;
  brand: string | null;
  description: string | null;
  category_id: string;
  basis: "g" | "ml";
  servings: Serving[];
  barcodes: string[];
  links: PurchaseLink[];
};
export type Food = FoodInput & {
  id: string;
  creator_id: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

const nutrient = (max: number) => z.number().min(0).max(max).nullable();
export const nutritionInput = z.object({
  kcal: nutrient(9999),
  protein: nutrient(1000),
  carbs: nutrient(1000),
  fat: nutrient(1000),
  saturated: nutrient(1000),
  unsaturated: nutrient(1000),
});

export function balancedFats(item: Nutrients) {
  return (
    item.fat === null ||
    (item.saturated ?? 0) + (item.unsaturated ?? 0) <= item.fat + 0.5
  );
}

export function safeUrl(text: string) {
  try {
    const url = new URL(text);
    return (
      ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export const foodInput = nutritionInput
  .extend({
    name: z.string().trim().min(2).max(120),
    name_en: z.string().trim().max(120).nullable(),
    name_nl: z.string().trim().max(120).nullable(),
    brand: z.string().trim().max(100).nullable(),
    description: z.string().trim().max(1000).nullable(),
    category_id: z.string().min(1),
    basis: z.enum(["g", "ml"]),
    servings: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(60),
          quantity: z.number().min(0.001).max(100000),
        }),
      )
      .max(20)
      .refine(
        (sizes) =>
          new Set(sizes.map(({ name }) => name.toLowerCase())).size ===
          sizes.length,
      ),
    barcodes: z.array(z.string().regex(/^[0-9]{6,18}$/)).max(16),
    links: z
      .array(
        z.object({
          retailer: z.string().trim().min(1).max(80),
          url: z.string().max(500).refine(safeUrl),
        }),
      )
      .max(12),
  })
  .refine(balancedFats, { path: ["fat"], message: "food.invalidFats" });

export function asDecimal(value: string) {
  const cleaned = value.trim();
  if (!cleaned) return null;
  if (!/^\d+(?:[.,]\d{1,3})?$/.test(cleaned)) return Number.NaN;
  return Number(cleaned.replace(",", "."));
}

export function metricValue(
  food: Nutrients,
  metric: Exclude<FoodMetric, "name">,
) {
  if (metric === "fat_ratio") {
    return food.unsaturated === null || !food.saturated
      ? null
      : food.unsaturated / food.saturated;
  }
  if (metric.endsWith("_per_kcal")) {
    const value = food[metric.replace("_per_kcal", "") as NutrientKey];
    return value === null || !food.kcal ? null : (value * 100) / food.kcal;
  }
  return food[metric as NutrientKey];
}

export function localizedFoodName(food: Food, language: string) {
  return (language === "nl" ? food.name_nl : food.name_en) || food.name;
}
