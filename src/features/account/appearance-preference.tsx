import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { appearanceTheme } from "@/shared/appearance-theme";
import type { AppearanceTheme } from "@/shared/appearance-theme";
import { Button, Notice, Select } from "@/shared/ui";
import { saveAppearanceTheme } from "./api";

export function AppearancePreference({ saved }: { saved: AppearanceTheme }) {
  const { t } = useTranslation();
  const heading = useId();
  const help = useId();
  const [draft, setDraft] = useState<AppearanceTheme>();
  const selected = draft ?? saved;
  const mutation = useMutation({
    mutationFn: saveAppearanceTheme,
    onSuccess: () => setDraft(undefined),
  });

  return (
    <form
      className="panel form-panel form-stack"
      aria-labelledby={heading}
      onSubmit={(event) => {
        event.preventDefault();
        if (selected !== saved && !mutation.isPending)
          mutation.mutate(selected);
      }}
    >
      <div>
        <h2 id={heading}>{t("account.appearance")}</h2>
        <p id={help} className="muted">
          {t("account.appearanceThemeHelp")}
        </p>
      </div>
      <Select
        label={t("account.appearanceTheme")}
        aria-describedby={help}
        value={selected}
        disabled={mutation.isPending}
        onChange={(event) => {
          mutation.reset();
          setDraft(appearanceTheme.parse(event.target.value));
        }}
      >
        <option value="basic">{t("account.appearanceThemeBasic")}</option>
        <option value="fancy">{t("account.appearanceThemeFancy")}</option>
      </Select>
      {mutation.isError && <Notice tone="error">{t("common.error")}</Notice>}
      {mutation.isSuccess && (
        <Notice>{t("account.appearanceThemeSaved")}</Notice>
      )}
      <div>
        <Button
          type="submit"
          disabled={selected === saved || mutation.isPending}
        >
          {t(
            mutation.isPending
              ? "common.saving"
              : "account.saveAppearanceTheme",
          )}
        </Button>
      </div>
    </form>
  );
}
