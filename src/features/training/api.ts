import { backend, result } from "@/shared/backend";
import type { ExerciseInput, Template, WorkoutDraft } from "./model";

export async function listExercises(
  owner: string,
  term = "",
  offset = 0,
  ids: string[] = [],
) {
  let query = backend()
    .from("exercises")
    .select("*")
    .or("owner_id.is.null,owner_id.eq." + owner);
  if (ids.length > 0) query = query.in("id", ids);
  else {
    query = query.is("archived_at", null);
    const safeSearch = term
      .trim()
      .replace(/[^\p{L}\p{N}\s-]+/gu, " ")
      .slice(0, 100);
    if (safeSearch)
      query = query.or(
        "name_en.ilike.*" +
          safeSearch +
          "*,name_nl.ilike.*" +
          safeSearch +
          "*,category.ilike.*" +
          safeSearch +
          "*",
      );
  }
  return (
    (await result(
      query
        .order("name_en")
        .order("id")
        .range(offset, offset + (ids.length ? 999 : 23)),
    )) ?? []
  );
}

export function saveExercise(data: ExerciseInput, id?: string) {
  return result(
    backend().rpc("save_exercise", { p_id: id ?? null, p_data: data }),
  );
}

export async function programs(id: string, archived = false, offset = 0) {
  const query = backend()
    .from("training_programs")
    .select("*")
    .eq("owner_id", id);
  return (
    (await result(
      (archived
        ? query.not("archived_at", "is", null)
        : query.is("archived_at", null)
      )
        .order("name")
        .order("id")
        .range(offset, offset + 23),
    )) ?? []
  );
}

export function saveProgram(
  name: string,
  description: string,
  templates: Template[],
  id?: string,
  archive = false,
) {
  return result(
    backend().rpc("save_program", {
      p_id: id ?? null,
      p_name: name,
      p_description: description,
      p_templates: templates,
      p_archive: archive,
    }),
  );
}

export function removeProgram(id: string) {
  return result(backend().from("training_programs").delete().eq("id", id));
}

export function startWorkout(
  title: string,
  program?: string,
  template?: string,
  source?: string,
) {
  return result(
    backend().rpc("start_workout", {
      p_title: title,
      p_program: program ?? null,
      p_template: template ?? null,
      p_source: source ?? null,
    }),
  );
}

export async function workouts(id: string, offset = 0, search = "") {
  let query = backend().from("workouts").select("*").eq("owner_id", id);
  const safeSearch = search.trim().replace(/[%*_]/g, "").slice(0, 100);
  if (safeSearch) query = query.ilike("title", "*" + safeSearch + "*");
  return (
    (await result(
      query
        .order("workout_day", { ascending: false })
        .order("started_at", { ascending: false })
        .order("id")
        .range(offset, offset + 23),
    )) ?? []
  );
}

export function workout(id: string, owner: string) {
  return result(
    backend()
      .from("workouts")
      .select("*")
      .eq("id", id)
      .eq("owner_id", owner)
      .single(),
  );
}

export function saveWorkout(
  id: string,
  revision: number,
  draft: WorkoutDraft,
  finish: boolean,
  subject?: string,
) {
  return result(
    backend().rpc("save_workout", {
      p_id: id,
      p_revision: revision,
      p_day: draft.workout_day,
      p_title: draft.title,
      p_notes: draft.notes ?? "",
      p_actual: draft.actual,
      p_finish: finish,
      p_subject: subject,
    }),
  );
}

export function removeWorkout(id: string) {
  return result(backend().from("workouts").delete().eq("id", id));
}
