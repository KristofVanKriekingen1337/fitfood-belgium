import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Profile } from "@/features/account/api";
import { asDecimal } from "@/features/food/model";
import { unitFor } from "@/features/training/model";
import { Button, Field, Notice, Select, Spinner } from "@/shared/ui";
import {
  addCoachingMeasurement,
  bodyMeasurements,
  bodyMetrics,
  removeMeasurement,
  saveMeasurement,
} from "./api";
import type {
  BodyMeasurement,
  BodyMetric,
  CoachingReport,
  MeasurementDraft,
} from "./api";
import { BodySummary } from "./report-summary";
import { ReportChart } from "./report-chart";

export function BodyPanel({
  profile,
  fancy,
  from,
  to,
  today,
  coaching,
}: {
  profile: Profile;
  fancy: boolean;
  from: string;
  to: string;
  today: string;
  coaching?: CoachingReport;
}) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const [metric, setMetric] = useState<BodyMetric>("bodyweight");
  const [editing, setEditing] = useState<BodyMeasurement | "new">();
  const [deleting, setDeleting] = useState("");
  const [invalid, setInvalid] = useState(false);
  const id = profile.user_id;
  const key = coaching
    ? ["coaching-data", coaching.actor, coaching.relation, "body", id]
    : ["body", id];
  const query = useQuery({
    queryKey: [...key, from, to, metric],
    queryFn: () => bodyMeasurements(id, from, to, metric),
  });
  const { multiplier, label } =
    metric === "body_fat"
      ? { multiplier: 1, label: "%" }
      : unitFor(
          metric === "bodyweight" ? "weight" : "height",
          profile.units === "imperial",
        );
  const number = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 2,
  }).format;
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const selected = editing === "new" ? undefined : editing;
  const mutation = useMutation({
    mutationFn: (
      change:
        | { remove: string }
        | {
            data: MeasurementDraft;
            id?: string;
          },
    ) =>
      "remove" in change
        ? removeMeasurement(change.remove)
        : coaching
          ? addCoachingMeasurement(coaching.relation, change.data)
          : saveMeasurement(change.data, change.id),
    onSuccess: async () => {
      setEditing(undefined);
      setDeleting("");
      await client.invalidateQueries({ queryKey: key });
    },
    onError: () => {
      if (coaching)
        return client.invalidateQueries({
          queryKey: ["coaching-member", coaching.actor, coaching.relation],
        });
    },
  });
  const rows = [
    ...new Map(
      query.data?.map((row) => [
        row.measured_on,
        {
          day: row.measured_on,
          actual: row.quantity * multiplier,
          target: null,
          partial: false,
        },
      ]),
    ).values(),
  ];
  return (
    <div className="page-stack">
      <div className="search-bar">
        <Select
          label={t("reporting.metric")}
          value={metric}
          disabled={mutation.isPending}
          onChange={(event) => {
            mutation.reset();
            setEditing(undefined);
            setMetric(event.target.value as BodyMetric);
          }}
        >
          {bodyMetrics.map((item) => (
            <option key={item} value={item}>
              {t("reporting.measurements." + item)}
            </option>
          ))}
        </Select>
        <Button
          disabled={mutation.isPending}
          onClick={() => {
            mutation.reset();
            setInvalid(false);
            setEditing("new");
          }}
        >
          {t("reporting.addMeasurement")}
        </Button>
      </div>
      {coaching && mutation.isSuccess && (
        <Notice>{t("reporting.measurementSaved")}</Notice>
      )}
      {editing && (
        <form
          className="panel form-panel form-stack"
          key={editing === "new" ? "new" : editing.id}
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const value = asDecimal(String(data.get("quantity") ?? ""));
            const day = String(data.get("date") ?? "");
            if (
              !day ||
              day > today ||
              value === null ||
              value <= 0 ||
              value / multiplier > (metric === "body_fat" ? 100 : 1500)
            ) {
              setInvalid(true);
              return;
            }
            setInvalid(false);
            mutation.mutate({
              data: { measured_on: day, metric, quantity: value / multiplier },
              id: selected?.id,
            });
          }}
        >
          <h2>{t("reporting.measurements." + metric)}</h2>
          <Field
            name="date"
            type="date"
            label={t("reporting.date")}
            defaultValue={
              selected?.measured_on ?? (coaching && to < today ? to : today)
            }
            max={today}
            required
          />
          <Field
            name="quantity"
            label={t("reporting.value") + " (" + label + ")"}
            inputMode="decimal"
            defaultValue={
              selected
                ? String(Number((selected.quantity * multiplier).toFixed(3)))
                : ""
            }
            required
          />
          {invalid && <Notice tone="error">{t("training.invalid")}</Notice>}
          <div className="actions">
            <Button disabled={mutation.isPending} type="submit">
              {t("common.save")}
            </Button>
            <Button variant="ghost" onClick={() => setEditing(undefined)}>
              {t("common.cancel")}
            </Button>
          </div>
        </form>
      )}
      {query.isPending && <Spinner />}
      {query.isError && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {mutation.isError && <Notice tone="error">{t("common.error")}</Notice>}
      {query.isSuccess && (
        <ReportChart
          summary={
            fancy && (
              <BodySummary
                title={t("reporting.measurements." + metric)}
                unit={label}
                rows={rows}
              />
            )
          }
          rows={rows}
          mode="line"
          unit={label}
          target={false}
        />
      )}
      {query.data?.map((row) => (
        <article className="panel heading-actions" key={row.id}>
          <div>
            <h2>
              {number(row.quantity * multiplier)} {label}
            </h2>
            <p className="muted">
              {date.format(new Date(row.measured_on + "T12:00:00Z"))}
            </p>
          </div>
          {!coaching &&
            (deleting === row.id ? (
              <div className="actions">
                <span>{t("reporting.removeMeasurement")}</span>
                <Button
                  variant="outline"
                  onClick={() => mutation.mutate({ remove: row.id })}
                  disabled={mutation.isPending}
                >
                  {t("common.delete")}
                </Button>
                <Button variant="ghost" onClick={() => setDeleting("")}>
                  {t("common.cancel")}
                </Button>
              </div>
            ) : (
              <div className="actions">
                <Button
                  variant="outline"
                  onClick={() => {
                    setInvalid(false);
                    setEditing(row);
                  }}
                >
                  {t("common.edit")}
                </Button>
                <Button variant="ghost" onClick={() => setDeleting(row.id)}>
                  {t("common.delete")}
                </Button>
              </div>
            ))}
        </article>
      ))}
    </div>
  );
}
