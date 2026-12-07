import { Beef, Droplet, Flame, Wheat } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { nutrientKeys } from "@/features/food/model";
import type { NutrientKey } from "@/features/food/model";
import type { DiaryEntry, summarize, Targets } from "./model";

const macros = ["protein", "carbs", "fat"] as const;
const icons: Record<NutrientKey, LucideIcon> = {
  kcal: Flame,
  protein: Beef,
  carbs: Wheat,
  fat: Droplet,
  saturated: Droplet,
  unsaturated: Droplet,
};

function formatNutrient(
  key: NutrientKey,
  value: number | null,
  number: (value: number) => string,
) {
  if (value === null) return "—";
  return number(value) + (key === "kcal" ? " kcal" : " g");
}

export function FancyDiaryNutrition({
  totals,
  targets,
  number,
}: {
  totals: ReturnType<typeof summarize>;
  targets?: Targets;
  number: (value: number) => string;
}) {
  const { t } = useTranslation();
  const calories = totals.kcal;
  const target = targets?.kcal;
  const progress =
    calories.value !== null && target != null && target > 0
      ? Math.min(calories.value / target, 1)
      : 0;

  return (
    <section className="panel fancy-summary" aria-label={t("nutrition.totals")}>
      <div
        className="fancy-calories"
        style={{ "--calorie-progress": `${progress * 100}%` } as CSSProperties}
      >
        <div className="fancy-calorie-content">
          <Flame size={23} aria-hidden="true" />
          <h2>{t("food.kcal")}</h2>
          <strong>{formatNutrient("kcal", calories.value, number)}</strong>
          {target != null && (
            <small>
              {t("nutrition.ofTarget", {
                value: formatNutrient("kcal", target, number),
              })}
            </small>
          )}
          {calories.partial && <small>{t("nutrition.partial")}</small>}
        </div>
      </div>
      <div className="fancy-macros form-stack">
        <h2>{t("nutrition.macros")}</h2>
        <div className="fancy-macro-grid">
          {macros.map((key) => {
            const Icon = icons[key];
            const { value, partial } = totals[key];
            const goal = targets?.[key];
            return (
              <div className="fancy-macro" key={key} data-nutrient={key}>
                <h3>
                  <Icon size={20} aria-hidden="true" />
                  <span>
                    {t(
                      key === "carbs" ? "nutrition.macroCarbs" : "food." + key,
                    )}
                  </span>
                </h3>
                <p>
                  <strong>{formatNutrient(key, value, number)}</strong>
                  {goal != null && (
                    <small className="muted">
                      {" "}
                      {t("nutrition.ofTarget", {
                        value: formatNutrient(key, goal, number),
                      })}
                    </small>
                  )}
                </p>
                {goal != null && goal > 0 && value !== null && (
                  <progress
                    aria-label={t("food." + key)}
                    max={goal}
                    value={Math.min(value, goal)}
                  />
                )}
                {partial && (
                  <small className="muted">{t("nutrition.partial")}</small>
                )}
              </div>
            );
          })}
        </div>
        <dl className="fancy-fat-details">
          {(["saturated", "unsaturated"] as const).map((key) => (
            <div key={key}>
              <dt>{t("food." + key)}</dt>
              <dd>
                {formatNutrient(key, totals[key].value, number)}
                {totals[key].partial && (
                  <small> · {t("nutrition.partial")}</small>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function FancyDiaryTargetList({
  targets,
  number,
}: {
  targets: Targets;
  number: (value: number) => string;
}) {
  const { t } = useTranslation();
  return (
    <dl className="fancy-target-list">
      {nutrientKeys.map((key) => {
        const value = targets[key];
        if (value === null) return null;
        const Icon = icons[key];
        return (
          <div key={key}>
            <dt>
              <Icon size={17} aria-hidden="true" />
              {t("food." + key)}
            </dt>
            <dd>{formatNutrient(key, value, number)}</dd>
          </div>
        );
      })}
      {targets.water != null && (
        <div>
          <dt>
            <Droplet size={17} aria-hidden="true" />
            {t("nutrition.water")}
          </dt>
          <dd>{number(targets.water)} ml</dd>
        </div>
      )}
    </dl>
  );
}

export function FancyDiaryEntryNutrition({
  entry,
  number,
}: {
  entry: DiaryEntry;
  number: (value: number) => string;
}) {
  const { t } = useTranslation();
  return (
    <dl className="fancy-entry-nutrition">
      {(["kcal", ...macros] as const).map((key) => {
        const value = entry.values_per_unit[key];
        if (value == null) return null;
        const Icon = icons[key];
        return (
          <div key={key} data-nutrient={key}>
            <dt>
              <Icon size={14} aria-hidden="true" />
              <span className="sr-only">{t("food." + key)}</span>
            </dt>
            <dd>{formatNutrient(key, value * entry.quantity, number)}</dd>
          </div>
        );
      })}
    </dl>
  );
}
