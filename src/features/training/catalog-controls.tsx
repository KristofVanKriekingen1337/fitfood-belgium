import { useTranslation } from "react-i18next";
import { Button } from "@/shared/ui";
import { taxonomy } from "./taxonomy";
export function CatalogControls({
  filters,
  update,
  clear,
}: {
  filters: Record<string, string>;
  update: (key: string, value: string) => void;
  clear: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <div className="actions">
        {["all", "mine", "favorites", "publicCatalog"].map((scope) => (
          <Button
            key={scope}
            aria-pressed={(filters.scope || "all") === scope}
            variant={(filters.scope || "all") === scope ? "primary" : "outline"}
            onClick={() => update("scope", scope)}
          >
            {t("training." + scope)}
          </Button>
        ))}
      </div>
      <details>
        <summary>{t("training.filters")}</summary>
        <div className="form-grid">
          {Object.entries({
            ...taxonomy,
            source: ["fitfood", "free-exercise-db"],
            verification: ["needs_review", "reviewed", "imported"],
            missing: ["images", "instructions"],
            sort: ["asc", "desc", "recent"],
          }).map(([key, values]) => (
            <label key={key} className="field">
              {t("training." + key)}
              <select
                value={filters[key] ?? ""}
                onChange={(event) => update(key, event.target.value)}
              >
                <option value="">{t("training.allValues")}</option>
                {values.map((value) => (
                  <option key={value} value={value}>
                    {t("training." + value, { defaultValue: value })}
                  </option>
                ))}
                {["level", "force", "mechanic", "equipment"].includes(key) && (
                  <option value="unspecified">
                    {t("training.unspecified")}
                  </option>
                )}
              </select>
            </label>
          ))}
        </div>
        <Button variant="ghost" onClick={clear}>
          {t("training.clear")}
        </Button>
      </details>
    </>
  );
}
