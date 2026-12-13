import { LockKeyhole } from "lucide-react";
import { useTranslation } from "react-i18next";
import { categories } from "./badge-catalog";
export function CategoryPicker({
  value,
  change,
}: {
  value: string;
  change: (category: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="form-stack">
      <label>
        {t("engagement.category")}
        <select value={value} onChange={(event) => change(event.target.value)}>
          <option value="">{t("engagement.allCategories")}</option>
          {Object.keys(categories).map((key) => (
            <option key={key} value={key}>
              {t("engagement.categories." + key)}
            </option>
          ))}
        </select>
      </label>
      {value === "misc" && (
        <p className="muted">{t("engagement.activityHint")}</p>
      )}
    </div>
  );
}
export function SecretCard() {
  const { t } = useTranslation();
  return (
    <article className="panel badge-card form-stack" data-earned="false">
      <div className="badge-gem">
        <LockKeyhole aria-hidden="true" />
      </div>
      <div>
        <h2>{t("engagement.hiddenBadge")} · ???</h2>
        <p>{t("engagement.hiddenHint")}</p>
      </div>
    </article>
  );
}
