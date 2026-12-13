import { expect, it } from "vitest";
import { goalTimeline } from "./goal-timeline";

const goal = {
  archived: false,
  created_at: "2026-03-27T23:30:00Z",
  deadline: "2026-03-30",
};
it("tracks calendar days in the member timezone through a clock change", () => {
  expect(goalTimeline(goal, "2026-03-29", "Europe/Brussels")).toMatchObject({
    start: "2026-03-28",
    elapsed: 0.5,
    status: "future",
  });
  expect(goalTimeline(goal, "2026-03-30", "Europe/Brussels")).toMatchObject({
    elapsed: 1,
    status: "dueToday",
  });
  expect(goalTimeline(goal, "2026-03-31", "Europe/Brussels")).toMatchObject({
    elapsed: 1,
    status: "overdue",
  });
});
it("keeps long timelines below 100% until the deadline", () => {
  expect(
    goalTimeline(
      { ...goal, deadline: "2027-03-30" },
      "2027-03-29",
      "Europe/Brussels",
    ).elapsed,
  ).toBe(0.99);
});
it("omits elapsed time for archived, undated and same-day goals", () => {
  for (const data of [
    { archived: true },
    { deadline: null },
    { deadline: "2026-03-28" },
  ]) {
    expect(
      goalTimeline({ ...goal, ...data }, "2026-03-29", "Europe/Brussels")
        .elapsed,
    ).toBeNull();
  }
});
