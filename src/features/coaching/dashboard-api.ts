import { useQuery } from "@tanstack/react-query";
import { backend, result } from "@/shared/backend";
import { dashboardSchema, type Config, type Settings } from "./dashboard-model";
export function useCards(actor: string, ids: string[], preview?: Config) {
  return useQuery({
    queryKey: ["trainee-cards", actor, ids, preview],
    enabled:
      ids.length > 0 &&
      (!preview || dashboardSchema.safeParse(preview).success),
    queryFn: async () =>
      (await result(
        backend().rpc("trainee_cards", { p_ids: ids, p_preview: preview }),
      )) ?? [],
    gcTime: 0,
    refetchInterval: preview ? false : 60000,
  });
}
export function useItems(actor: string, relation: string) {
  return useQuery({
    queryKey: ["coaching-data", actor, relation, "items"],
    queryFn: () =>
      result(backend().rpc("dashboard_items", { p_relation: relation })),
    enabled: !!relation,
    gcTime: 0,
  });
}
export function settings(value?: Settings) {
  return result(backend().rpc("dashboard_presets", { p_settings: value }));
}
export function preferences(relation: string, config: Config) {
  return result(
    backend().rpc("dashboard_preferences", {
      p_relation: relation,
      p_config: dashboardSchema.parse(config),
    }),
  );
}
export function manage(
  relation: string,
  kind: "goal" | "habit" | "release" | "program" | "removeProgram",
  data: object,
) {
  return result(
    backend().rpc("manage_assignment", {
      p_relation: relation,
      p_kind: kind,
      p_data: data,
    }),
  );
}
export async function historyRows(
  filter: string,
  term: string,
  offset: number,
) {
  return (
    (await result(
      backend().rpc("trainee_history", {
        p_filter: filter,
        p_search: term,
        p_offset: offset,
      }),
    )) ?? []
  );
}
