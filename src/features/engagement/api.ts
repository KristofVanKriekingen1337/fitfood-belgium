import { backend, result } from "@/shared/backend";

export type Goal = {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  deadline: string | null;
  kind: "manual" | "workouts";
  category: string | null;
  target: number;
  manual_progress: number;
  archived: boolean;
  created_at: string;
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
        .select("*")
        .eq("owner_id", id)
        .eq("archived", archived)
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + 24),
    )) ?? []
  );
}

export function saveGoal(
  value: Pick<
    Goal,
    | "name"
    | "description"
    | "deadline"
    | "kind"
    | "category"
    | "target"
    | "manual_progress"
  >,
  id?: string,
) {
  const table = backend().from("goals");
  return result(id ? table.update(value).eq("id", id) : table.insert(value));
}

export function archiveGoal(id: string, archived: boolean) {
  return result(backend().from("goals").update({ archived }).eq("id", id));
}

export function removeGoal(id: string) {
  return result(backend().from("goals").delete().eq("id", id));
}

export function completedWorkoutCount(id: string) {
  return result(backend().rpc("completed_workouts", { p_subject: id }));
}

export async function achievements() {
  const enabled = await result(backend().rpc("gamification_enabled"));
  const rows = enabled ? await result(backend().rpc("my_achievements")) : [];
  return { enabled: enabled === true, rows: rows ?? [] };
}

export function toggleGamification(enabled: boolean) {
  return result(backend().rpc("set_gamification", { p_enabled: enabled }));
}
