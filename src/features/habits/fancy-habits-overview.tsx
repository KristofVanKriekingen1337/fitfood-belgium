import { Activity, Flame } from "lucide-react";
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import type { HabitStreak } from "./api";

export function FancyHabitsOverview({
  completed,
  total,
  streaks,
  isToday,
}: {
  completed: number;
  total: number;
  streaks: HabitStreak[];
  isToday: boolean;
}) {
  const { t, i18n } = useTranslation();
  const progress = total ? completed / total : 0;
  const number = new Intl.NumberFormat(i18n.language).format;
  const percent = new Intl.NumberFormat(i18n.language, { style: "percent" });
  const current = Math.max(0, ...streaks.map((item) => item.current_streak));
  const longest = Math.max(0, ...streaks.map((item) => item.longest_streak));
  const active = streaks.filter((item) => item.current_streak > 0).length;

  return (
    <>
      <section className="panel form-stack fancy-habits-progress">
        <h2>
          <Activity className="inline-icon" size={18} aria-hidden="true" />
          {t(isToday ? "habits.todayProgress" : "habits.dayProgress")}
        </h2>
        <div className="fancy-habits-progress-body">
          <div
            className="fancy-habits-ring"
            style={
              { "--habits-progress": `${progress * 100}%` } as CSSProperties
            }
          >
            <div className="fancy-habits-ring-content">
              <strong>
                {number(completed)} / {number(total)}
              </strong>
              <span>{t("habits.habitsDone")}</span>
            </div>
          </div>
          <div className="fancy-habits-percentage">
            <strong>{percent.format(progress)}</strong>
            <span>{t("habits.completed")}</span>
            {total > 0 && (
              <progress
                max={total}
                value={completed}
                aria-label={t("habits.completionProgress")}
              />
            )}
          </div>
        </div>
      </section>
      <section className="panel form-stack fancy-habits-streaks">
        <h2>
          <Flame className="inline-icon" size={18} aria-hidden="true" />
          {t("habits.streaks")}
        </h2>
        <dl>
          <div>
            <dt>{t("habits.bestCurrent")}</dt>
            <dd>{t("habits.days", { count: current })}</dd>
          </div>
          <div>
            <dt>{t("habits.longestLabel")}</dt>
            <dd>{t("habits.days", { count: longest })}</dd>
          </div>
          <div>
            <dt>{t("habits.activeStreaks")}</dt>
            <dd>{number(active)}</dd>
          </div>
        </dl>
      </section>
    </>
  );
}
