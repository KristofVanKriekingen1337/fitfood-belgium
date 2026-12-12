import { useQuery } from "@tanstack/react-query";
import { exerciseRecords } from "./api";
export function useWorkoutExercises(owner: string, ids: string[]) {
  const unique = [...new Set(ids)].sort();
  return useQuery({
    queryKey: ["exercises", owner, "workout", unique],
    queryFn: () => exerciseRecords(owner, unique),
    enabled: unique.length > 0,
  });
}
