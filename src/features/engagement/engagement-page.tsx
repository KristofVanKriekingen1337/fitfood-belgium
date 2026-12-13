import { categoryOf, hiddenBadge } from "./badge-catalog";
import { CategoryPicker } from "./badge-categories";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  Award,
  Check,
  X,
  Gift,
  LockKeyhole,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { Button, Field, Notice, Spinner } from "@/shared/ui";
import {
  achievements,
  archiveGoal,
  goals,
  goalCounts,
  removeGoal,
  saveGoal,
  toggleGamification,
} from "./api";
import type { GoalDetails, GoalSummary, GoalOutcome } from "./api";

import { localDay } from "@/features/nutrition/model";
import type { AppearanceTheme } from "@/shared/appearance-theme";
import { GoalOverview, GoalInfo } from "./fancy-goals";
import "./fancy-goals.css";
import { FancyAchievements, AchievementInvite } from "./fancy-achievements";
import { SecretCard } from "./badge-categories";
import { achievementStats } from "./achievement-stats";

const goalInput = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(1).max(500),
  deadline: z.iso.date(),
  reward: z
    .string()
    .trim()
    .max(250)
    .transform((value) => value || null),
});

const outcomeActions = [
  { outcome: "completed", label: "complete", Icon: Check },
  { outcome: "failed", label: "fail", Icon: X },
] as const;

type Alteration =
  | { data: GoalDetails; id?: string }
  | { remove: string }
  | { id: string; archive: boolean }
  | { id: string; outcome: GoalOutcome; name: string };

function updateGoal(action: Alteration) {
  if ("remove" in action) return removeGoal(action.remove);
  if ("outcome" in action) return archiveGoal(action.id, true, action.outcome);
  if ("archive" in action) return archiveGoal(action.id, action.archive);
  return saveGoal(action.data, action.id);
}

