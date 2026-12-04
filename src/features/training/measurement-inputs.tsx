import { useTranslation } from "react-i18next";
import { asDecimal } from "@/features/food/model";
import { Field } from "@/shared/ui";
import { unitFor } from "./model";
import type { Measurement, Performance } from "./model";

export function MeasurementInputs({
  fields,
  values,
  imperial,
  onUpdate,
}: {
  fields: Measurement[];
  values: Performance;
  imperial: boolean;
  onUpdate: (performance: Performance) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="measure-grid">
      {fields.map((field) => {
        const { label, multiplier } = unitFor(field, imperial);
        const value = values[field];
        const input =
          typeof value === "number"
            ? String(Number((value * multiplier).toFixed(3)))
            : (value ?? "");
        const freeText = field === "band" || field === "tempo";
        return (
          <Field
            key={field}
            label={t("training." + field) + (label ? " (" + label + ")" : "")}
            inputMode={freeText ? "text" : "decimal"}
            defaultValue={input}
            maxLength={freeText ? 40 : 14}
            onChange={(event) => event.target.setCustomValidity("")}
            onBlur={(event) => {
              const text = event.target.value.trim();
              if (text === input) return;
              const parsed = freeText ? text : asDecimal(text);
              if (
                typeof parsed === "number" &&
                (!Number.isFinite(parsed) ||
                  parsed > (field === "rpe" ? 10 : 1000000 * multiplier))
              ) {
                event.target.setCustomValidity(t("training.invalid"));
                event.target.reportValidity();
                return;
              }
              const next = { ...values };
              if (!text || parsed === null) delete next[field];
              else
                next[field] =
                  typeof parsed === "number"
                    ? Number((parsed / multiplier).toFixed(5))
                    : parsed;
              onUpdate(next);
            }}
          />
        );
      })}
    </div>
  );
}
