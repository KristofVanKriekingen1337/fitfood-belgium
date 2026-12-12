import { z } from "zod";
import { backend, result } from "@/shared/backend";
import type { Exercise, ExerciseInput, Template, WorkoutDraft } from "./model";

function exerciseCatalog(owner: string, favorites = false) {
  const columns =
    "id,owner_id,name_en,source_id,category,level,force,mechanic,primary_muscles,secondary_muscles,muscle_groups,equipment,instructions,images,notes,fields,rest_seconds,verification,archived_at,created_at,";
  return backend()
    .from("exercises")
    .select(
      columns +
        (favorites
          ? "exercise_favorites!inner(exercise_id)"
          : "exercise_favorites(exercise_id)"),
      { count: "exact" },
    )
    .or("owner_id.is.null,owner_id.eq." + owner);
}
export async function searchExercises(
  owner: string,
  term: string,
  offset: number,
  filters: Record<string, string>,
) {
  let q = exerciseCatalog(owner, filters.scope === "favorites").is(
    "archived_at",
    null,
  );
  const text = term.trim().replace(/[%*_]/g, " ").slice(0, 100);
  if (text) q = q.ilike("search_words", "*" + text + "*");
  if (filters.scope === "mine") q = q.eq("owner_id", owner);
  if (filters.scope === "publicCatalog") q = q.is("owner_id", null);
  for (const key of [
    "level",
    "category",
    "mechanic",
    "force",
    "verification",
    "source",
  ] as const) {
    const value = filters[key];
    if (value) q = value === "unspecified" ? q.is(key, null) : q.eq(key, value);
  }
  for (const key of [
    "primary_muscles",
    "secondary_muscles",
    "equipment",
  ] as const) {
    const value = filters[key];
    if (value)
      q =
        value === "unspecified"
          ? q.filter(key, "eq", "{}")
          : q.contains(key, [value]);
  }
  if (filters.missing === "images") q = q.filter("images", "eq", "{}");
  if (filters.missing === "instructions")
    q = q.filter("instructions", "eq", "{}");
  const response = await q
    .order(filters.sort === "recent" ? "created_at" : "name_en", {
      ascending: !["recent", "desc"].includes(filters.sort ?? ""),
    })
    .order("id")
    .range(offset, offset + 23)
    .overrideTypes<Exercise[], { merge: false }>();
  if (response.error) throw response.error;
  return {
    items: response.data,
    total: response.count ?? response.data.length,
  };
}
export async function exerciseRecords(owner: string, ids: string[]) {
  const rows: Exercise[] = [];
  for (let i = 0; i < ids.length; i += 60) {
    rows.push(
      ...((await result(
        exerciseCatalog(owner)
          .in("id", ids.slice(i, i + 60))
          .overrideTypes<Exercise[], { merge: false }>(),
      )) ?? []),
    );
  }
  return rows;
}
export function catalogExercise(owner: string, id: string) {
  return result(
    exerciseCatalog(owner)
      .eq("id", id)
      .is("archived_at", null)
      .maybeSingle()
      .overrideTypes<Exercise, { merge: false }>(),
  );
}
export async function relatedCatalogExercises(
  owner: string,
  id: string,
  category: string,
) {
  return (
    (await result(
      exerciseCatalog(owner)
        .eq("category", category)
        .neq("id", id)
        .is("archived_at", null)
        .order("name_en")
        .order("id")
        .limit(3)
        .overrideTypes<Exercise[], { merge: false }>(),
    )) ?? []
  );
}
export function toggleFavorite(id: string, remove: boolean) {
  const favorites = backend().from("exercise_favorites");
  return result(
    remove
      ? favorites.delete().eq("exercise_id", id)
      : favorites.insert({ exercise_id: id }),
  );
}
export async function exerciseImage(path: string) {
  if (
    !/^(?:user\/[a-f0-9-]{36}|[\w-]+)\/[a-f0-9-]+\.(?:jpg|thumb\.webp)$/.test(
      path,
    )
  )
    throw Error("Invalid image path");
  const data = await result(
    backend().storage.from("exercise-images").createSignedUrl(path, 900),
  );
  if (!data) throw Error("Missing image");
  return data.signedUrl;
}
export async function uploadImage(file: File) {
  if (file.type !== "image/jpeg" || file.size > 5242880)
    throw Error("Invalid image");
  const response = await backend().functions.invoke("exercise-image", {
    body: file,
    headers: { "Content-Type": "image/jpeg" },
  });
  if (response.error) throw response.error;
  return z.object({ path: z.string() }).parse(response.data).path;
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

export async function programCounts(id: string) {
  const count = (archived: boolean) => {
    const query = backend()
      .from("training_programs")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", id);
    return archived
      ? query.not("archived_at", "is", null)
      : query.is("archived_at", null);
  };
  const [active, archived] = await Promise.all([count(false), count(true)]);
  if (active.error || archived.error) throw active.error ?? archived.error;
  return { active: active.count, archived: archived.count };
}

export async function programActivity(
  id: string,
  from: string,
  through: string,
) {
  const completed = () =>
    backend()
      .from("workouts")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", id)
      .eq("status", "completed");
  const [month, recent] = await Promise.all([
    completed().gte("workout_day", from).lte("workout_day", through),
    result(
      backend()
        .from("workouts")
        .select("id,title,workout_day,started_at,finished_at")
        .eq("owner_id", id)
        .eq("status", "completed")
        .order("workout_day", { ascending: false })
        .order("started_at", { ascending: false })
        .order("id")
        .limit(3),
    ),
  ]);
  if (month.error) throw month.error;
  return { month: month.count, recent: recent ?? [] };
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

export async function reviewImport(approval: string | null) {
  const data = await result(
    backend().rpc("review_exercise_import", { approval }),
  );
  return z
    .object({
      id: z.guid(),
      commit: z.string(),
      total: z.number(),
      create: z.number(),
      locked: z.number(),
      conflicts: z.number(),
      missing: z.number(),
      unresolved: z.number(),
      written: z.number().nullable(),
      matches: z.array(z.object({ id: z.guid(), source: z.string() })),
    })
    .nullable()
    .parse(data);
}
