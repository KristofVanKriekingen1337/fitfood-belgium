import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { asDecimal, nutrientKeys, nutritionInput } from "@/features/food/model";
import { Button, Field, Notice } from "@/shared/ui";
import { saveTargets } from "./api";
import type { Targets } from "./model";

export function TargetsPanel({
  id,
  today,
  day,
  current,
  onClose,
  onSaved,
}: {
  id: string;
  today: string;
  day: string;
  current?: Targets;
  onClose: () => void;
  onSaved?: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [invalid, setInvalid] = useState(false);
  const mutation = useMutation({
    mutationFn: ({
      date,
      values,
      reason,
    }: {
      date: string;
      values: Targets;
      reason: string;
    }) => saveTargets(date, values, reason, id),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["targets", id] });
      await onSaved?.();
      onClose();
    },
  });
  return (
    <form
      className="panel form-panel form-stack"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const text = (name: string) => String(form.get(name) ?? "");
        const values = nutritionInput.safeParse(
          Object.fromEntries(
            nutrientKeys.map((key) => [key, asDecimal(text(key))]),
          ),
        );
        const water = asDecimal(text("water"));
        if (
          !values.success ||
          Number.isNaN(water) ||
          (water !== null && water > 20000)
        ) {
          setInvalid(true);
          return;
        }
        setInvalid(false);
        mutation.mutate({
          date: text("day"),
          values: { ...values.data, water },
          reason: text("reason"),
        });
      }}
    >
      <h2>{t("nutrition.targets")}</h2>
      <Field
        type="date"
        name="day"
        label={t("nutrition.targetDay")}
        min={today}
        defaultValue={day > today ? day : today}
        hint={t("nutrition.targetFuture")}
        required
      />
      <p className="muted">{t("food.blankNutrients")}</p>
      <div className="form-grid">
        {nutrientKeys.map((key) => (
          <Field
            label={t("food." + key)}
            name={key}
            inputMode="decimal"
            defaultValue={current?.[key] ?? ""}
            key={key}
          />
        ))}
        <Field
          label={t("nutrition.waterAmount")}
          name="water"
          inputMode="decimal"
          defaultValue={current?.water ?? ""}
        />
      </div>
      <Field
        label={t("nutrition.targetReason")}
        name="reason"
        maxLength={500}
        hint={t("common.optional")}
      />
      {(invalid || mutation.isError) && (
        <Notice tone="error">
          {t(invalid ? "nutrition.invalid" : "common.error")}
        </Notice>
      )}
      <div className="actions">
        <Button type="submit" disabled={mutation.isPending}>
          {t("common.save")}
        </Button>
        <Button variant="ghost" onClick={onClose} disabled={mutation.isPending}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}
