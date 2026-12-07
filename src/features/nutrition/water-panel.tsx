import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Droplets } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { asDecimal } from "@/features/food/model";
import { Button, Field, Notice } from "@/shared/ui";
import { removeWater, saveWater } from "./api";
import type { WaterEntry } from "./model";

export function WaterPanel({
  owner,
  day,
  entries,
  target,
  fancy = false,
}: {
  owner: string;
  day: string;
  entries: WaterEntry[];
  target?: number | null;
  fancy?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const [amount, setAmount] = useState("");
  const [editing, setEditing] = useState<string>();
  const [deleteId, setDeleteId] = useState("");
  const [invalid, setInvalid] = useState(false);
  const format = new Intl.NumberFormat(i18n.language).format;
  const total = entries.reduce((sum, item) => sum + item.millilitres, 0);
  const mutation = useMutation({
    mutationFn: (
      updated: { entry?: string; ml: number } | { remove: string },
    ) =>
      "remove" in updated
        ? removeWater(updated.remove)
        : saveWater(day, updated.ml, updated.entry),
    onSuccess: async () => {
      setEditing(undefined);
      setDeleteId("");
      setAmount("");
      await client.invalidateQueries({ queryKey: ["water", owner] });
    },
  });
  const amounts = fancy ? [500, 750, 1000] : [250, 500, 750, 1000];
  const controls = (
    <>
      <div className="actions">
        {amounts.map((ml) => (
          <Button
            variant="outline"
            key={ml}
            disabled={mutation.isPending}
            onClick={() => mutation.mutate({ ml })}
          >
            + {format(ml)} ml
          </Button>
        ))}
      </div>
      <form
        className="search-bar"
        onSubmit={(event) => {
          event.preventDefault();
          const ml = asDecimal(amount);
          if (!ml || !Number.isInteger(ml) || ml > 20000) {
            setInvalid(true);
            return;
          }
          setInvalid(false);
          mutation.mutate({ ml, entry: editing });
        }}
      >
        <Field
          label={t("nutrition.waterAmount")}
          inputMode="numeric"
          value={amount}
          onChange={(event) => {
            setAmount(event.target.value);
            setInvalid(false);
          }}
          error={invalid ? t("nutrition.invalid") : undefined}
          required
        />
        <Button type="submit" disabled={mutation.isPending}>
          {t(editing ? "common.save" : "nutrition.addWater")}
        </Button>
        {editing && (
          <Button
            variant="ghost"
            onClick={() => {
              setEditing(undefined);
              setAmount("");
            }}
          >
            {t("common.cancel")}
          </Button>
        )}
      </form>
      {entries.length === 0 && (
        <p className="muted">{t("nutrition.waterEmpty")}</p>
      )}
      {!fancy && mutation.isError && (
        <Notice tone="error">{t("common.error")}</Notice>
      )}
      {entries.map((item) => (
        <div key={item.id} className="heading-actions small-record">
          <span>{format(item.millilitres)} ml</span>
          {deleteId === item.id ? (
            <div className="actions">
              <span>{t("nutrition.deleteWater")}</span>
              <Button
                variant="outline"
                onClick={() => mutation.mutate({ remove: item.id })}
                disabled={mutation.isPending}
              >
                {t("common.delete")}
              </Button>
              <Button variant="ghost" onClick={() => setDeleteId("")}>
                {t("common.cancel")}
              </Button>
            </div>
          ) : (
            <div className="actions">
              <Button
                variant="ghost"
                onClick={() => {
                  setEditing(item.id);
                  setAmount(String(item.millilitres));
                }}
              >
                {t("common.edit")}
              </Button>
              <Button variant="ghost" onClick={() => setDeleteId(item.id)}>
                {t("common.delete")}
              </Button>
            </div>
          )}
        </div>
      ))}
    </>
  );
  return (
    <section
      className={fancy ? "panel form-stack fancy-water" : "panel form-stack"}
    >
      <div className="heading-actions">
        <h2>
          <Droplets className="inline-icon" size={20} aria-hidden="true" />
          {t("nutrition.water")}
        </h2>
        <strong>{entries.length || fancy ? format(total) + " ml" : "—"}</strong>
      </div>
      {target != null && (
        <span className="muted">
          {t("nutrition.targetValue", { value: format(target) + " ml" })}
        </span>
      )}
      {fancy ? (
        <>
          {target != null && target > 0 && (
            <progress
              aria-label={t("nutrition.water")}
              max={target}
              value={Math.min(total, target)}
            />
          )}
          <div>
            <Button
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate({ ml: 250 })}
            >
              + {format(250)} ml
            </Button>
          </div>
          {mutation.isError && (
            <Notice tone="error">{t("common.error")}</Notice>
          )}
          <details>
            <summary>{t("nutrition.manageWater")}</summary>
            <div className="form-stack">{controls}</div>
          </details>
        </>
      ) : (
        controls
      )}
    </section>
  );
}
