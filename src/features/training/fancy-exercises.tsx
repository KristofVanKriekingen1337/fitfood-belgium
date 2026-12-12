import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  ClipboardList,
  Dumbbell,
  Layers,
  Plus,
} from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useSearchParams } from "react-router";
import { Button, Field, Notice, Spinner } from "@/shared/ui";
import { listExercises, relatedCatalogExercises } from "./api";
import { exerciseName } from "./model";
import type { Exercise } from "./model";

const pageSize = 24;
const lastPage = 417;

function ExerciseCards({
  exercises,
  search,
}: {
  exercises: Exercise[];
  search: string;
}) {
  const { i18n } = useTranslation();
  return (
    <ul className="fancy-exercise-grid">
      {exercises.map((exercise) => (
        <li key={exercise.id}>
          <Link
            className="panel fancy-exercise-card"
            to={"/exercises/" + exercise.id + search}
          >
            <span className="fancy-icon">
              <Dumbbell size={21} aria-hidden="true" />
            </span>
            <span>
              <strong>{exerciseName(exercise, i18n.language)}</strong>
              <small className="muted">
                {[
                  exercise.category,
                  ...exercise.muscle_groups.slice(0, 2),
                ].join(" · ")}
              </small>
            </span>
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function FancyExerciseCatalog({ owner }: { owner: string }) {
  const { t } = useTranslation();
  const { search } = useLocation();
  const [params, setParams] = useSearchParams();
  const term = params.get("q")?.trim().slice(0, 100) ?? "";
  const requestedPage = Number(params.get("page") ?? "1");
  const page =
    Number.isSafeInteger(requestedPage) &&
    requestedPage >= 1 &&
    requestedPage <= lastPage
      ? requestedPage
      : 1;
  const offset = (page - 1) * pageSize;
  const query = useQuery({
    queryKey: ["exercises", owner, term, offset],
    queryFn: () => listExercises(owner, term, offset),
  });

  function show(nextTerm: string, nextPage = 1) {
    const next = new URLSearchParams();
    if (nextTerm) next.set("q", nextTerm);
    if (nextPage > 1) next.set("page", String(nextPage));
    setParams(next);
  }

  return (
    <>
      <form
        className="panel search-bar"
        onSubmit={(event) => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get("q");
          if (typeof value === "string") show(value.trim());
        }}
      >
        <Field
          type="search"
          key={term}
          name="q"
          maxLength={100}
          defaultValue={term}
          label={t("training.search")}
        />
        <Button type="submit">{t("common.search")}</Button>
      </form>
      {query.isPending && <Spinner />}
      {query.isError && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {query.isSuccess && !query.data.length && (
        <p className="muted">{t("training.noExercises")}</p>
      )}
      {!!query.data?.length && (
        <ExerciseCards exercises={query.data} search={search} />
      )}
      {query.isSuccess && (page > 1 || query.data.length === pageSize) && (
        <div className="actions">
          <Button
            variant="outline"
            disabled={page === 1}
            onClick={() => show(term, page - 1)}
          >
            {t("common.previous")}
          </Button>
          <Button
            variant="outline"
            disabled={page === lastPage || query.data.length < pageSize}
            onClick={() => show(term, page + 1)}
          >
            {t("common.next")}
          </Button>
        </div>
      )}
    </>
  );
}

export function ExerciseBackLink() {
  const { t } = useTranslation();
  const { search } = useLocation();
  return (
    <Link
      className="button button-ghost fancy-exercise-back"
      to={"/exercises" + search}
    >
      <ArrowLeft size={17} aria-hidden="true" />
      {t("training.backToExercises")}
    </Link>
  );
}

function ExerciseTags({ items }: { items: string[] }) {
  return items.length ? (
    <ul className="fancy-exercise-tags">
      {[...new Set(items)].map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  ) : (
    <p className="muted">—</p>
  );
}

export function FancyExerciseDetail({
  exercise,
  owner,
  actions,
}: {
  exercise: Exercise;
  owner: string;
  actions: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const { search } = useLocation();
  const related = useQuery({
    queryKey: ["exercises", owner, "related", exercise.id, exercise.category],
    queryFn: () =>
      relatedCatalogExercises(owner, exercise.id, exercise.category),
  });
  return (
    <>
      <header className="page-heading heading-actions">
        <div className="fancy-title">
          <span>
            <Dumbbell size={25} aria-hidden="true" />
          </span>
          <div>
            <h1>{exerciseName(exercise, i18n.language)}</h1>
            <p>{exercise.category}</p>
          </div>
        </div>
        <Link
          className="button button-primary"
          to={"/programs?exercise=" + exercise.id}
        >
          <Plus size={18} aria-hidden="true" />
          {t("training.addExerciseToProgram")}
        </Link>
      </header>
      {actions}
      <div className="fancy-workspace-grid">
        <div className="fancy-column">
          <section className="panel form-stack">
            <h2>
              <ClipboardList
                className="inline-icon"
                size={20}
                aria-hidden="true"
              />
              {t("training.instructions")}
            </h2>
            {exercise.instructions ? (
              <p className="fancy-exercise-instructions">
                {exercise.instructions}
              </p>
            ) : (
              <p className="muted">{t("training.noExerciseInstructions")}</p>
            )}
          </section>
          <section className="panel form-stack">
            <h2>
              <Layers className="inline-icon" size={20} aria-hidden="true" />
              {t("training.targetMuscles")}
            </h2>
            <ExerciseTags items={exercise.muscle_groups} />
          </section>
        </div>
        <div className="fancy-column">
          <section className="panel form-stack">
            <h2>
              <Dumbbell className="inline-icon" size={20} aria-hidden="true" />
              {t("training.equipment")}
            </h2>
            <ExerciseTags items={exercise.equipment} />
          </section>
          <section className="panel form-stack">
            <h2>{t("training.exerciseSetup")}</h2>
            <dl className="detail-list">
              <div>
                <dt>{t("training.rest")}</dt>
                <dd>
                  {new Intl.NumberFormat(i18n.language).format(
                    exercise.rest_seconds,
                  )}
                </dd>
              </div>
            </dl>
            <h3>{t("training.fields")}</h3>
            <ExerciseTags
              items={exercise.fields.map((field) => t("training." + field))}
            />
          </section>
        </div>
      </div>
      {related.isError && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void related.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {!!related.data?.length && (
        <section className="form-stack">
          <h2>{t("training.relatedExercises")}</h2>
          <ExerciseCards exercises={related.data} search={search} />
        </section>
      )}
    </>
  );
}
