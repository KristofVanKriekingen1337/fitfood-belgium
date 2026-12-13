import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button, Field, Select, Spinner, Textarea, Notice } from "@/shared/ui";
import { manage, useItems } from "./dashboard-api";
import type { Item } from "./dashboard-model";
import { FeedbackError } from "./coaching-info";

export function AssignedItems({
  actor,
  relation,
}: {
  actor: string;
  relation: string;
}) {
  const { t } = useTranslation();
  const query = useItems(actor, relation);
  const client = useQueryClient();
  const [editing, setEditing] = useState<{
    type: "habit" | "goal";
    item?: Item;
    request?: string;
  }>();
  const [release, setRelease] = useState("");
  const mutation = useMutation({
    mutationFn: ({
      type,
      data,
    }: {
      type: "habit" | "goal" | "release";
      data: object;
    }) => manage(relation, type, data),
    onSuccess: async () => {
      setEditing(undefined);
      setRelease("");
      await Promise.all([
        query.refetch(),
        client.invalidateQueries({ queryKey: ["trainee-cards", actor] }),
      ]);
    },
  });
  if (query.isPending) return <Spinner />;
  if (query.isError || !query.data)
    return <FeedbackError retry={() => void query.refetch()} />;
  return (
    <>
      {(["goal", "habit"] as const).map((type) => {
        const isGoal = type === "goal";
        const rows = isGoal ? query.data!.goals : query.data!.habits;
        const item = editing?.item;
        const label = t(
          isGoal ? "coaching.dash.createGoal" : "coaching.dash.newHabit",
        );
        return (
          <section key={type} className="panel form-stack">
            <div className="heading-actions">
              <h2>
                {t(isGoal ? "coaching.dash.goals" : "coaching.dash.daily")}
              </h2>
              <Button
                variant="outline"
                onClick={() =>
                  setEditing({ type, request: crypto.randomUUID() })
                }
              >
                {label}
              </Button>
            </div>
            {editing?.type === type && (
              <form
                key={item?.id ?? "add"}
                className="form-stack"
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  const name = String(form.get("name")).trim();
                  const data = isGoal
                    ? {
                        id: item?.id,
                        name,
                        kind: item?.kind ?? form.get("kind"),
                        description: form.get("description"),
                        deadline: form.get("deadline") || null,
                        target: Number(form.get("target")),
                        current: Number(form.get("current")),
                      }
                    : { id: item?.id, name, category: form.get("category") };
                  mutation.mutate({
                    type,
                    data: { ...data, request: editing.request },
                  });
                }}
              >
                <Field
                  label={t("coaching.dash.name")}
                  name="name"
                  defaultValue={item?.name}
                  required
                  minLength={2}
                  maxLength={isGoal ? 120 : 100}
                />
                {isGoal ? (
                  <>
                    <Textarea
                      label={t("coaching.dash.description")}
                      name="description"
                      maxLength={500}
                      defaultValue={item?.description ?? ""}
                    />
                    <Field
                      label={t("coaching.dash.deadline")}
                      type="date"
                      name="deadline"
                      defaultValue={item?.deadline ?? ""}
                    />
                    <GoalFields item={item} />
                  </>
                ) : (
                  <Field
                    label={t("coaching.dash.category")}
                    name="category"
                    maxLength={60}
                    defaultValue={item?.category ?? ""}
                  />
                )}
                <div className="actions">
                  <Button type="submit" disabled={mutation.isPending}>
                    {t("common.save")}
                  </Button>
                  <Button variant="ghost" onClick={() => setEditing(undefined)}>
                    {t("common.cancel")}
                  </Button>
                </div>
              </form>
            )}
            {!rows.length && (
              <p className="muted">
                {t(isGoal ? "engagement.noGoals" : "coaching.dash.noHabits")}
              </p>
            )}
            {rows.map((row) => (
              <div key={row.id} className="small-record">
                <strong>{row.name}</strong>{" "}
                {row.archived && t("coaching.archived")}
                {row.target && (
                  <span>
                    {" "}
                    · {row.current} / {row.target}
                  </span>
                )}
                {row.deadline && <p>{row.deadline}</p>}
                {row.description && <p>{row.description}</p>}
                {row.mine && !row.archived && (
                  <div className="actions">
                    <Button
                      variant="outline"
                      onClick={() => setEditing({ type, item: row })}
                    >
                      {t("common.edit")}
                    </Button>
                    {!isGoal &&
                      (release === row.id ? (
                        <>
                          <p>{t("coaching.dash.keep")}</p>
                          <Button
                            disabled={mutation.isPending}
                            onClick={() =>
                              mutation.mutate({
                                type: "release",
                                data: { id: row.id },
                              })
                            }
                          >
                            {t("coaching.dash.release")}
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => setRelease("")}
                          >
                            {t("common.cancel")}
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="ghost"
                          onClick={() => setRelease(row.id)}
                        >
                          {t("coaching.dash.release")}
                        </Button>
                      ))}
                  </div>
                )}
              </div>
            ))}
          </section>
        );
      })}
      {mutation.isError && <Notice tone="error">{t("common.error")}</Notice>}
    </>
  );
}
function GoalFields({ item }: { item?: Item }) {
  const { t } = useTranslation();
  const [kind, setKind] = useState(item?.kind ?? "manual");
  return (
    <>
      <Select
        label={t("coaching.dash.tracking")}
        name="kind"
        disabled={!!item}
        value={kind}
        onChange={(e) => setKind(e.target.value as "manual" | "workouts")}
      >
        <option value="manual">{t("coaching.dash.manual")}</option>
        <option value="workouts">{t("coaching.dash.workouts")}</option>
      </Select>
      <div className="td-line">
        <Field
          name="target"
          type="number"
          step={kind === "workouts" ? 1 : 0.001}
          min={kind === "workouts" ? 1 : 0.001}
          max={999999}
          required
          label={t("reporting.target")}
          defaultValue={item?.target ?? ""}
        />
        {kind === "manual" && (
          <Field
            name="current"
            type="number"
            step="0.001"
            min="0"
            required
            label={t("coaching.dash.current")}
            defaultValue={item?.current ?? 0}
          />
        )}
      </div>
    </>
  );
}
