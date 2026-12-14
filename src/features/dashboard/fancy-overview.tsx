import {
  Apple,
  ArrowRight,
  BicepsFlexed,
  CalendarDays,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  Droplet,
  Flame,
  ListChecks,
  Wheat,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import type { Profile } from "@/features/account/api";
import { localDay } from "@/features/nutrition/model";
import { Button, Notice, Spinner } from "@/shared/ui";
import { useOverview } from "./overview-data";
import type { OverviewPeriod } from "./overview-data";
import "./fancy-overview.css";

const nutrients = [
  ["kcal", "dashboard.energy", Flame],
  ["protein", "dashboard.protein", BicepsFlexed],
  ["carbs", "nutrition.macroCarbs", Wheat],
  ["fat", "dashboard.fat", Droplet],
] as const;

function progress(value: number | null, target: number | null) {
  return value !== null && target !== null && target > 0
    ? value / target
    : null;
}

function Ring({ ratio, percent }: { ratio: number; percent: string }) {
  return (
    <div className="overview-ring" data-over={ratio > 1}>
      <svg viewBox="0 0 84 84" aria-hidden>
        <circle cx="42" cy="42" r="36" />
        <circle
          cx="42"
          cy="42"
          r="36"
          pathLength="100"
          strokeDasharray={Math.min(100, ratio * 100) + " 100"}
          strokeLinecap={ratio ? "round" : "butt"}
        />
        {ratio > 1 && (
          <circle
            cx="42"
            cy="42"
            r="36"
            pathLength="100"
            strokeDasharray={Math.min(100, (ratio - 1) * 100) + " 100"}
            strokeLinecap="round"
          />
        )}
      </svg>
      <strong>{percent}</strong>
    </div>
  );
}

function HabitMarks({ checked, total }: { checked: number; total: number }) {
  if (total > 6) return <progress aria-hidden value={checked} max={total} />;
  return (
    <span aria-hidden className="overview-checks">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} data-checked={i < checked}>
          {i < checked && <Check size={18} strokeWidth={3.5} />}
        </span>
      ))}
    </span>
  );
}

export function FancyOverview({ profile }: { profile: Profile }) {
  const { t, i18n } = useTranslation();
  const [period, setPeriod] = useState<OverviewPeriod>("today");
  const today = period === "today";
  const { totals, habits, loading, failed, retry } = useOverview(
    profile.user_id,
    localDay(profile.timezone),
    period,
  );
  const number = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 1,
  }).format;
  const litres = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 3,
  }).format;
  const percent = new Intl.NumberFormat(i18n.language, { style: "percent" })
    .format;
  const water = totals.water;
  const waterRatio = water && progress(water.average, water.target);
  const empty = nutrients.every(
    ([key]) => totals[key]?.average === null && !totals[key]?.partial,
  );
  return (
    <div className="page-stack fancy-workspace fancy-overview">
      <header className="heading-actions">
        <div className="fancy-title">
          <div>
            <h1>{t("dashboard.title")}</h1>
            <p>{t("dashboard.overviewIntro")}</p>
          </div>
        </div>
        <label className="overview-period">
          <CalendarDays size={20} aria-hidden />
          <select
            aria-label={t("reporting.period")}
            value={period}
            onChange={(event) =>
              setPeriod(event.target.value as OverviewPeriod)
            }
          >
            {(["today", "days7", "days30"] as const).map((item) => (
              <option key={item} value={item}>
                {t("reporting." + item)}
              </option>
            ))}
          </select>
          <ChevronDown size={18} aria-hidden />
        </label>
      </header>
      <section className="dashboard-hero">
        <svg
          className="overview-light"
          viewBox="0 0 700 240"
          preserveAspectRatio="none"
          aria-hidden
        >
          <path d="M0 221 C145 223 122 95 264 130 S417 54 530 -10" />
          <path d="M186 242 C330 231 374 51 482 105 S640 40 710 68" />
        </svg>
        <div>
          <h2>{t("dashboard.greeting", { name: profile.display_name })}</h2>
          <p>{t("dashboard.encouragement")}</p>
          <Link className="button button-primary" to="/diary">
            <Apple size={21} aria-hidden />
            {t("nutrition.add")}
          </Link>
        </div>
      </section>
      {failed && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void retry()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {loading ? (
        <Spinner />
      ) : (
        <section
          className="overview-stats"
          aria-labelledby="overview-period-heading"
        >
          <div className="overview-caption">
            <h2 id="overview-period-heading">
              <ChartNoAxesColumn aria-hidden strokeWidth={3} />
              {t(today ? "dashboard.day" : "reporting.dailyAverage")}
            </h2>
            {!today && <p>{t("dashboard.recorded")}</p>}
            {empty && (
              <p>{t(today ? "dashboard.noNutrition" : "dashboard.noRange")}</p>
            )}
          </div>
          <div className="overview-metrics">
            {nutrients.map(([key, label, Icon]) => {
              const metric = totals[key];
              if (!metric) return null;
              const { average, target, partial } = metric;
              const unit = key === "kcal" ? "kcal" : "g";
              const ratio = progress(average, target);
              return (
                <article
                  key={key}
                  className="panel overview-metric"
                  data-key={key}
                  aria-label={t(label)}
                >
                  <div>
                    <h3>
                      <span className="overview-symbol">
                        <Icon aria-hidden size={24} />
                      </span>
                      {t(label)}
                    </h3>
                    <p className="overview-number">
                      {average === null ? "—" : number(average)}{" "}
                      <span>{unit}</span>
                    </p>
                    {target !== null && (
                      <small>
                        {t("nutrition.targetValue", {
                          value: number(target) + " " + unit,
                        })}
                      </small>
                    )}
                    {partial && <small>{t("nutrition.partial")}</small>}
                  </div>
                  {ratio !== null && (
                    <Ring ratio={ratio} percent={percent(ratio)} />
                  )}
                </article>
              );
            })}
          </div>
          <div className="overview-bottom">
            {water && (
              <section className="panel overview-water">
                <span className="overview-glass" aria-hidden>
                  <span />
                </span>
                <div>
                  <h3>{t("nutrition.water")}</h3>
                  {water.average === null ? (
                    <small>
                      {t(
                        today
                          ? "nutrition.waterEmpty"
                          : "dashboard.waterMissing",
                      )}
                    </small>
                  ) : (
                    <p className="overview-number">
                      {litres(water.average / 1000)} L
                    </p>
                  )}
                  {water.target !== null && (
                    <small>
                      {t("nutrition.targetValue", {
                        value: litres(water.target / 1000) + " L",
                      })}
                    </small>
                  )}
                </div>
                {waterRatio != null && (
                  <div className="overview-meter">
                    <progress
                      value={Math.min(1, waterRatio)}
                      max={1}
                      aria-label={t("nutrition.water")}
                    />
                    <strong>{percent(waterRatio)}</strong>
                  </div>
                )}
              </section>
            )}
            {habits && (
              <section className="panel overview-habits">
                <span className="overview-symbol">
                  <ListChecks aria-hidden size={28} />
                </span>
                <div>
                  <h3>{t(today ? "habits.title" : "dashboard.habitDays")}</h3>
                  {habits.available ? (
                    <div className="overview-completed">
                      <strong>
                        {habits.checked} / {habits.available}
                      </strong>
                      <HabitMarks
                        checked={habits.checked}
                        total={habits.available}
                      />
                    </div>
                  ) : (
                    <small>{t("habits.empty")}</small>
                  )}
                </div>
                <Link className="button button-outline" to="/habits">
                  {t("dashboard.details")}
                  <ArrowRight size={17} aria-hidden />
                </Link>
              </section>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
