import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { diaryTheme } from "@/features/nutrition/diary-theme";
import type { DiaryTheme } from "@/features/nutrition/diary-theme";
import { Button, Notice, Select } from "@/shared/ui";
import { saveDiaryTheme } from "./api";

export function DiaryThemePreference({ saved }: { saved: DiaryTheme }) {
  const { t } = useTranslation();
  const heading = useId();
  const help = useId();
  const [draft, setDraft] = useState<DiaryTheme>();
  const selected = draft ?? saved;
  const mutation = useMutation({
    mutationFn: saveDiaryTheme,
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
        <h2 id={heading}>{t("account.diaryAppearance")}</h2>
        <p id={help} className="muted">
          {t("account.diaryThemeHelp")}
        </p>
      </div>
      <Select
        label={t("account.diaryTheme")}
        aria-describedby={help}
        value={selected}
        disabled={mutation.isPending}
        onChange={(event) => {
          mutation.reset();
          setDraft(diaryTheme.parse(event.target.value));
        }}
      >
        <option value="basic">{t("account.diaryThemeBasic")}</option>
        <option value="fancy">{t("account.diaryThemeFancy")}</option>
      </Select>
      {mutation.isError && <Notice tone="error">{t("common.error")}</Notice>}
      {mutation.isSuccess && <Notice>{t("account.diaryThemeSaved")}</Notice>}
      <div>
        <Button
          type="submit"
          disabled={selected === saved || mutation.isPending}
        >
          {t(mutation.isPending ? "common.saving" : "account.saveDiaryTheme")}
        </Button>
      </div>
    </form>
  );
}
