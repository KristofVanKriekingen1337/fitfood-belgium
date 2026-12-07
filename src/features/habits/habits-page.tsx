import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Ellipsis,
  Flame,
  Lightbulb,
  Plus,
} from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Profile } from "@/features/account/api";
import { localDay, moveDay } from "@/features/nutrition/model";
import type { AppearanceTheme } from "@/shared/appearance-theme";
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
import type { Habit, HabitTemplate } from "./api";
import { FancyHabitsOverview } from "./fancy-habits-overview";
import { HabitIcon } from "./habit-icon";
import "./fancy-habits.css";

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

function focusHeading(heading: HTMLHeadingElement | null) {
  heading?.focus();
}

export function HabitsPage({
  profile,
  theme,
}: {
  profile: Profile;
  theme: AppearanceTheme;
}) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const today = localDay(profile.timezone);
  const [day, setDay] = useState(today);
  const [editor, setEditor] = useState<"new" | Habit>();
  const editorTrigger = useRef<HTMLButtonElement>(null);
  const [removing, setRemoving] = useState("");
  const [invalid, setInvalid] = useState(false);
  const id = profile.user_id;
  const fancy = theme === "fancy";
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
      if (value.kind === "save" && editor) closeEditor();
      if (value.kind === "remove") setRemoving("");
      await Promise.all([
        client.invalidateQueries({ queryKey: ["habits", id] }),
        client.invalidateQueries({ queryKey: ["dashboard-habits", id] }),
      ]);
    },
  });
  const selected = editor && editor !== "new" ? editor : undefined;
  const checkedIds = new Set(query.data?.checked.map((item) => item.habit_id));
  const streakByHabit = new Map(
    query.data?.summary.map((stats) => [stats.habit_id, stats]),
  );
  const templates = defaults.data ?? [];
  const templateCategories = new Map(
    templates.flatMap(({ name_en, name_nl, category }) => [
      [name_en, category] as const,
      [name_nl, category] as const,
    ]),
  );

  function openEditor(next: "new" | Habit, trigger: HTMLButtonElement) {
    editorTrigger.current = trigger;
    setInvalid(false);
    setEditor(next);
  }

  function closeEditor() {
    setEditor(undefined);
    if (fancy) editorTrigger.current?.focus();
  }

  const dateNavigation = (
    <div className={fancy ? "fancy-habit-date actions" : "search-bar"}>
      {fancy && (
        <Button
          className="icon-button"
          variant="outline"
          aria-label={t("common.previous")}
          onClick={() => setDay(moveDay(day, -1))}
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </Button>
      )}
      <Field
        label={t(fancy ? "habits.date" : "nutrition.day")}
        type="date"
        value={day}
        max={today}
        onChange={(event) => {
          const next = event.target.value;
          if (next && next <= today) setDay(next);
        }}
      />
      {fancy && (
        <Button
          className="icon-button"
          variant="outline"
          aria-label={t("common.next")}
          disabled={day >= today}
          onClick={() => setDay(moveDay(day, 1))}
        >
          <ChevronRight size={18} aria-hidden="true" />
        </Button>
      )}
      <Button variant="outline" onClick={() => setDay(today)}>
        {t("common.today")}
      </Button>
    </div>
  );
  const habitEditor = editor && (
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
      <h2
        ref={fancy ? focusHeading : undefined}
        tabIndex={fancy ? -1 : undefined}
      >
        {t(selected ? "habits.edit" : "habits.create")}
      </h2>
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
        <Button variant="ghost" onClick={closeEditor}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
  const checklist = (
    <>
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
        const checked = checkedIds.has(habit.id);
        const stats = streakByHabit.get(habit.id);
        const current = stats?.current_streak ?? 0;
        const longest = stats?.longest_streak ?? 0;
        const checkbox = (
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
        );
        const controls =
          removing === habit.id ? (
            <div className="actions">
              <p>{t("habits.remove")}</p>
              <Button
                variant="outline"
                disabled={change.isPending}
                onClick={() => change.mutate({ kind: "remove", id: habit.id })}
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
                onClick={(event) => openEditor(habit, event.currentTarget)}
              >
                {t("common.edit")}
              </Button>
              <Button variant="ghost" onClick={() => setRemoving(habit.id)}>
                {t("common.delete")}
              </Button>
            </div>
          );
        return (
          <article
            className={
              fancy ? "panel fancy-habit-row" : "panel heading-actions"
            }
            data-completed={fancy ? checked : undefined}
            key={habit.id}
          >
            {fancy ? (
              <>
                <HabitIcon
                  category={
                    habit.category || templateCategories.get(habit.name)
                  }
                />
                <label className="check-label fancy-habit-task">
                  <span>
                    <strong>{habit.name}</strong>
                    {habit.category && (
                      <small className="muted">{habit.category}</small>
                    )}
                  </span>
                  {checkbox}
                </label>
                <span className="fancy-habit-streak" data-active={current > 0}>
                  <Flame size={15} aria-hidden="true" />
                  <span className="sr-only">
                    {t("habits.current", { count: current })}
                  </span>
                  <span aria-hidden="true">
                    {t("habits.days", { count: current })}
                  </span>
                </span>
                <details className="fancy-habit-options">
                  <summary
                    className="icon-button"
                    aria-label={t("habits.actions", { name: habit.name })}
                  >
                    <Ellipsis size={20} aria-hidden="true" />
                  </summary>
                  <div className="fancy-habit-controls form-stack">
                    <p className="muted">
                      {t("habits.longest", { count: longest })}
                    </p>
                    {controls}
                  </div>
                </details>
              </>
            ) : (
              <>
                <div>
                  <label className="check-label">
                    {checkbox}
                    <strong>{habit.name}</strong>
                  </label>
                  {habit.category && <p className="muted">{habit.category}</p>}
                  <p className="muted">
                    {t("habits.current", { count: current })} ·{" "}
                    {t("habits.longest", { count: longest })}
                  </p>
                </div>
                {controls}
              </>
            )}
          </article>
        );
      })}
    </>
  );

  function suggestionButton(item: HabitTemplate, name: string) {
    return (
      <Button
        key={item.id}
        variant="outline"
        aria-label={fancy ? t("habits.addSuggestion", { name }) : undefined}
        disabled={
          change.isPending ||
          (fancy && !query.data) ||
          query.data?.habits.some((habit) => habit.name === name)
        }
        onClick={() => change.mutate({ kind: "save", name, category: "" })}
      >
        <Plus size={16} aria-hidden="true" />
        {fancy ? t("common.add") : name}
      </Button>
    );
  }

  function suggestionName(item: HabitTemplate) {
    return i18n.language === "nl" ? item.name_nl : item.name_en;
  }

  function suggestionRow(item: HabitTemplate) {
    const name = suggestionName(item);
    return (
      <li className="fancy-habit-suggestion" key={item.id}>
        <HabitIcon category={item.category} />
        <span>{name}</span>
        {suggestionButton(item, name)}
      </li>
    );
  }

  const suggestionsCard = (templates.length > 0 ||
    (fancy && !defaults.isSuccess)) && (
    <section className="panel form-stack">
      <h2>
        {fancy && (
          <Lightbulb className="inline-icon" size={18} aria-hidden="true" />
        )}
        {t("habits.suggestions")}
      </h2>
      {defaults.isPending && <Spinner />}
      {defaults.isError && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void defaults.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {fancy ? (
        <>
          <ul>{templates.slice(0, 4).map(suggestionRow)}</ul>
          {templates.length > 4 && (
            <details className="fancy-more-habits">
              <summary>{t("habits.moreSuggestions")}</summary>
              <ul>{templates.slice(4).map(suggestionRow)}</ul>
            </details>
          )}
        </>
      ) : (
        <div className="actions">
          {templates.map((item) =>
            suggestionButton(item, suggestionName(item)),
          )}
        </div>
      )}
    </section>
  );

  return (
    <div
      className={
        fancy ? "page-stack fancy-workspace habits-fancy" : "page-stack"
      }
    >
      <header className="page-heading heading-actions">
        <div className={fancy ? "fancy-title" : undefined}>
          {fancy && (
            <span>
              <Check size={26} aria-hidden="true" />
            </span>
          )}
          <div>
            <h1>{t("habits.title")}</h1>
            <p>{t("habits.subtitle")}</p>
          </div>
        </div>
        <Button onClick={(event) => openEditor("new", event.currentTarget)}>
          <Plus size={19} aria-hidden="true" />
          {t("habits.create")}
        </Button>
      </header>
      {fancy ? (
        <div className="fancy-workspace-grid">
          <div className="fancy-column">
            {dateNavigation}
            {habitEditor}
            {checklist}
          </div>
          <div className="fancy-column">
            {query.data && (
              <FancyHabitsOverview
                completed={checkedIds.size}
                total={query.data.habits.length}
                streaks={query.data.summary}
                isToday={day === today}
              />
            )}
            {suggestionsCard}
          </div>
        </div>
      ) : (
        <>
          {dateNavigation}
          {habitEditor}
          {checklist}
          {suggestionsCard}
        </>
      )}
    </div>
  );
}
