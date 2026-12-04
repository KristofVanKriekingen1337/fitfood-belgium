import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, LockKeyhole, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { asDecimal } from "@/features/food/model";
import { Button, Field, Notice, Select, Spinner } from "@/shared/ui";
import {
  achievements,
  archiveGoal,
  completedWorkoutCount,
  goals,
  removeGoal,
  saveGoal,
  toggleGamification,
} from "./api";
import type { Goal } from "./api";

type GoalDraft = Pick<
  Goal,
  | "name"
  | "description"
  | "deadline"
  | "kind"
  | "category"
  | "target"
  | "manual_progress"
>;
type Alteration =
  | { data: GoalDraft; id?: string }
  | { remove: string }
  | { id: string; archive: boolean };

function updateGoal(action: Alteration) {
  if ("remove" in action) return removeGoal(action.remove);
  if ("archive" in action) return archiveGoal(action.id, action.archive);
  return saveGoal(action.data, action.id);
}

export function GoalsPage({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const [offset, setOffset] = useState(0);
  const [archived, setArchived] = useState(false);
  const [editor, setEditor] = useState<Goal | "new">();
  const [deleting, setDeleting] = useState("");
  const [invalid, setInvalid] = useState(false);
  const selected = editor === "new" ? undefined : editor;
  const key = ["goals", id];
  const query = useQuery({
    queryKey: [...key, archived, offset],
    queryFn: () => goals(id, archived, offset),
  });
  const workouts = useQuery({
    queryKey: ["workouts", id, "completed-count"],
    queryFn: () => completedWorkoutCount(id),
    enabled: Boolean(query.data?.some(({ kind }) => kind === "workouts")),
  });
  const format = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 2,
  }).format;
  const mutation = useMutation({
    mutationFn: updateGoal,
    onSuccess: async () => {
      setEditor(undefined);
      setDeleting("");
      await client.invalidateQueries({ queryKey: key });
    },
  });
  return (
    <div className="page-stack">
      <header className="page-heading heading-actions">
        <div>
          <h1>{t("engagement.goals")}</h1>
          <p>{t("engagement.goalsHelp")}</p>
        </div>
        <Button
          onClick={() => {
            setInvalid(false);
            setEditor("new");
          }}
        >
          <Plus size={19} aria-hidden="true" />
          {t("engagement.addGoal")}
        </Button>
      </header>
      <div className="actions">
        <Button
          variant="outline"
          aria-pressed={!archived}
          onClick={() => {
            setOffset(0);
            setArchived(false);
          }}
        >
          {t("engagement.active")}
        </Button>
        <Button
          variant="outline"
          aria-pressed={archived}
          onClick={() => {
            setOffset(0);
            setArchived(true);
          }}
        >
          {t("engagement.archived")}
        </Button>
      </div>
      {editor && (
        <form
          className="panel form-panel form-stack"
          key={editor === "new" ? "new" : editor.id}
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const text = (name: string) => String(data.get(name) ?? "").trim();
            const name = text("name");
            const target = asDecimal(text("target"));
            const progress = asDecimal(text("progress")) ?? 0;
            if (
              name.length < 2 ||
              !target ||
              target <= 0 ||
              target > 999999 ||
              Number.isNaN(progress) ||
              progress > 999999
            ) {
              setInvalid(true);
              return;
            }
            setInvalid(false);
            mutation.mutate({
              id: selected?.id,
              data: {
                name,
                target,
                manual_progress: progress,
                kind: text("kind") === "workouts" ? "workouts" : "manual",
                description: text("description") || null,
                category: text("category") || null,
                deadline: text("deadline") || null,
              },
            });
          }}
        >
          <h2>{t(selected ? "engagement.editGoal" : "engagement.addGoal")}</h2>
          <Field
            label={t("engagement.goalName")}
            name="name"
            defaultValue={selected?.name}
            maxLength={120}
            required
          />
          <Field
            label={t("food.description")}
            name="description"
            defaultValue={selected?.description ?? ""}
            maxLength={500}
          />
          <div className="form-grid">
            <Select
              label={t("engagement.goalKind")}
              name="kind"
              defaultValue={selected?.kind ?? "manual"}
            >
              <option value="manual">{t("engagement.manual")}</option>
              <option value="workouts">{t("engagement.workouts")}</option>
            </Select>
            <Field
              label={t("engagement.target")}
              inputMode="decimal"
              name="target"
              defaultValue={selected?.target}
              required
            />
            <Field
              label={t("engagement.manual")}
              inputMode="decimal"
              name="progress"
              defaultValue={selected?.manual_progress ?? 0}
            />
            <Field
              label={t("engagement.end")}
              type="date"
              name="deadline"
              defaultValue={selected?.deadline ?? ""}
            />
          </div>
          <Field
            label={t("nutrition.category")}
            name="category"
            defaultValue={selected?.category ?? ""}
            maxLength={60}
          />
          {invalid && <Notice tone="error">{t("training.invalid")}</Notice>}
          <div className="actions">
            <Button type="submit" disabled={mutation.isPending}>
              {t("common.save")}
            </Button>
            <Button variant="ghost" onClick={() => setEditor(undefined)}>
              {t("common.cancel")}
            </Button>
          </div>
        </form>
      )}
      {query.isPending && <Spinner />}
      {(query.isError || workouts.isError || mutation.isError) && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {query.isSuccess && !query.data.length && (
        <p className="muted">{t("engagement.noGoals")}</p>
      )}
      {query.data?.map((row) => {
        const progress =
          row.kind === "workouts" ? workouts.data : row.manual_progress;
        return (
          <article className="panel form-stack" key={row.id}>
            <div className="heading-actions">
              <h2>{row.name}</h2>
              {progress != null && progress >= row.target && (
                <span className="status-purple">
                  {t("engagement.finished")}
                </span>
              )}
            </div>
            {row.description && <p>{row.description}</p>}
            <p className="muted">
              {[row.category, row.deadline].filter(Boolean).join(" · ")}
            </p>
            {progress != null && (
              <>
                <p>
                  {format(progress)} / {format(row.target)}
                </p>
                <progress
                  aria-label={t("engagement.current")}
                  value={Math.min(progress, row.target)}
                  max={row.target}
                />
              </>
            )}
            {deleting === row.id ? (
              <div className="actions">
                <span>{t("engagement.delete")}</span>
                <Button
                  variant="outline"
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate({ remove: row.id })}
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
                    setEditor(row);
                  }}
                >
                  {t("common.edit")}
                </Button>
                <Button
                  variant="ghost"
                  disabled={mutation.isPending}
                  onClick={() =>
                    mutation.mutate({ id: row.id, archive: !row.archived })
                  }
                >
                  {t(
                    row.archived ? "engagement.restore" : "engagement.archive",
                  )}
                </Button>
                <Button variant="ghost" onClick={() => setDeleting(row.id)}>
                  {t("common.delete")}
                </Button>
              </div>
            )}
          </article>
        );
      })}
      {query.isSuccess && (offset > 0 || query.data.length === 25) && (
        <div className="actions">
          <Button
            variant="outline"
            disabled={!offset}
            onClick={() => setOffset(offset - 25)}
          >
            {t("common.previous")}
          </Button>
          <Button
            variant="outline"
            disabled={query.data.length !== 25 || offset >= 10000}
            onClick={() => setOffset(offset + 25)}
          >
            {t("common.next")}
          </Button>
        </div>
      )}
    </div>
  );
}

