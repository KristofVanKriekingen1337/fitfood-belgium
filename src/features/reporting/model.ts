import { moveDay } from "@/features/nutrition/model";
import type { NutritionDay } from "./api";

export const datePresets = [
  "today",
  "days7",
  "days30",
  "days90",
  "month",
  "year",
  "custom",
] as const;
export type DatePreset = (typeof datePresets)[number];
export type Group = "daily" | "weekly" | "monthly" | "yearly";
type Aggregation = "average" | "sum";

export function periodStart(
  today: string,
  preset: Exclude<DatePreset, "custom">,
) {
  switch (preset) {
    case "today":
      return today;
    case "days7":
      return moveDay(today, -6);
    case "days30":
      return moveDay(today, -29);
    case "days90":
      return moveDay(today, -89);
    case "month":
      return today.slice(0, 7) + "-01";
    case "year":
      return today.slice(0, 4) + "-01-01";
  }
}

function firstDay(day: string, group: Group) {
  if (group === "daily") return day;
  if (group === "weekly") {
    const weekday = new Date(day + "T12:00:00Z").getUTCDay();
    return moveDay(day, -(weekday + 6) % 7);
  }
  return group === "monthly"
    ? day.slice(0, 7) + "-01"
    : day.slice(0, 4) + "-01-01";
}

export function groupNutrition(
  rows: NutritionDay[],
  group: Group,
  aggregation: Aggregation,
): NutritionDay[] {
  if (group === "daily") return rows;
  const buckets = new Map<string, NutritionDay[]>();
  for (const row of rows) {
    const bucket = firstDay(row.day, group);
    const observations = buckets.get(bucket) ?? [];
    observations.push(row);
    buckets.set(bucket, observations);
  }
  function aggregate(values: (number | null)[]) {
    const known = values.filter((value) => value !== null);
    if (!known.length) return null;
    const total = known.reduce((sum, value) => sum + value, 0);
    return aggregation === "average" ? total / known.length : total;
  }
  return [...buckets.entries()].map(([day, values]) => ({
    day,
    actual: aggregate(values.map((value) => value.actual)),
    target: aggregate(values.map((value) => value.target)),
    partial: values.some((value) => value.partial),
  }));
}
