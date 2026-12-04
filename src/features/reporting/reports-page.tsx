import { useQuery } from "@tanstack/react-query";
import { Award } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { Profile } from "@/features/account/api";
import { nutrientKeys } from "@/features/food/model";
import { localDay, moveDay } from "@/features/nutrition/model";
import { ExercisePicker } from "@/features/training/exercise-picker";
import { exerciseName, unitFor } from "@/features/training/model";
import type { Exercise, Measurement } from "@/features/training/model";
import { Button, Field, Notice, Select, Spinner } from "@/shared/ui";
import { nutritionDays, personalBest, trainingDays } from "./api";
import type { NutritionMetric } from "./api";
import { BodyPanel } from "./body-panel";
import { datePresets, groupNutrition, periodStart } from "./model";
import type { DatePreset, Group } from "./model";
import { ReportChart } from "./report-chart";

export function ReportsPage({ profile }: { profile: Profile }) {
  const { t, i18n } = useTranslation();
  const today = localDay(profile.timezone);
  const id = profile.user_id;
  const [tab, setTab] = useState<"nutrition" | "training" | "body">(
    "nutrition",
  );
  const [period, setPeriod] = useState<DatePreset>("days30");
  const [from, setFrom] = useState(periodStart(today, "days30"));
  const [to, setTo] = useState(today);
  const [metric, setMetric] = useState<NutritionMetric>("kcal");
  const [chart, setChart] = useState<"line" | "bar">("line");
  const [group, setGroup] = useState<Group>("daily");
  const [aggregation, setAggregation] = useState<"sum" | "average">("sum");
  const [exercise, setExercise] = useState<Exercise>();
  const [measure, setMeasure] = useState<Measurement>();
  const [best, setBest] = useState(false);
  const valid = Boolean(from && to && from <= to && to <= moveDay(from, 729));
  const nutrition = useQuery({
    queryKey: ["reports", id, "nutrition", from, to, metric],
    queryFn: () => nutritionDays(id, from, to, metric),
    enabled: valid && tab === "nutrition",
  });
  const training = useQuery({
    queryKey: ["reports", id, "training", from, to, exercise?.id, measure],
    queryFn: () =>
      exercise && measure
        ? trainingDays(id, from, to, exercise.id, measure)
        : [],
    enabled: valid && tab === "training" && Boolean(exercise && measure),
  });
  const record = useQuery({
    queryKey: ["reports", id, "record", exercise?.id, measure],
    queryFn: () =>
      exercise && measure ? personalBest(id, exercise.id, measure) : null,
    enabled: tab === "training" && Boolean(exercise && measure),
  });
  const unit = measure
    ? unitFor(measure, profile.units === "imperial")
    : { multiplier: 1, label: "" };
  const number = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 2,
  }).format;
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  return (
    <div className="page-stack">
      <header className="page-heading">
        <h1>{t("reporting.title")}</h1>
        <p>{t("reporting.subtitle")}</p>
      </header>
      <div className="actions">
        {(["nutrition", "training", "body"] as const).map((value) => (
          <Button
            variant="outline"
            aria-pressed={tab === value}
            onClick={() => setTab(value)}
            key={value}
          >
            {t("reporting." + value)}
          </Button>
        ))}
      </div>
      <div className="panel filter-fields">
        <Select
          label={t("reporting.period")}
          value={period}
          onChange={(event) => {
            const preset = event.target.value as DatePreset;
            setPeriod(preset);
            if (preset !== "custom") {
              setFrom(periodStart(today, preset));
              setTo(today);
            }
          }}
        >
          {datePresets.map((value) => (
            <option key={value} value={value}>
              {t("reporting." + value)}
            </option>
          ))}
        </Select>
        <Field
          type="date"
          label={t("reporting.from")}
          value={from}
          onChange={(event) => {
            setPeriod("custom");
            setFrom(event.target.value);
          }}
        />
        <Field
          type="date"
          label={t("reporting.to")}
          value={to}
          onChange={(event) => {
            setPeriod("custom");
            setTo(event.target.value);
          }}
        />
        {tab !== "body" && (
          <Select
            label={t("reporting.chartType")}
            value={chart}
            onChange={(event) => setChart(event.target.value as "line" | "bar")}
          >
            <option value="line">{t("reporting.line")}</option>
            <option value="bar">{t("reporting.bar")}</option>
          </Select>
        )}
      </div>
      {!valid && <Notice tone="error">{t("reporting.invalidRange")}</Notice>}
      {valid && tab === "nutrition" && (
        <>
          <div className="filter-fields">
            <Select
              label={t("reporting.metric")}
              value={metric}
              onChange={(event) =>
                setMetric(event.target.value as NutritionMetric)
              }
            >
              {[...nutrientKeys, "water"].map((item) => (
                <option value={item} key={item}>
                  {t(item === "water" ? "nutrition.water" : "food." + item)}
                </option>
              ))}
            </Select>
            <Select
              label={t("reporting.group")}
              value={group}
              onChange={(event) => setGroup(event.target.value as Group)}
            >
              {(["daily", "weekly", "monthly", "yearly"] as const).map(
                (item) => (
                  <option value={item} key={item}>
                    {t("reporting." + item)}
                  </option>
                ),
              )}
            </Select>
            {group !== "daily" && (
              <Select
                label={t("reporting.statistic")}
                value={aggregation}
                onChange={(event) =>
                  setAggregation(event.target.value as "sum" | "average")
                }
              >
                <option value="sum">{t("reporting.sum")}</option>
                <option value="average">{t("reporting.average")}</option>
              </Select>
            )}
          </div>
          {nutrition.isPending && <Spinner />}
          {nutrition.isError && (
            <div className="actions">
              <Notice tone="error">{t("common.error")}</Notice>
              <Button
                variant="outline"
                onClick={() => void nutrition.refetch()}
              >
                {t("common.retry")}
              </Button>
            </div>
          )}
          {nutrition.data && (
            <ReportChart
              rows={groupNutrition(nutrition.data, group, aggregation)}
              mode={chart}
              unit={
                metric === "water" ? "ml" : metric === "kcal" ? "kcal" : "g"
              }
              target
              diaryLinks={group === "daily"}
            />
          )}
        </>
      )}
      {valid && tab === "training" && (
        <>
          {exercise ? (
            <div className="heading-actions">
              <h2>{exerciseName(exercise, i18n.language)}</h2>
              <Button
                variant="outline"
                onClick={() => {
                  setExercise(undefined);
                  setMeasure(undefined);
                }}
              >
                {t("training.selectExercise")}
              </Button>
            </div>
          ) : (
            <div className="panel form-stack">
              <p>{t("reporting.firstExercise")}</p>
              <ExercisePicker
                owner={id}
                onPick={(value) => {
                  setExercise(value);
                  setMeasure(
                    value.fields.find(
                      (field) => field !== "band" && field !== "tempo",
                    ),
                  );
                }}
              />
            </div>
          )}
          {exercise && (
            <div className="actions">
              <Select
                label={t("reporting.metric")}
                value={measure ?? ""}
                onChange={(event) =>
                  setMeasure(event.target.value as Measurement)
                }
              >
                {!measure && <option value="">{t("common.none")}</option>}
                {exercise.fields
                  .filter((field) => field !== "band" && field !== "tempo")
                  .map((field) => (
                    <option key={field} value={field}>
                      {t("training." + field)}
                    </option>
                  ))}
              </Select>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={best}
                  onChange={(event) => setBest(event.target.checked)}
                />
                {t("reporting.bestSet")}
              </label>
            </div>
          )}
          {exercise && measure && training.isPending && <Spinner />}
          {(training.isError || record.isError) && (
            <div className="actions">
              <Notice tone="error">{t("common.error")}</Notice>
              <Button
                variant="outline"
                onClick={() =>
                  void Promise.all([training.refetch(), record.refetch()])
                }
              >
                {t("common.retry")}
              </Button>
            </div>
          )}
          {record.data && (
            <section className="panel panel-empty">
              <Award size={23} aria-hidden="true" />
              <h2>{t("reporting.best")}</h2>
              <p>
                {number(record.data.value * unit.multiplier)} {unit.label} ·{" "}
                {date.format(new Date(record.data.day + "T12:00:00Z"))}
              </p>
              <Link
                className="text-link"
                to={"/workouts/" + record.data.workout_id}
              >
                {t("reporting.bestEvidence")}
              </Link>
            </section>
          )}
          {training.data && (
            <ReportChart
              rows={training.data.map((row) => {
                const value = best ? row.best_set : row.actual;
                return {
                  day: row.day,
                  actual: value === null ? null : value * unit.multiplier,
                  target:
                    best || row.target === null
                      ? null
                      : row.target * unit.multiplier,
                  partial: false,
                };
              })}
              mode={chart}
              unit={unit.label}
              target={!best}
            />
          )}
        </>
      )}
      {valid && tab === "body" && (
        <BodyPanel profile={profile} from={from} to={to} today={today} />
      )}
    </div>
  );
}
