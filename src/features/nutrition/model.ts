import { nutrientKeys } from "@/features/food/model";
import type { NutrientKey, Nutrients } from "@/features/food/model";

export const diaryDayTagOptions = [
  "sick",
  "cheat_day",
  "work_event",
  "other",
] as const;
export type DiaryDayTag = (typeof diaryDayTagOptions)[number];

export type DiaryDraft = {
  logged_on: string;
  logged_time: string;
  title?: string;
  notes: string;
  category?: string;
  status: "planned" | "consumed";
  quantity: number;
  origin: "food" | "meal" | "custom";
  food_id?: string | null;
  meal_id?: string | null;
  unit?: string;
  values_per_unit?: Nutrients;
  portion_count?: number;
  portion_size?: string | null;
};

export type DiaryEntry = Required<
  Omit<DiaryDraft, "category" | "portion_count" | "portion_size">
> & {
  id: string;
  owner_id: string;
  actor_id: string | null;
  timezone: string;
  components: unknown[];
  created_at: string;
  updated_at: string;
  category: string | null;
  portion_count: number | null;
  portion_size: string | null;
};

export function foodMeasurement(
  entry: Pick<
    DiaryEntry,
    | "origin"
    | "unit"
    | "components"
    | "quantity"
    | "portion_count"
    | "portion_size"
  >,
):
  | {
      basis: "g" | "ml";
      amount: number;
      count: number | null;
      sizeName: string | null;
    }
  | undefined {
  if (entry.origin !== "food") return;
  if (entry.unit === "g" || entry.unit === "ml") {
    return {
      basis: entry.unit,
      amount: entry.quantity,
      count: entry.portion_count ?? null,
      sizeName: entry.portion_size ?? null,
    };
  }
  const component = entry.components[0];
  if (
    component &&
    typeof component === "object" &&
    "basis" in component &&
    (component.basis === "g" || component.basis === "ml") &&
    "basis_quantity" in component &&
    typeof component.basis_quantity === "number" &&
    Number.isFinite(component.basis_quantity) &&
    component.basis_quantity > 0
  ) {
    return {
      basis: component.basis,
      amount: entry.quantity * component.basis_quantity,
      count: entry.quantity,
      sizeName: entry.unit,
    };
  }
}

export type MealIngredient = { food_id: string; quantity: number };
export type Meal = {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  portions: number;
  ingredients: MealIngredient[];
  shared: boolean;
  created_at: string;
  updated_at: string;
};

export type WaterEntry = {
  id: string;
  owner_id: string;
  logged_on: string;
  millilitres: number;
  created_at: string;
};
export type Targets = Nutrients & { water: number | null };
export type TargetRevision = {
  revision: number;
  owner_id: string;
  effective_on: string;
  targets: Targets;
  previous: Targets | null;
  actor_id: string | null;
  reason: string | null;
  created_at: string;
};

export function localDay(timeZone: string, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: "year" | "month" | "day") =>
    parts.find((part) => part.type === type)?.value;
  return [value("year"), value("month"), value("day")].join("-");
}

export function localClock(timeZone: string, date = new Date()) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export function moveDay(day: string, amount: number) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function summarize(
  entries: Pick<DiaryEntry, "status" | "quantity" | "values_per_unit">[],
) {
  const consumed = entries.filter((entry) => entry.status === "consumed");
  return Object.fromEntries(
    nutrientKeys.map((key) => {
      const known = consumed.filter(
        ({ values_per_unit }) => values_per_unit[key] !== null,
      );
      const value = known.length
        ? known.reduce(
            (total, entry) =>
              total + (entry.values_per_unit[key] ?? 0) * entry.quantity,
            0,
          )
        : null;
      return [key, { value, partial: known.length !== consumed.length }];
    }),
  ) as Record<NutrientKey, { value: number | null; partial: boolean }>;
}
