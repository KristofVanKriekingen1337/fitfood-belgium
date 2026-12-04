import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  CalendarDays,
  Droplets,
  Flame,
  ListChecks,
  Wheat,
  Zap,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { Profile } from "@/features/account/api";
import { dailyCompletions, listHabits } from "@/features/habits/api";
import {
  effectiveTargets,
  entries,
  waterEntries,
} from "@/features/nutrition/api";
import { localDay, summarize } from "@/features/nutrition/model";
import { Button, Notice, Spinner } from "@/shared/ui";

const nutrition = [
  {
    key: "kcal",
    label: "dashboard.energy",
    unit: "kcal",
    icon: Flame,
    tone: "lime",
  },
  {
    key: "protein",
    label: "dashboard.protein",
    unit: "g",
    icon: Zap,
    tone: "purple",
  },
  {
    key: "carbs",
    label: "dashboard.carbs",
    unit: "g",
    icon: Wheat,
    tone: "lime",
  },
  {
    key: "fat",
    label: "dashboard.fat",
    unit: "g",
    icon: Activity,
    tone: "purple",
  },
] as const;

export function Dashboard({ profile }: { profile: Profile }) {
  const { i18n, t } = useTranslation();
  const member = profile.user_id;
  const day = localDay(profile.timezone);
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "long",
    timeZone: profile.timezone,
  }).format(new Date());
  const format = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 1,
  }).format;
  const activity = useQuery({
    queryKey: ["diary", member, day],
    queryFn: () => entries(member, day),
  });
  const targets = useQuery({
    queryKey: ["targets", member, day],
    queryFn: () => effectiveTargets(member, day),
  });
  const water = useQuery({
    queryKey: ["water", member, day],
    queryFn: () => waterEntries(member, day),
  });
  const habits = useQuery({
    queryKey: ["dashboard-habits", member, day],
    queryFn: async () => {
      const available = await listHabits(member);
      const checked = await dailyCompletions(
        day,
        available.map((habit) => habit.id),
      );
      return { available: available.length, checked: checked.length };
    },
  });
  const statistics = summarize(activity.data ?? []);
  const pending =
    activity.isPending ||
    targets.isPending ||
    water.isPending ||
    habits.isPending;
  const failed =
    activity.isError || targets.isError || water.isError || habits.isError;

  return (
    <div className="page-stack">
      <header className="overview-header">
        <h1>{t("dashboard.title")}</h1>
        <span>
          <CalendarDays size={17} aria-hidden="true" />
          {date}
        </span>
      </header>
      <section className="dashboard-hero">
        <div>
          <h2>{t("dashboard.greeting", { name: profile.display_name })}</h2>
          <p>{t("dashboard.subtitle")}</p>
          <Link className="button button-primary" to="/diary">
            {t("nutrition.add")}
          </Link>
        </div>
      </section>
      {failed && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button
            variant="outline"
            onClick={() =>
              void Promise.all([
                activity.refetch(),
                targets.refetch(),
                water.refetch(),
                habits.refetch(),
              ])
            }
          >
            {t("common.retry")}
          </Button>
        </div>
      )}
      {pending && <Spinner />}
      {!pending && !activity.isError && (
        <section className="page-stack gap-3" aria-labelledby="daily-nutrition">
          <div className="section-heading">
            <h2 id="daily-nutrition">{t("dashboard.day")}</h2>
            {!activity.data?.some((entry) => entry.status === "consumed") && (
              <p>{t("dashboard.noNutrition")}</p>
            )}
          </div>
          <div className="stats-grid">
            {nutrition.map(({ key, label, unit, icon: Icon, tone }) => {
              const { value, partial } = statistics[key];
              const target = targets.data?.targets[key];
              return (
                <article className="panel stat" key={key}>
                  <span className={"stat-icon " + tone}>
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <h3>{t(label)}</h3>
                  <p>
                    {value === null ? "—" : format(value)} <small>{unit}</small>
                  </p>
                  {target != null && (
                    <small>
                      {t("nutrition.targetValue", {
                        value: format(target) + " " + unit,
                      })}
                    </small>
                  )}
                  {!!target && value !== null && (
                    <progress
                      aria-label={t(label)}
                      max={target}
                      value={Math.min(target, value)}
                    />
                  )}
                  {partial && <small>{t("nutrition.partial")}</small>}
                </article>
              );
            })}
          </div>
        </section>
      )}
      {!pending && (
        <div className="summary-grid">
          {water.data && (
            <section className="panel panel-empty">
              <Droplets size={21} aria-hidden="true" />
              <h2>{t("nutrition.water")}</h2>
              <p>
                {water.data.length
                  ? format(
                      water.data.reduce(
                        (sum, item) => sum + item.millilitres,
                        0,
                      ),
                    ) + " ml"
                  : t("nutrition.waterEmpty")}
              </p>
              <Link className="text-link" to="/diary">
                {t("nutrition.title")}
              </Link>
            </section>
          )}
          {habits.data && (
            <section className="panel panel-empty">
              <ListChecks size={21} aria-hidden="true" />
              <h2>{t("habits.title")}</h2>
              <p>
                {habits.data.available
                  ? format(habits.data.checked) +
                    " / " +
                    format(habits.data.available)
                  : t("habits.empty")}
              </p>
              <Link className="text-link" to="/habits">
                {t("habits.title")}
              </Link>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
