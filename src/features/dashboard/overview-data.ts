import { useQueries } from "@tanstack/react-query";
import { useOverviewHabits } from "./overview-habits";
import { nutritionDays } from "@/features/reporting/api";
import { nutritionSummary, periodStart } from "@/features/reporting/model";

export type OverviewPeriod = "today" | "days7" | "days30";
const metrics = ["kcal", "protein", "carbs", "fat", "water"] as const;

export function useOverview(
  member: string,
  day: string,
  period: OverviewPeriod,
) {
  const from = periodStart(day, period);
  const nutrition = useQueries({
    queries: metrics.map((metric) => ({
      queryKey: ["reports", member, "nutrition", from, day, metric],
      queryFn: () => nutritionDays(member, from, day, metric),
      select: nutritionSummary,
      staleTime: 0,
    })),
  });
  const habits = useOverviewHabits(member, day, from);
  const queries = [...nutrition, habits];
  return {
    totals: Object.fromEntries(
      metrics.map((key, i) => [key, nutrition[i]?.data]),
    ) as Record<
      (typeof metrics)[number],
      ReturnType<typeof nutritionSummary> | undefined
    >,
    habits: habits.data,
    loading: queries.some((query) => query.isPending),
    failed: queries.some((query) => query.isError),
    retry: () =>
      Promise.all(
        queries
          .filter((query) => query.isError)
          .map((query) => query.refetch()),
      ),
  };
}