export function GoalsPage({
  id,
  theme,
  timezone,
}: {
  id: string;
  theme: AppearanceTheme;
  timezone: string;
}) {
  const fancy = theme === "fancy";
  const today = localDay(timezone);
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const [offset, setOffset] = useState(0);
  const [archived, setArchived] = useState(false);
  const [editor, setEditor] = useState<GoalSummary | "new">();
  const [deleting, setDeleting] = useState("");
  const [invalid, setInvalid] = useState(false);
  const descriptionId = useId();
  const selected = editor === "new" ? undefined : editor;
  const key = ["goals", id];
  const query = useQuery({
    queryKey: [...key, archived, offset],
    queryFn: () => goals(id, archived, offset),
  });
  const counts = useQuery({
    queryKey: [...key, "counts", today],
    queryFn: () => goalCounts(id, today),
    enabled: fancy,
  });
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const mutation = useMutation({
    mutationFn: updateGoal,
    onError: (_, action) => {
      if ("outcome" in action || "archive" in action)
        return client.invalidateQueries({ queryKey: key });
    },
    onSuccess: async (_, action) => {
      if (offset > 0 && query.data?.length === 1 && !("data" in action))
        setOffset(offset - 25);
      setEditor(undefined);
      setDeleting("");
      await client.invalidateQueries({ queryKey: key });
    },
  });
  return (
    <div
      className={
        fancy ? "page-stack fancy-workspace fancy-goals" : "page-stack"
      }
    >
      <header className="page-heading heading-actions">
        <div className={fancy ? "goal-title" : undefined}>
          <h1>{t("engagement.goals")}</h1>
          <p>{t("engagement.goalsHelp")}</p>
        </div>
        <Button
          disabled={mutation.isPending}
          onClick={() => {
            mutation.reset();
            setInvalid(false);
            setEditor("new");
          }}
        >
          <Plus size={19} aria-hidden="true" />
          {t("engagement.addGoal")}
        </Button>
      </header>
      <div className={fancy ? "actions goal-tabs" : "actions"}>
        <Button
          variant="outline"
          aria-pressed={!archived}
          onClick={() => {
            setOffset(0);
            setArchived(false);
          }}
        >
          {t("engagement.active")}
          {fancy &&
            counts.data?.active != null &&
            " (" + counts.data.active.toLocaleString(i18n.language) + ")"}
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
          {fancy &&
            counts.data?.archived != null &&
            " (" + counts.data.archived.toLocaleString(i18n.language) + ")"}
        </Button>
      </div>
      {fancy && counts.isError && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void counts.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {fancy && counts.data && <GoalOverview counts={counts.data} />}
      {editor && (
        <form
          className="panel form-panel form-stack"
          key={editor === "new" ? "new" : editor.id}
          onSubmit={(event) => {
            event.preventDefault();
            const input = goalInput.safeParse(
              Object.fromEntries(new FormData(event.currentTarget)),
            );
            setInvalid(!input.success);
            if (input.success)
              mutation.mutate({ id: selected?.id, data: input.data });
          }}
        >
          <h2>{t(selected ? "engagement.editGoal" : "engagement.addGoal")}</h2>
          <Field
            label={t("engagement.goalTitle")}
            name="name"
            defaultValue={selected?.name}
            minLength={2}
            maxLength={120}
            required
          />
          <div className="field">
            <label htmlFor={descriptionId}>{t("food.description")}</label>
            <textarea
              id={descriptionId}
              name="description"
              rows={3}
              defaultValue={selected?.description ?? ""}
              maxLength={500}
              required
            />
          </div>
          <Field
            label={t("engagement.end")}
            type="date"
            name="deadline"
            defaultValue={selected?.deadline ?? ""}
            required
          />
          <Field
            name="reward"
            label={t("engagement.rewardField")}
            hint={t("engagement.rewardHint")}
            defaultValue={selected?.reward ?? ""}
            maxLength={250}
          />
          {invalid ? (
            <Notice tone="error">{t("engagement.invalidGoal")}</Notice>
          ) : mutation.isError && "data" in mutation.variables ? (
            <Notice tone="error">{t("common.error")}</Notice>
          ) : null}
          <div className="actions">
            <Button type="submit" disabled={mutation.isPending}>
              {t("common.save")}
            </Button>
            <Button
              variant="ghost"
              disabled={mutation.isPending}
              onClick={() => setEditor(undefined)}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </form>
      )}
      {mutation.isSuccess && "outcome" in mutation.variables && !archived && (
        <p role="status" className="muted">
          {t("engagement.archivedNotice", {
            name: mutation.variables.name,
            outcome: t("engagement." + mutation.variables.outcome),
          })}
        </p>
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
      {mutation.isError && !("data" in mutation.variables) && (
        <Notice tone="error">{t("common.error")}</Notice>
      )}
      {query.isSuccess && !query.data.length && (
        <p className="muted">{t("engagement.noGoals")}</p>
      )}
      {query.data?.map((row) => (
        <article
          className={fancy ? "panel goal-card" : "panel form-stack"}
          key={row.id}
        >
          {fancy ? (
            <GoalInfo row={row} today={today} timezone={timezone} date={date} />
          ) : (
            <>
              <h2 className="[overflow-wrap:anywhere]">{row.name}</h2>
              {row.outcome && <strong>{t("engagement." + row.outcome)}</strong>}
              {row.description && (
                <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {row.description}
                </p>
              )}
              {row.deadline && (
                <p className="muted">
                  {t("engagement.end")} ·{" "}
                  <time dateTime={row.deadline}>
                    {goalInput.shape.deadline.safeParse(row.deadline).success
                      ? date.format(new Date(row.deadline))
                      : row.deadline}
                  </time>
                </p>
              )}
            </>
          )}
          {row.reward && (
            <p className="goal-reward">
              <Gift size={18} aria-hidden="true" />
              <span>
                <strong>{t("engagement.reward")}</strong> · {row.reward}
              </span>
            </p>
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
                disabled={mutation.isPending}
                onClick={() => {
                  mutation.reset();
                  setInvalid(false);
                  setEditor(row);
                }}
              >
                {fancy && <Pencil size={17} aria-hidden="true" />}
                {t("common.edit")}
              </Button>
              {!row.archived &&
                outcomeActions.map(({ outcome, label, Icon }) => (
                  <Button
                    key={outcome}
                    variant="outline"
                    className={"goal-" + label}
                    disabled={mutation.isPending || !!editor}
                    onClick={() =>
                      mutation.mutate({ id: row.id, name: row.name, outcome })
                    }
                  >
                    <Icon size={18} aria-hidden="true" />
                    {t("engagement." + label)}
                  </Button>
                ))}
              <Button
                variant={fancy ? "outline" : "ghost"}
                disabled={mutation.isPending}
                onClick={() =>
                  mutation.mutate({ id: row.id, archive: !row.archived })
                }
              >
                {fancy &&
                  (row.archived ? (
                    <ArchiveRestore size={17} aria-hidden="true" />
                  ) : (
                    <Archive size={17} aria-hidden="true" />
                  ))}
                {t(row.archived ? "engagement.restore" : "engagement.archive")}
              </Button>
              <Button variant="ghost" onClick={() => setDeleting(row.id)}>
                {fancy && <Trash2 size={17} aria-hidden="true" />}
                {t("common.delete")}
              </Button>
            </div>
          )}
        </article>
      ))}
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

export function AchievementsPage({
  id,
  theme,
}: {
  id: string;
  theme: AppearanceTheme;
}) {
  const fancy = theme === "fancy";
  const { t } = useTranslation();
  const client = useQueryClient();
  const key = ["achievements", id];
  const query = useQuery({ queryKey: key, queryFn: achievements });
  const toggle = useMutation({
    mutationFn: toggleGamification,
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
  const [category, setCategory] = useState("");
  const rows = query.data?.rows ?? [];
  const stats = achievementStats(rows);
  const visible = rows.filter(
    (row) => !category || categoryOf(row.id) === category,
  );
  const picker = <CategoryPicker value={category} change={setCategory} />;
  return (
    <div
      className={
        fancy ? "page-stack fancy-workspace fancy-achievements" : "page-stack"
      }
    >
      <header className="page-heading heading-actions">
        <div className={fancy ? "achievement-title" : undefined}>
          <h1>{t("engagement.achievements")}</h1>
          {fancy && query.data?.enabled && (
            <p>{t("engagement.achievementSubtitle")}</p>
          )}
          {!query.data?.enabled && <p>{t("engagement.achievementsHelp")}</p>}
        </div>
        {query.isSuccess && (!fancy || query.data.enabled) && (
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
          <Button
            variant="outline"
            onClick={() =>
              toggle.isError
                ? toggle.mutate(toggle.variables)
                : void query.refetch()
            }
          >
            {t("common.retry")}
          </Button>
        </div>
      )}
      {fancy && query.isSuccess && !query.data.enabled && (
        <AchievementInvite
          pending={toggle.isPending}
          enable={() => toggle.mutate(true)}
        />
      )}
      {query.data?.enabled &&
        (fancy ? (
          <FancyAchievements
            rows={rows}
            filtered={visible}
            picker={picker}
            stats={stats}
          />
        ) : (
          <>
            <section className="panel achievement-heading heading-actions">
              <h2>{t("engagement.level", { level: stats.level })}</h2>
              <strong>{t("engagement.xp", { count: stats.xp })}</strong>
            </section>
            {picker}
            {!visible.length && <p role="status">{t("engagement.noBadges")}</p>}
            <div className="achievement-grid">
              {visible.map((item) =>
                hiddenBadge(item) ? (
                  <SecretCard key={item.id} />
                ) : (
                  <article className="panel form-stack" key={item.id}>
                    {item.unlocked ? (
                      <Award
                        className="award-icon"
                        size={23}
                        aria-hidden="true"
                      />
                    ) : (
                      <LockKeyhole
                        className="muted"
                        size={23}
                        aria-hidden="true"
                      />
                    )}
                    <span className="muted">
                      {t("engagement.categories." + categoryOf(item.id))}
                    </span>
                    <h2>{t("engagement." + item.id)}</h2>
                    <p>
                      {t("engagement.criteria." + item.id, {
                        count: item.threshold,
                      })}
                    </p>
                    <p className="muted">
                      {t(
                        item.unlocked
                          ? "engagement.unlocked"
                          : "engagement.locked",
                      )}{" "}
                      · {t("engagement.xp", { count: item.points })}
                    </p>
                    <progress
                      aria-label={t("engagement.current")}
                      value={Math.min(item.progress, item.threshold)}
                      max={item.threshold}
                    />
                    <span className="muted">
                      {Math.min(item.progress, item.threshold)} /{" "}
                      {item.threshold}
                    </span>
                  </article>
                ),
              )}
            </div>
          </>
        ))}
    </div>
  );
}
