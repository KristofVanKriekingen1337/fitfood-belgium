import { backend, result } from "@/shared/backend";

export type GoalOutcome = "completed" | "failed";
export type Goal = {
  assigned_by?: string | null;
  reward: string | null;
  outcome: GoalOutcome | null;
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  deadline: string | null;
  kind: "manual" | "workouts" | null;
  category: string | null;
  target: number | null;
  manual_progress: number | null;
  archived: boolean;
  created_at: string;
};
export type GoalSummary = Pick<
  Goal,
  | "id"
  | "name"
  | "description"
  | "deadline"
  | "archived"
  | "created_at"
  | "reward"
  | "outcome"
>;
export type GoalDetails = {
  reward: string | null;
  name: string;
  description: string;
  deadline: string;
};

export type Achievement = {
  id: string;
  progress: number;
  threshold: number;
  points: number;
  unlocked: boolean;
  earned_xp: number;
};

export async function goals(id: string, archived: boolean, offset: number) {
  return (
    (await result(
      backend()
        .from("goals")
        .select(
          "id,name,description,deadline,archived,created_at,reward,outcome",
        )
        .eq("owner_id", id)
        .eq("archived", archived)
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + 24),
    )) ?? []
  );
}

export async function goalCounts(id: string, today: string) {
  const base = (archived = false) =>
    backend()
      .from("goals")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", id)
      .eq("archived", archived);
  const [active, dueToday, overdue, archived] = await Promise.all([
    base(),
    base().eq("deadline", today),
    base().lt("deadline", today),
    base(true),
  ]);
  for (const response of [active, dueToday, overdue, archived]) {
    if (response.error) throw response.error;
  }
  return {
    active: active.count,
    dueToday: dueToday.count,
    overdue: overdue.count,
    archived: archived.count,
  };
}

export function saveGoal(value: GoalDetails, id?: string) {
  const table = backend().from("goals");
  // Open sessions on the previous build hide progress when it is null.
  return result(
    id
      ? table.update(value).eq("id", id)
      : table.insert({ ...value, manual_progress: null }),
  );
}

export function archiveGoal(
  id: string,
  archived: boolean,
  outcome: GoalOutcome | null = null,
) {
  return result(
    backend()
      .from("goals")
      .update({ archived, outcome })
      .eq("id", id)
      .eq("archived", !archived)
      .select("id")
      .single(),
  );
}

export function removeGoal(id: string) {
  return result(backend().from("goals").delete().eq("id", id));
}

export async function achievements() {
  const enabled = await result(backend().rpc("gamification_enabled"));
  const rows = enabled ? await result(backend().rpc("my_achievements")) : [];
  return { enabled: enabled === true, rows: rows ?? [] };
}

export function toggleGamification(enabled: boolean) {
  return result(backend().rpc("set_gamification", { p_enabled: enabled }));
}
