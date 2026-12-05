import { useTranslation } from "react-i18next";
import { foodMeasurement } from "./model";
import type { DiaryEntry } from "./model";

export function DiaryAmount({ entry }: { entry: DiaryEntry }) {
  const { t, i18n } = useTranslation();
  const number = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 3,
  }).format;
  const measurement = foodMeasurement(entry);
  if (!measurement) {
    return (
      <>
        {number(entry.quantity)}{" "}
        {entry.unit === "portion" ? t("nutrition.portion") : entry.unit}
      </>
    );
  }
  const total = `${number(measurement.amount)} ${measurement.basis}`;
  if (measurement.count === null) return <>{total}</>;
  const portions = measurement.sizeName
    ? `${number(measurement.count)} × ${measurement.sizeName}`
    : t("nutrition.loggedPortionCount", {
        count: measurement.count,
        value: number(measurement.count),
      });
  return (
    <>
      {portions} ({total})
    </>
  );
}
