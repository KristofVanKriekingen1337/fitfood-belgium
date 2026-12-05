import { backend, result } from "@/shared/backend";
import type { DiaryDayTag, DiaryDraft, Meal, Targets } from "./model";

export async function diaryDayTags(owner: string, day: string) {
  const rows = await result(
    backend()
      .from("diary_day_tags")
      .select("tag")
      .eq("owner_id", owner)
      .eq("logged_on", day),
  );
  return rows?.map(({ tag }) => tag) ?? [];
}

export function setDiaryDayTag(
  owner: string,
  day: string,
  tag: DiaryDayTag,
  selected: boolean,
) {
  const table = backend().from("diary_day_tags");
  return result(
    selected
      ? table.upsert(
          { logged_on: day, tag },
          { onConflict: "owner_id,logged_on,tag", ignoreDuplicates: true },
        )
      : table
          .delete()
          .eq("owner_id", owner)
          .eq("logged_on", day)
          .eq("tag", tag),
  );
}

export async function entries(id: string, day: string) {
  return (
    (await result(
      backend()
        .from("diary_entries")
        .select("*")
        .eq("owner_id", id)
        .eq("logged_on", day)
        .order("logged_time")
        .order("id")
        .limit(1000),
    )) ?? []
  );
}

export function saveEntry(
  draft: DiaryDraft,
  id: string | null,
  refresh = false,
  subject?: string,
) {
  return result(
    backend().rpc("save_diary_entry", {
      p_id: id,
      p_entry: draft,
      p_refresh: refresh,
      p_subject: subject,
    }),
  );
}

export function removeEntry(id: string, subject?: string) {
  return result(
    backend().rpc("remove_diary_entry", { p_id: id, p_subject: subject }),
  );
}

export function copyDiary(from: string, to: string, id?: string) {
  return result(
    backend().rpc("copy_diary", { p_from: from, p_to: to, p_id: id ?? null }),
  );
}

export async function fetchMeals(id: string, shared: boolean, offset = 0) {
  const table = backend().from("meals").select("*");
  const visibility = shared
    ? table.eq("shared", true).neq("owner_id", id)
    : table.eq("owner_id", id);
  return (
    (await result(
      visibility
        .order("name")
        .order("id")
        .range(offset, offset + 24),
    )) ?? []
  );
}

export function saveMeal(
  meal: Pick<
    Meal,
    "name" | "description" | "portions" | "shared" | "ingredients"
  >,
  id: string | null,
) {
  return result(
    backend().rpc("save_meal", {
      p_id: id,
      p_name: meal.name,
      p_description: meal.description ?? "",
      p_portions: meal.portions,
      p_shared: meal.shared,
      p_ingredients: meal.ingredients,
    }),
  );
}

export function removeMeal(id: string) {
  return result(backend().rpc("remove_meal", { p_id: id }));
}

export async function waterEntries(id: string, day: string) {
  return (
    (await result(
      backend()
        .from("water_entries")
        .select("*")
        .eq("owner_id", id)
        .eq("logged_on", day)
        .order("created_at"),
    )) ?? []
  );
}

export function saveWater(day: string, amount: number, entry?: string) {
  const table = backend().from("water_entries");
  return result(
    entry
      ? table.update({ millilitres: amount }).eq("id", entry)
      : table.insert({ logged_on: day, millilitres: amount }),
  );
}

export function removeWater(id: string) {
  return result(backend().from("water_entries").delete().eq("id", id));
}

export async function effectiveTargets(id: string, day: string) {
  return result(
    backend()
      .from("nutrition_targets")
      .select("*")
      .eq("owner_id", id)
      .lte("effective_on", day)
      .order("effective_on", { ascending: false })
      .order("revision", { ascending: false })
      .limit(1)
      .maybeSingle(),
  );
}

export function saveTargets(
  day: string,
  targets: Targets,
  reason: string,
  subject?: string,
) {
  return result(
    backend().rpc("save_nutrition_targets", {
      p_day: day,
      p_targets: targets,
      p_reason: reason,
      p_subject: subject,
    }),
  );
}