export function AchievementsPage({ id }: { id: string }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const key = ["achievements", id];
  const query = useQuery({ queryKey: key, queryFn: achievements });
  const toggle = useMutation({
    mutationFn: toggleGamification,
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
  const xp =
    query.data?.rows.reduce((sum, item) => sum + item.earned_xp, 0) ?? 0;
  return (
    <div className="page-stack">
      <header className="page-heading heading-actions">
        <div>
          <h1>{t("engagement.achievements")}</h1>
          {!query.data?.enabled && <p>{t("engagement.achievementsHelp")}</p>}
        </div>
        {query.isSuccess && (
          <Button
            variant="outline"
            disabled={toggle.isPending}
            aria-pressed={query.data.enabled}
            onClick={() => toggle.mutate(!query.data.enabled)}
          >
            {t(query.data.enabled ? "engagement.off" : "engagement.on")}
          </Button>
        )}
      </header>
      {query.isPending && <Spinner />}
      {(query.isError || toggle.isError) && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {query.data?.enabled && (
        <>
          <section className="panel achievement-heading heading-actions">
            <h2>
              {t("engagement.level", { level: 1 + Math.floor(xp / 100) })}
            </h2>
            <strong>{t("engagement.xp", { count: xp })}</strong>
          </section>
          <div className="achievement-grid">
            {query.data.rows.map((item) => (
              <article className="panel form-stack" key={item.id}>
                {item.unlocked ? (
                  <Award className="award-icon" size={23} aria-hidden="true" />
                ) : (
                  <LockKeyhole className="muted" size={23} aria-hidden="true" />
                )}
                <h2>{t("engagement." + item.id)}</h2>
                <p className="muted">
                  {t(
                    item.unlocked ? "engagement.unlocked" : "engagement.locked",
                  )}{" "}
                  · {t("engagement.xp", { count: item.points })}
                </p>
                <progress
                  aria-label={t("engagement.current")}
                  value={Math.min(item.progress, item.threshold)}
                  max={item.threshold}
                />
                <span className="muted">
                  {Math.min(item.progress, item.threshold)} / {item.threshold}
                </span>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
