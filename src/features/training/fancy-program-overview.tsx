import { useQuery } from "@tanstack/react-query";
import {
  Archive,
  ChartNoAxesCombined,
  CircleCheck,
  ClipboardList,
  Dumbbell,
  History,
  Target,
  Trophy,
} from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { localDay } from "@/features/nutrition/model";
import { Button, Notice, Spinner } from "@/shared/ui";
import { programActivity, programCounts } from "./api";

const shortcuts = [
  ["/exercises", "training.exercises", Dumbbell],
  ["/progress", "reporting.title", ChartNoAxesCombined],
  ["/workouts", "training.workouts", History],
  ["/goals", "engagement.goals", Target],
] as const;

export function FancyProgramOverview({
  id,
  timezone,
  children,
}: {
  id: string;
  timezone: string;
  children: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const day = localDay(timezone);
  const counts = useQuery({
    queryKey: ["programs", id, "counts"],
    queryFn: () => programCounts(id),
  });
  const activity = useQuery({
    queryKey: ["workouts", id, "program-activity", day],
    queryFn: () => programActivity(id, day.slice(0, 7) + "-01", day),
  });
  const number = new Intl.NumberFormat(i18n.language);
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const cards = [
    { key: "myPrograms", value: counts.data?.active, Icon: ClipboardList },
    { key: "archived", value: counts.data?.archived, Icon: Archive },
    { key: "monthWorkouts", value: activity.data?.month, Icon: Trophy },
  ];

  return (
    <>
      <ul className="fancy-training-stats">
        {cards.map(({ key, value, Icon }) => (
          <li className="panel fancy-training-stat" key={key}>
            <span className="fancy-training-symbol">
              <Icon size={24} aria-hidden="true" />
            </span>
            <div>
              <strong>{value == null ? "—" : number.format(value)}</strong>
              <p>{t("training." + key)}</p>
            </div>
          </li>
        ))}
      </ul>
      {counts.isError && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void counts.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      <div className="fancy-workspace-grid">
        <div className="fancy-column">{children}</div>
        <div className="fancy-column">
          <section className="panel form-stack">
            <h2>{t("training.quickActions")}</h2>
            <div className="fancy-training-shortcuts">
              {shortcuts.map(([href, label, Icon]) => (
                <Link key={href} to={href} className="button button-outline">
                  <Icon size={22} aria-hidden="true" />
                  {t(label)}
                </Link>
              ))}
            </div>
          </section>
          <section className="panel form-stack">
            <div className="heading-actions">
              <h2>{t("training.recentWorkouts")}</h2>
              <Link className="text-link" to="/workouts">
                {t("training.workouts")}
              </Link>
            </div>
            {activity.isPending && <Spinner />}
            {activity.isError && (
              <div className="actions">
                <Notice tone="error">{t("common.error")}</Notice>
                <Button
                  variant="outline"
                  onClick={() => void activity.refetch()}
                >
                  {t("common.retry")}
                </Button>
              </div>
            )}
            {activity.isSuccess && !activity.data.recent.length && (
              <p className="muted">{t("training.noWorkouts")}</p>
            )}
            {activity.data?.recent.map((item) => {
              const minutes = item.finished_at
                ? Math.round(
                    (Date.parse(item.finished_at) -
                      Date.parse(item.started_at)) /
                      60000,
                  )
                : -1;
              return (
                <Link
                  key={item.id}
                  to={"/workouts/" + item.id}
                  className="fancy-recent-workout"
                >
                  <CircleCheck size={20} aria-hidden="true" />
                  <span>
                    <strong>{item.title}</strong>
                    <small className="muted">
                      {date.format(new Date(item.workout_day + "T12:00:00Z"))}
                      {minutes >= 0 &&
                        " · " + t("training.durationLabel", { count: minutes })}
                    </small>
                  </span>
                </Link>
              );
            })}
          </section>
        </div>
      </div>
    </>
  );
}
