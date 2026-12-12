import { useWorkoutExercises } from "./use-workout-exercises";
import { ExerciseImage } from "./exercise-media";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dumbbell, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { Button, Field, Notice, Spinner } from "@/shared/ui";
import { removeWorkout, startWorkout, workouts } from "./api";
import { completedSets } from "./model";

export function WorkoutsPage({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [confirm, setConfirm] = useState("");
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const list = useQuery({
    queryKey: ["workouts", id, offset, search],
    queryFn: () => workouts(id, offset, search),
  });
  const catalog = useWorkoutExercises(
    id,
    list.data?.flatMap((w) => w.actual.slice(0, 1).map((e) => e.exercise_id)) ??
      [],
  );
  const fresh = () => client.invalidateQueries({ queryKey: ["workouts", id] });
  const create = useMutation({
    mutationFn: ({ title, source }: { title: string; source?: string }) =>
      startWorkout(title, undefined, undefined, source),
    onSuccess: async (created) => {
      if (created) {
        await fresh();
        void navigate("/workouts/" + created);
      }
    },
  });
  const remove = useMutation({
    mutationFn: removeWorkout,
    onSuccess: async () => {
      setConfirm("");
      await fresh();
    },
  });
  return (
    <div className="page-stack">
      <header className="page-heading">
        <h1>{t("training.workouts")}</h1>
        <p>{t("training.workoutsText")}</p>
      </header>
      <form
        className="panel search-bar"
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate({ title: name.trim() || t("training.emptyWorkout") });
        }}
      >
        <Field
          label={t("training.workoutName")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={120}
        />
        <Button type="submit" disabled={create.isPending}>
          <Plus size={19} aria-hidden="true" />
          {t("training.start")}
        </Button>
      </form>
      <form
        className="search-bar"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(searchText);
          setOffset(0);
        }}
      >
        <Field
          type="search"
          label={t("training.searchWorkouts")}
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
        />
        <Button variant="outline" type="submit">
          {t("common.search")}
        </Button>
      </form>
      {list.isPending && <Spinner />}
      {list.isError && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void list.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {(create.isError || remove.isError) && (
        <Notice tone="error">{t("common.error")}</Notice>
      )}
      {list.isSuccess && !list.data.length && (
        <section className="panel panel-empty">
          <Dumbbell size={21} aria-hidden="true" />
          <p>{t("training.noWorkouts")}</p>
        </section>
      )}
      {list.data?.map((row) => (
        <article className="panel heading-actions" key={row.id}>
          <div>
            <h2>{row.title}</h2>
            {row.actual[0] && (
              <ExerciseImage
                exercise={
                  catalog.data?.find(
                    (e) => e.id === row.actual[0]?.exercise_id,
                  ) ?? row.actual[0]
                }
              />
            )}
            <p className="muted">
              {date.format(new Date(row.workout_day + "T12:00:00Z"))} ·{" "}
              {t("training." + row.status)} ·{" "}
              {t("training.actualSets", { count: completedSets(row).length })}
            </p>
          </div>
          {confirm === row.id ? (
            <div className="actions">
              <span>{t("training.removeWorkout")}</span>
              <Button
                variant="outline"
                onClick={() => remove.mutate(row.id)}
                disabled={remove.isPending}
              >
                {t("common.delete")}
              </Button>
              <Button variant="ghost" onClick={() => setConfirm("")}>
                {t("common.cancel")}
              </Button>
            </div>
          ) : (
            <div className="actions">
              <Link
                className="button button-outline"
                to={"/workouts/" + row.id}
              >
                {t(row.status === "active" ? "training.resume" : "common.edit")}
              </Link>
              {row.status === "completed" && (
                <Button
                  variant="outline"
                  onClick={() => create.mutate({ source: row.id, title: "" })}
                  disabled={create.isPending}
                >
                  {t("training.repeat")}
                </Button>
              )}
              <Button variant="ghost" onClick={() => setConfirm(row.id)}>
                {t("common.delete")}
              </Button>
            </div>
          )}
        </article>
      ))}
      {list.isSuccess && (offset > 0 || list.data.length === 24) && (
        <div className="actions">
          <Button
            variant="outline"
            disabled={!offset}
            onClick={() => setOffset(offset - 24)}
          >
            {t("common.previous")}
          </Button>
          <Button
            variant="outline"
            disabled={list.data.length !== 24 || offset >= 10000}
            onClick={() => setOffset(offset + 24)}
          >
            {t("common.next")}
          </Button>
        </div>
      )}
    </div>
  );
}
