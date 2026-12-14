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

export const extraKeys = ["fiber", "sugar", "salt"] as const;
export const catalogKeys = [...nutrientKeys, ...extraKeys] as const;
export type CatalogKey = (typeof catalogKeys)[number];
export type CatalogNutrition = Record<CatalogKey, number | null>;
export const foodMetrics = [
  "name",
  ...catalogKeys,
  "protein_per_kcal",
  "carbs_per_kcal",
  "fat_per_kcal",
  "saturated_per_kcal",
  "unsaturated_per_kcal",
  "fat_ratio",
] as const;
export type FoodMetric = (typeof foodMetrics)[number];

export type FoodCategory = {
  id: string;
  name_en: string;
  name_nl: string;
  mapped_to?: string | null;
};
export type Serving = { name: string; quantity: number };
export type PurchaseLink = { retailer: string; url: string };
export type FoodInput = CatalogNutrition & {
  reference_amount: number;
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
      /^https?:\/\/[a-z\d][a-z\d.-]*(?::\d{1,5})?(?:[/?#]|$)/i.test(text) &&
      !/[\s\\]/.test(text) &&
      url.hostname
        .split(".")
        .every((label) => /^[a-z\d](?:[a-z\d-]*[a-z\d])?$/i.test(label)) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export const foodInput = z
  .object(
    Object.fromEntries(
      catalogKeys.map((key) => [key, nutrient(9999000)]),
    ) as Record<CatalogKey, ReturnType<typeof nutrient>>,
  )
  .extend({
    reference_amount: z.number().min(0.001).max(100000),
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
          retailer: z.string().trim().max(80),
          url: z.string().max(500).refine(safeUrl),
        }),
      )
      .max(12),
  })
  .superRefine((item, ctx) => {
    for (const key of catalogKeys) {
      const value = item[key];
      if (
        value !== null &&
        value * 100 >
          (key === "kcal" ? 9999 : 1000) * item.reference_amount + 1e-8
      )
        ctx.addIssue({
          code: "custom",
          message: "food.invalidNumber",
          path: [key],
        });
    }
    const { fat, saturated, unsaturated } = item;
    if (fat === null) return;
    if (
      (saturated !== null && saturated > fat) ||
      (unsaturated !== null && unsaturated > fat) ||
      (saturated !== null &&
        unsaturated !== null &&
        saturated + unsaturated >
          fat + Math.min(0.5, item.reference_amount * 0.005) + 1e-9)
    )
      ctx.addIssue({
        code: "custom",
        path: ["fat"],
        message: "food.invalidFats",
      });
  });

export function portionValue(value: number | null | undefined, amount: number) {
  return value == null ? null : Number(((value * amount) / 100).toFixed(3));
}

export function categoryFor(categories: FoodCategory[], id: string) {
  const entry = categories.find((c) => c.id === id);
  return entry?.mapped_to
    ? categories.find((c) => c.id === entry.mapped_to)
    : entry;
}

export function asDecimal(value: string) {
  const cleaned = value.trim();
  if (!cleaned) return null;
  if (!/^\d+(?:[.,]\d{1,3})?$/.test(cleaned)) return Number.NaN;
  return Number(cleaned.replace(",", "."));
}

export function metricValue(
  food: Nutrients & Partial<CatalogNutrition>,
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
  return food[metric as CatalogKey] ?? null;
}

export function localizedFoodName(food: Food, language: string) {
  return (language === "nl" ? food.name_nl : food.name_en) || food.name;
}
