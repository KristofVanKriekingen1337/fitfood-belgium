import { z } from "zod";
import { bodyMetrics } from "@/features/reporting/api";
import { unitFor, type Measurement } from "@/features/training/model";

export const groups = {
  training: [
    "workouts",
    "frequency",
    "adherence",
    "volume",
    "minutes",
    "exercise",
  ],
  nutrition: [
    "kcal",
    "protein",
    "carbs",
    "fat",
    "saturated",
    "unsaturated",
    "water",
    "nutritionRate",
    "logging",
  ],
  body: bodyMetrics,
  habits: ["habits", "habit", "streak", "longest"],
  goals: ["goal", "completed", "active"],
};
export const fields = [
  "reps",
  "weight",
  "added_weight",
  "assistance",
  "hold",
  "duration",
  "distance",
  "left_reps",
  "right_reps",
  "left_weight",
  "right_weight",
];
export function methods(key: string, field = "") {
  if (key === "exercise")
    return [
      "best",
      "latest",
      "average",
      "change",
      ...([
        "reps",
        "left_reps",
        "right_reps",
        "duration",
        "hold",
        "distance",
      ].includes(field)
        ? ["total"]
        : []),
    ];
  if (groups.body.some((m) => m === key))
    return ["latest", "average", "change"];
  if (key === "minutes") return ["total", "average", "latest", "change"];
  if (key === "nutritionRate") return ["percent"];
  if (groups.nutrition.includes(key) && key !== "logging")
    return ["average", "latest", "total", "change", "percent"];
  return ["value"];
}
export function metricKey(key: string) {
  if (groups.body.some((m) => m === key))
    return "reporting.measurements." + key;
  if (key === "water") return "nutrition.water";
  if (groups.nutrition.slice(0, 6).includes(key)) return "food." + key;
  return "coaching.dash." + key;
}
export function newSlot(key: string, field = ""): Slot {
  return { key, calc: methods(key, field)[0]!, field };
}
const slot = z.object({
  key: z.string(),
  calc: z.string(),
  field: z.string().optional(),
  ref: z.guid().optional(),
  label: z.string().optional(),
  allowed: z.array(z.string()).optional(),
});
export type Slot = z.infer<typeof slot>;
export const dashboardSchema = z
  .object({
    slots: z.array(slot).length(3),
    period: z.enum(["7", "14", "30", "90", "all", "custom"]),
    from: z.string().optional(),
    to: z.string().optional(),
    primary: z.union([z.guid(), z.literal("")]).optional(),
  })
  .refine(
    (v) =>
      (v.period !== "custom" ||
        (v.from &&
          v.to &&
          v.from <= v.to &&
          z.iso.date().safeParse(v.from).success &&
          z.iso.date().safeParse(v.to).success)) &&
      v.slots.every(
        (s) =>
          Object.values(groups).flat().includes(s.key) &&
          methods(s.key, s.field).includes(s.calc) &&
          (!["goal", "habit", "longest", "streak", "exercise"].includes(
            s.key,
          ) ||
            s.ref) &&
          (s.key !== "exercise" ||
            (s.field &&
              fields.includes(s.field) &&
              s.allowed?.includes(s.field))),
      ),
  );
export type Config = z.infer<typeof dashboardSchema>;
export function unit(s: Slot) {
  if (
    s.calc === "percent" ||
    [
      "goal",
      "body_fat",
      "adherence",
      "nutritionRate",
      "habits",
      "habit",
      "logging",
    ].includes(s.key)
  )
    return "%";
  if (s.key === "exercise" && s.field)
    return unitFor(s.field as Measurement, false).label;
  if (s.key === "bodyweight") return "kg";
  if (groups.body.some((m) => m === s.key)) return "cm";
  if (s.key === "water") return "ml";
  if (s.key === "kcal") return "kcal";
  if (groups.nutrition.includes(s.key)) return "g";
  if (s.key === "minutes") return "min";
  if (s.key === "volume") return "kg";
  return "";
}
export const catalog: Record<string, string[]> = {
  general: ["workouts", "nutritionRate", "bodyweight"],
  strength: ["workouts", "volume", "exercise"],
  calisthenics: ["workouts", "exercise", "exercise"],
  nutritionPreset: ["kcal", "protein", "nutritionRate"],
  consistency: ["adherence", "habits", "logging"],
};
export function template(id: string): Config {
  return {
    period: "30",
    slots: catalog[id]!.map((key, i) =>
      key === "exercise" && id === "calisthenics"
        ? { ...newSlot(key, i === 1 ? "reps" : "hold"), calc: "total" }
        : newSlot(key),
    ),
  };
}
export type Preset = { id: string; name: string; config: Config };
export type Settings = { preferred: string; items: Preset[] };
export type Item = {
  id: string;
  name: string;
  mine?: boolean;
  category?: string | null;
  description?: string | null;
  target?: number | null;
  current?: number | null;
  kind?: "manual" | "workouts" | null;
  deadline?: string | null;
  outcome?: "completed" | "failed" | null;
  archived?: boolean;
};
export type Snapshot = {
  relationship: string;
  subject: string;
  config: Config;
  metrics: (number | null)[];
  goal: Item | null;
};
export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return [parts[0], parts.length > 1 ? parts.at(-1) : ""]
    .map((s) => Array.from(s ?? "")[0])
    .join("")
    .toUpperCase();
}
export function progress(goal: Item) {
  return goal.target && goal.current != null
    ? Math.round((goal.current / goal.target) * 100)
    : null;
}
