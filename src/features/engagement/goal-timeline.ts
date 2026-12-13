import { z } from "zod";
import { localDay } from "@/features/nutrition/model";
import type { GoalSummary } from "./api";

export function goalTimeline(
  row: Pick<GoalSummary, "archived" | "created_at" | "deadline">,
  today: string,
  timezone: string,
) {
  const start = localDay(timezone, new Date(row.created_at));
  const deadline = z.iso.date().safeParse(row.deadline).data;
  const status = row.archived
    ? "archivedGoal"
    : !deadline
      ? "noDeadline"
      : deadline < today
        ? "overdue"
        : deadline === today
          ? "dueToday"
          : "future";
  const elapsed =
    !deadline || deadline <= start || row.archived
      ? null
      : Math.max(
          0,
          Math.min(
            today < deadline ? 0.99 : 1,
            (Date.parse(today) - Date.parse(start)) /
              (Date.parse(deadline) - Date.parse(start)),
          ),
        );
  return { start, deadline, status, elapsed };
}
