import { backend, result } from "@/shared/backend";

export type Habit = {
  assigned_by?: string | null;
  id: string;
  owner_id: string;
  name: string;
  category: string | null;
  position: number;
  created_at: string;
};
export type HabitTemplate = {
  id: string;
  name_en: string;
  name_nl: string;
  category: string | null;
};
export type HabitCompletion = {
  habit_id: string;
  completed_on: string;
  created_at: string;
};
export type HabitStreak = {
  habit_id: string;
  current_streak: number;
  longest_streak: number;
};

export async function listHabits(id: string) {
  return (
    (await result(
      backend()
        .from("habits")
        .select("*")
        .eq("owner_id", id)
        .order("position")
        .order("id")
        .limit(250),
    )) ?? []
  );
}

export async function suggestions() {
  return (
    (await result(
      backend().from("habit_templates").select("*").order("id").limit(100),
    )) ?? []
  );
}

export async function dailyCompletions(day: string, ids: string[]) {
  if (!ids.length) return [];
  return (
    (await result(
      backend()
        .from("habit_completions")
        .select("habit_id")
        .eq("completed_on", day)
        .in("habit_id", ids),
    )) ?? []
  );
}

export async function streaks(day: string) {
  return (await result(backend().rpc("habit_streaks", { p_day: day }))) ?? [];
}

export function saveHabit(
  name: string,
  existing?: Pick<Habit, "id" | "category">,
) {
  return result(
    backend().rpc("save_habit", {
      p_id: existing?.id ?? null,
      p_name: name,
      // The existing RPC still accepts categories. Preserve saved values when renaming.
      p_category: existing?.category ?? "",
    }),
  );
}

export function moveHabit(id: string, forward: boolean) {
  return result(backend().rpc("move_habit", { p_id: id, p_forward: forward }));
}

export function deleteHabit(id: string) {
  return result(backend().from("habits").delete().eq("id", id));
}

export function setCompletion(id: string, day: string, complete: boolean) {
  const table = backend().from("habit_completions");
  return result(
    complete
      ? table.upsert(
          { habit_id: id, completed_on: day },
          { ignoreDuplicates: true },
        )
      : table.delete().eq("habit_id", id).eq("completed_on", day),
  );
}

// A busy checklist can exceed the API row limit across a month.
export async function completedHabitDays(
  from: string,
  to: string,
  ids: string[],
) {
  const days = new Set<string>();
  const page = 1000;
  for (let offset = 0; ; offset += page) {
    const rows = await result(
      backend()
        .from("habit_completions")
        .select("completed_on")
        .in("habit_id", ids)
        .gte("completed_on", from)
        .lte("completed_on", to)
        .order("completed_on")
        .order("habit_id")
        .range(offset, offset + page - 1),
    );
    for (const row of rows ?? []) days.add(row.completed_on);
    if (!rows || rows.length < page) return days.size;
  }
}
