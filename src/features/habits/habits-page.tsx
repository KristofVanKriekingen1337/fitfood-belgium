import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Profile } from "@/features/account/api";
import { localDay } from "@/features/nutrition/model";
import { Button, Field, Notice, Spinner } from "@/shared/ui";
import {
  dailyCompletions,
  deleteHabit,
  listHabits,
  moveHabit,
  saveHabit,
  setCompletion,
  streaks,
  suggestions,
} from "./api";
import type { Habit } from "./api";

type Change =
  | { kind: "save"; id?: string; name: string; category: string }
  | { kind: "order"; id: string; forward: boolean }
  | { kind: "remove"; id: string }
  | { kind: "complete"; id: string; day: string; value: boolean };

function mutate(change: Change) {
  switch (change.kind) {
    case "save":
      return saveHabit(change.name, change.category, change.id);
    case "order":
      return moveHabit(change.id, change.forward);
    case "remove":
      return deleteHabit(change.id);
    case "complete":
      return setCompletion(change.id, change.day, change.value);
  }
}

export function HabitsPage({ profile }: { profile: Profile }) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const today = localDay(profile.timezone);
  const [day, setDay] = useState(today);
  const [editor, setEditor] = useState<"new" | Habit>();
  const [removing, setRemoving] = useState("");
  const [invalid, setInvalid] = useState(false);
  const id = profile.user_id;
  const query = useQuery({
    queryKey: ["habits", id, day],
    queryFn: async () => {
      const [habits, summary] = await Promise.all([
        listHabits(id),
        streaks(today),
      ]);
      const checked = await dailyCompletions(
        day,
        habits.map((habit) => habit.id),
      );
      return { habits, checked, summary };
    },
  });
  const defaults = useQuery({
    queryKey: ["habit-templates", id],
    queryFn: suggestions,
  });
  const change = useMutation({
    mutationFn: mutate,
    onSuccess: async (_data, value) => {
      if (value.kind === "save") setEditor(undefined);
      if (value.kind === "remove") setRemoving("");
      await Promise.all([
        client.invalidateQueries({ queryKey: ["habits", id] }),
        client.invalidateQueries({ queryKey: ["dashboard-habits", id] }),
      ]);
    },
  });
  const selected = editor && editor !== "new" ? editor : undefined;
  return (
    <div className="page-stack">
      <header className="page-heading heading-actions">
        <div>
          <h1>{t("habits.title")}</h1>
          <p>{t("habits.subtitle")}</p>
        </div>
        <Button
          onClick={() => {
            setInvalid(false);
            setEditor("new");
          }}
        >
          <Plus size={19} aria-hidden="true" />
          {t("habits.create")}
        </Button>
      </header>
      <div className="search-bar">
        <Field
          label={t("nutrition.day")}
          type="date"
          value={day}
          max={today}
          onChange={(event) => {
            const next = event.target.value;
            if (next && next <= today) setDay(next);
          }}
        />
        <Button variant="outline" onClick={() => setDay(today)}>
          {t("common.today")}
        </Button>
      </div>
      {editor && (
        <form
          className="panel form-panel form-stack"
          key={selected?.id ?? "new"}
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const name = String(data.get("name") ?? "").trim();
            if (!name) {
              setInvalid(true);
              return;
            }
            setInvalid(false);
            change.mutate({
              kind: "save",
              id: selected?.id,
              name,
              category: String(data.get("category") ?? ""),
            });
          }}
        >
          <h2>{t(selected ? "habits.edit" : "habits.create")}</h2>
          <Field
            label={t("habits.label")}
            name="name"
            defaultValue={selected?.name}
            maxLength={100}
            required
          />
          <Field
            label={t("nutrition.category")}
            name="category"
            defaultValue={selected?.category ?? ""}
            maxLength={60}
          />
          {invalid && <Notice tone="error">{t("nutrition.invalid")}</Notice>}
          <div className="actions">
            <Button type="submit" disabled={change.isPending}>
              {t("common.save")}
            </Button>
            <Button variant="ghost" onClick={() => setEditor(undefined)}>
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
      {change.isError && <Notice tone="error">{t("common.error")}</Notice>}
      {query.isSuccess && query.data.habits.length === 0 && (
        <p className="muted">{t("habits.empty")}</p>
      )}
      {query.data?.habits.map((habit, index) => {
        const checked = query.data.checked.some(
          (item) => item.habit_id === habit.id,
        );
        const stats = query.data.summary.find(
          (item) => item.habit_id === habit.id,
        );
        return (
          <article className="panel heading-actions" key={habit.id}>
            <div>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={checked}
                  aria-label={t("habits.done", { name: habit.name })}
                  disabled={change.isPending}
                  onChange={(event) =>
                    change.mutate({
                      kind: "complete",
                      id: habit.id,
                      day,
                      value: event.target.checked,
                    })
                  }
                />
                <strong>{habit.name}</strong>
              </label>
              {habit.category && <p className="muted">{habit.category}</p>}
              <p className="muted">
                {t("habits.current", { count: stats?.current_streak ?? 0 })} ·{" "}
                {t("habits.longest", { count: stats?.longest_streak ?? 0 })}
              </p>
            </div>
            {removing === habit.id ? (
              <div className="actions">
                <p>{t("habits.remove")}</p>
                <Button
                  variant="outline"
                  disabled={change.isPending}
                  onClick={() =>
                    change.mutate({ kind: "remove", id: habit.id })
                  }
                >
                  {t("common.delete")}
                </Button>
                <Button variant="ghost" onClick={() => setRemoving("")}>
                  {t("common.cancel")}
                </Button>
              </div>
            ) : (
              <div className="actions">
                <Button
                  className="icon-button"
                  variant="ghost"
                  aria-label={t("habits.up", { name: habit.name })}
                  disabled={index === 0 || change.isPending}
                  onClick={() =>
                    change.mutate({
                      kind: "order",
                      id: habit.id,
                      forward: false,
                    })
                  }
                >
                  <ChevronUp size={18} />
                </Button>
                <Button
                  className="icon-button"
                  variant="ghost"
                  aria-label={t("habits.down", { name: habit.name })}
                  disabled={
                    index === query.data.habits.length - 1 || change.isPending
                  }
                  onClick={() =>
                    change.mutate({
                      kind: "order",
                      id: habit.id,
                      forward: true,
                    })
                  }
                >
                  <ChevronDown size={18} />
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setInvalid(false);
                    setEditor(habit);
                  }}
                >
                  {t("common.edit")}
                </Button>
                <Button variant="ghost" onClick={() => setRemoving(habit.id)}>
                  {t("common.delete")}
                </Button>
              </div>
            )}
          </article>
        );
      })}
      {defaults.data?.length ? (
        <section className="panel form-stack">
          <h2>{t("habits.suggestions")}</h2>
          <div className="actions">
            {defaults.data.map((item) => {
              const name = i18n.language === "nl" ? item.name_nl : item.name_en;
              return (
                <Button
                  key={item.id}
                  variant="outline"
                  disabled={
                    change.isPending ||
                    query.data?.habits.some((habit) => habit.name === name)
                  }
                  onClick={() =>
                    change.mutate({ kind: "save", name, category: "" })
                  }
                >
                  <Plus size={16} aria-hidden="true" />
                  {name}
                </Button>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
