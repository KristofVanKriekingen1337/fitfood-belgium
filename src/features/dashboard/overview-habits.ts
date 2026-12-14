import { useQuery } from "@tanstack/react-query";
import {
  dailyCompletions,
  listHabits,
  completedHabitDays,
} from "@/features/habits/api";
export function useOverviewHabits(member: string, day: string, from: string) {
  return useQuery({
    queryKey: ["dashboard-habits", member, day, from],
    queryFn: async () => {
      const available = await listHabits(member);
      if (!available.length) return { checked: 0, available: 0 };
      const ids = available.map((h) => h.id);
      if (from === day)
        return {
          checked: (await dailyCompletions(day, ids)).length,
          available: ids.length,
        };
      return {
        checked: await completedHabitDays(from, day, ids),
        available:
          Math.round((Date.parse(day) - Date.parse(from)) / 86400000) + 1,
      };
    },
  });
}
