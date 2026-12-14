import { useTranslation } from "react-i18next";
import type { FoodCategory } from "./model";
export function categoryName(
  category: FoodCategory | undefined,
  language: string,
) {
  return (language === "nl" ? category?.name_nl : category?.name_en) ?? "—";
}

export function useFoodFormat() {
  const { i18n } = useTranslation();
  const format = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 3,
  });
  return (value: number | null | undefined, unit = "") =>
    value == null || !Number.isFinite(value) || value < 0
      ? "—"
      : format.format(value) + (unit ? " " + unit : "");
}
