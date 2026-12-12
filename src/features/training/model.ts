import { z } from "zod";

export const exerciseIdSchema = z.guid();

export const measurements = [
  "reps",
  "weight",
  "added_weight",
  "assistance",
  "bodyweight",
  "duration",
  "hold",
  "distance",
  "height",
  "band",
  "left_reps",
  "right_reps",
  "left_weight",
  "right_weight",
  "rpe",
  "rir",
  "tempo",
] as const;
export type Measurement = (typeof measurements)[number];
export type Performance = Partial<Record<Measurement, number | string>>;

export type ExerciseInput = {
  name_en: string;
  name_nl: string | null;
  category: string;
  muscle_groups: string[];
  equipment: string[];
  instructions: string | null;
  fields: Measurement[];
  rest_seconds: number;
  global?: boolean;
  archive?: boolean;
};
export type Exercise = Omit<ExerciseInput, "global" | "archive"> & {
  id: string;
  owner_id: string | null;
  archived_at: string | null;
  created_at: string;
};
export type PlanExercise = {
  id: string;
  exercise_id: string;
  sets: Performance[];
  rest_seconds: number;
  notes: string;
};
export type Template = {
  id: string;
  name: string;
  exercises: PlanExercise[];
  warmup: string;
  cooldown: string;
  deload: boolean;
};
export type Program = {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  templates: Template[];
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};
export type SetOutcome = {
  status: "pending" | "completed" | "skipped";
  actual: Performance;
  notes?: string;
};
export type ExerciseSnapshot = {
  id: string;
  exercise_id: string;
  name_en: string;
  name_nl: string | null;
  fields: Measurement[];
  rest_seconds: number;
  notes?: string | null;
};
export type Actual = ExerciseSnapshot & { sets: SetOutcome[] };
export type Workout = {
  id: string;
  owner_id: string;
  program_id: string | null;
  title: string;
  workout_day: string;
  started_at: string;
  finished_at: string | null;
  status: "active" | "completed";
  notes: string | null;
  prescription: (ExerciseSnapshot & { sets: Performance[] })[];
  actual: Actual[];
  revision: number;
  updated_at: string;
};
export type WorkoutDraft = Pick<
  Workout,
  "title" | "workout_day" | "notes" | "actual"
>;

export function exerciseName(
  exercise: Pick<Exercise, "name_en" | "name_nl">,
  language: string,
) {
  return (language === "nl" && exercise.name_nl) || exercise.name_en;
}

export function unitFor(field: Measurement, imperial: boolean) {
  if (
    [
      "weight",
      "added_weight",
      "assistance",
      "bodyweight",
      "left_weight",
      "right_weight",
    ].includes(field)
  ) {
    return imperial
      ? { label: "lb", multiplier: 2.2046226218 }
      : { label: "kg", multiplier: 1 };
  }
  if (field === "distance")
    return imperial
      ? { label: "mi", multiplier: 0.0006213712 }
      : { label: "m", multiplier: 1 };
  if (field === "height")
    return imperial
      ? { label: "in", multiplier: 0.3937007874 }
      : { label: "cm", multiplier: 1 };
  if (field === "duration" || field === "hold")
    return { label: "s", multiplier: 1 };
  return { label: "", multiplier: 1 };
}

export function completedSets(workout: Pick<Workout, "actual">) {
  return workout.actual.flatMap((exercise) =>
    exercise.sets.filter((set) => set.status === "completed"),
  );
}
