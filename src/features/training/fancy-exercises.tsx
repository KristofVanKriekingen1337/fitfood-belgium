import { CatalogControls } from "./catalog-controls";
import { useState, useEffect } from "react";
import { ExerciseImage, Favorite, Gallery } from "./exercise-media";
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
import { searchExercises, relatedCatalogExercises } from "./api";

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
  return (
    <ul className="fancy-exercise-grid">
      {exercises.map((exercise) => (
        <li key={exercise.id} className="catalog-row">
          <Link
            className="panel fancy-exercise-card"
            to={"/exercises/" + exercise.id + search}
          >
            <ExerciseImage exercise={exercise} />
            <span>
              <strong>{exercise.name_en}</strong>
              <small className="muted">
                {[
                  exercise.category,
                  ...(exercise.primary_muscles?.length
                    ? exercise.primary_muscles
                    : exercise.muscle_groups),
                  ...exercise.equipment,
                  exercise.level,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </span>
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
          <Favorite exercise={exercise} />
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
  const filters = Object.fromEntries(params);
  const [text, setText] = useState(term);
  const [list, setList] = useState(
    () => localStorage.getItem("exercise-list-" + owner) === "true",
  );
  useEffect(() => {
    if (text.trim() === term) return;
    const timer = setTimeout(() => {
      const next = new URLSearchParams(params);
      next.delete("page");
      if (text.trim()) next.set("q", text.trim());
      else next.delete("q");
      setParams(next, { replace: true });
    }, 300);
    return () => clearTimeout(timer);
  }, [text, term, params, setParams]);
  const requestedPage = Number(params.get("page") ?? "1");
  const page =
    Number.isSafeInteger(requestedPage) &&
    requestedPage >= 1 &&
    requestedPage <= lastPage
      ? requestedPage
      : 1;
  const offset = (page - 1) * pageSize;
  const query = useQuery({
    queryKey: ["exercises", owner, "library", term, offset, filters],
    queryFn: () => searchExercises(owner, term, offset, filters),
  });

  function show(nextTerm: string, nextPage = 1) {
    const next = new URLSearchParams(params);
    next.delete("q");
    next.delete("page");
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
          value={text}
          onChange={(e) => setText(e.target.value)}
          name="q"
          maxLength={100}

          label={t("training.search")}
        />
        <Button type="submit">{t("common.search")}</Button>
      </form>
      <CatalogControls
        filters={filters}
        update={(key, value) => {
          const next = new URLSearchParams(params);
          next.delete("page");
          if (value) next.set(key, value);
          else next.delete(key);
          setParams(next);
        }}
        clear={() => {
          setText("");
          setParams({});
        }}
      />
      <div className="heading-actions">
        <span aria-live="polite">
          {query.data && t("training.results", { count: query.data.total })}
        </span>
        <Button
          variant="outline"
          onClick={() => {
            localStorage.setItem("exercise-list-" + owner, String(!list));
            setList(!list);
          }}
        >
          {t(list ? "training.grid" : "training.list")}
        </Button>
      </div>
      {query.isPending && <Spinner />}
      {query.isError && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {query.isSuccess && !query.data.items.length && (
        <p className="muted">{t("training.noExercises")}</p>
      )}
      {!!query.data?.items.length && (
        <div className={list ? "catalog-list" : ""}>
          <ExerciseCards exercises={query.data.items} search={search} />
        </div>
      )}
      {query.isSuccess &&
        (page > 1 || query.data.total > offset + pageSize) && (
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
              disabled={
                page === lastPage || query.data.total <= offset + pageSize
              }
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
            <h1>{exercise.name_en}</h1>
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
      <div className="actions">
        <Favorite exercise={exercise} />
        {actions}
      </div>
      <div className="fancy-workspace-grid">
        <div className="fancy-column">
          <Gallery exercise={exercise} />
          {!!exercise.instructions?.length && (
            <section className="panel form-stack">
              <h2>
                <ClipboardList
                  className="inline-icon"
                  size={20}
                  aria-hidden="true"
                />
                {t("training.instructions")}
              </h2>
              <ol className="exercise-steps">
                {exercise.instructions.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </section>
          )}{" "}
          {exercise.notes && <p className="panel">{exercise.notes}</p>}
          <section className="panel form-stack">
            <h2>
              <Layers className="inline-icon" size={20} aria-hidden="true" />
              {t("training.targetMuscles")}
            </h2>
            {(["primary_muscles", "secondary_muscles"] as const).map((key) =>
              exercise[key]?.length ? (
                <div className={key} key={key}>
                  <h3>{t("training." + key)}</h3>
                  <ExerciseTags items={exercise[key]} />
                </div>
              ) : null,
            )}
            {!!exercise.muscle_groups.length && (
              <ExerciseTags items={exercise.muscle_groups} />
            )}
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
              {(["level", "force", "mechanic", "verification"] as const).map(
                (key) =>
                  exercise[key] && (
                    <div key={key}>
                      <dt>{t("training." + key)}</dt>
                      <dd>
                        {t("training." + exercise[key], {
                          defaultValue: exercise[key],
                        })}
                      </dd>
                    </div>
                  ),
              )}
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
