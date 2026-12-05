import { backend, result } from "@/shared/backend";
import type { NutrientKey } from "@/features/food/model";
import type { Measurement } from "@/features/training/model";

export type NutritionMetric = NutrientKey | "water";
export type NutritionDay = {
  day: string;
  actual: number | null;
  target: number | null;
  partial: boolean;
};
export type TrainingDay = {
  day: string;
  actual: number | null;
  target: number | null;
  best_set: number | null;
  completed_sets: number;
};
export type RecordPoint = {
  day: string;
  value: number;
  workout_id: string;
  exercise_index: number;
  set_index: number;
};

export const bodyMetrics = [
  "bodyweight",
  "body_fat",
  "height",
  "neck",
  "shoulder",
  "chest",
  "waist",
  "hip",
  "left_arm",
  "right_arm",
  "left_forearm",
  "right_forearm",
  "left_thigh",
  "right_thigh",
  "left_calf",
  "right_calf",
] as const;
export type BodyMetric = (typeof bodyMetrics)[number];
export type BodyMeasurement = {
  id: string;
  owner_id: string;
  measured_on: string;
  metric: BodyMetric;
  quantity: number;
  created_at: string;
};
export type MeasurementDraft = Pick<
  BodyMeasurement,
  "measured_on" | "metric" | "quantity"
>;
export type CoachingReport = { actor: string; relation: string };

export async function nutritionDays(
  id: string,
  from: string,
  to: string,
  metric: NutritionMetric,
) {
  return (
    (await result(
      backend().rpc("nutrition_daily", {
        p_subject: id,
        p_from: from,
        p_to: to,
        p_metric: metric,
      }),
    )) ?? []
  );
}

export async function trainingDays(
  id: string,
  from: string,
  to: string,
  exercise: string,
  metric: Measurement,
) {
  return (
    (await result(
      backend().rpc("training_daily", {
        p_subject: id,
        p_from: from,
        p_to: to,
        p_exercise: exercise,
        p_metric: metric,
      }),
    )) ?? []
  );
}

export async function personalBest(
  id: string,
  exercise: string,
  metric: Measurement,
) {
  const rows = await result(
    backend().rpc("personal_best", {
      p_subject: id,
      p_exercise: exercise,
      p_metric: metric,
    }),
  );
  return rows?.[0] ?? null;
}

export async function bodyMeasurements(
  id: string,
  from: string,
  to: string,
  metric: BodyMetric,
) {
  return (
    (await result(
      backend()
        .from("body_measurements")
        .select("*")
        .eq("owner_id", id)
        .eq("metric", metric)
        .gte("measured_on", from)
        .lte("measured_on", to)
        .order("measured_on")
        .order("created_at")
        .limit(1000),
    )) ?? []
  );
}

export function saveMeasurement(data: MeasurementDraft, id?: string) {
  const table = backend().from("body_measurements");
  return result(id ? table.update(data).eq("id", id) : table.insert(data));
}

export function addCoachingMeasurement(
  relation: string,
  data: MeasurementDraft,
) {
  return result(
    backend().rpc("add_coaching_measurement", {
      p_relation: relation,
      p_measured_on: data.measured_on,
      p_metric: data.metric,
      p_quantity: data.quantity,
    }),
  );
}

export function removeMeasurement(id: string) {
  return result(backend().from("body_measurements").delete().eq("id", id));
}
