import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { optionalMenuItems } from "@/shared/menu-items";
import type { OptionalMenuItem } from "@/shared/menu-items";
import { Button, Notice } from "@/shared/ui";
import { saveMenuPreferences } from "./api";

export function MenuVisibility({
  saved,
  onSaved,
}: {
  saved: OptionalMenuItem[];
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const heading = useId();
  const [draft, setDraft] = useState<OptionalMenuItem[]>();
  const hidden = draft ?? saved;
  const dirty = optionalMenuItems.some(
    ({ id }) => hidden.includes(id) !== saved.includes(id),
  );
  const mutation = useMutation({
    mutationFn: saveMenuPreferences,
    onSuccess: async () => {
      await onSaved();
      setDraft(undefined);
    },
  });

  return (
    <form
      className="panel form-panel form-stack"
      aria-labelledby={heading}
      onSubmit={(event) => {
        event.preventDefault();
        if (dirty && !mutation.isPending) mutation.mutate(hidden);
      }}
    >
      <div>
        <h2 id={heading}>{t("account.menuVisibility")}</h2>
        <p className="muted">{t("account.menuVisibilityHelp")}</p>
      </div>
      <fieldset
        className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2"
        disabled={mutation.isPending}
      >
        <legend className="sr-only">{t("account.menuVisibility")}</legend>
        {optionalMenuItems.map(({ id, label }) => (
          <label className="check-label" key={id}>
            <input
              type="checkbox"
              checked={!hidden.includes(id)}
              onChange={(event) => {
                const visible = event.target.checked;
                mutation.reset();
                setDraft((current) =>
                  visible
                    ? (current ?? saved).filter((item) => item !== id)
                    : [...(current ?? saved), id],
                );
              }}
            />
            <span className="min-w-0 [overflow-wrap:anywhere]">{t(label)}</span>
          </label>
        ))}
      </fieldset>
      {mutation.isError && <Notice tone="error">{t("common.error")}</Notice>}
      {mutation.isSuccess && (
        <Notice>{t("account.menuVisibilitySaved")}</Notice>
      )}
      <div>
        <Button type="submit" disabled={!dirty || mutation.isPending}>
          {t(
            mutation.isPending ? "common.saving" : "account.saveMenuVisibility",
          )}
        </Button>
      </div>
    </form>
  );
}
