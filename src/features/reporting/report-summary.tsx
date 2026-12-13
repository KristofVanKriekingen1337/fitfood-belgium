import { Dumbbell, Flame, Scale, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { NutritionDay, TrainingDay } from "./api";
import { nutritionSummary, trainingSummary, bodySummary } from "./model";

type Stat = {
  label: string;
  value: number | null;
  unit?: string;
  partial?: boolean;
};

function Summary({
  icon: Icon,
  title,
  stats,
}: {
  icon: LucideIcon;
  title: string;
  stats: Stat[];
}) {
  const { t, i18n } = useTranslation();
  const number = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 2,
  });
  return (
    <div className="report-summary">
      <h2>
        <Icon aria-hidden="true" />
        {title}
      </h2>
      <dl>
        {stats.map(({ label, value, unit, partial }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {value === null ? (
                "—"
              ) : (
                <>
                  {number.format(value)} {unit && <span>{unit}</span>}
                </>
              )}
              {partial && <small>{t("nutrition.partial")}</small>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function NutritionSummary({
  days,
  title,
  unit,
}: {
  days: NutritionDay[];
  title: string;
  unit: string;
}) {
  const { t } = useTranslation();
  const { average, count, target, partial } = nutritionSummary(days);
  return (
    <Summary
      title={title}
      icon={Flame}
      stats={[
        { label: t("reporting.dailyAverage"), value: average, unit, partial },
        { label: t("reporting.endTarget"), value: target, unit },
        { label: t("reporting.observed"), value: count },
      ]}
    />
  );
}

export function TrainingSummary({ days }: { days: TrainingDay[] }) {
  const { t } = useTranslation();
  const { sets, active } = trainingSummary(days);
  return (
    <Summary
      title={t("reporting.training")}
      icon={Dumbbell}
      stats={[
        {
          label: t("reporting.sets"),
          value: sets,
        },
        {
          label: t("reporting.active"),
          value: active,
        },
      ]}
    />
  );
}

export function BodySummary({
  rows,
  title,
  unit,
}: {
  rows: { actual: number }[];
  title: string;
  unit: string;
}) {
  const { t } = useTranslation();
  const { latest, change } = bodySummary(rows);
  return (
    <Summary
      title={title}
      icon={Scale}
      stats={[
        { label: t("reporting.latest"), value: latest, unit },
        {
          label: t("reporting.change"),
          value: change,
          unit,
        },
      ]}
    />
  );
}
