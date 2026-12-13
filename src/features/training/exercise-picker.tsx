import { CatalogControls } from "./catalog-controls";
import { ExerciseImage, Favorite } from "./exercise-media";
import { useQuery } from "@tanstack/react-query";
import { CirclePlus } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Field, Notice, Spinner } from "@/shared/ui";
import { searchExercises } from "./api";

import type { Exercise } from "./model";

export function ExercisePicker({
  owner,
  onPick,
  queryScope = [],
  fancy = false,
  disabled = false,
}: {
  owner: string;
  onPick: (exercise: Exercise) => void;
  queryScope?: string[];
  fancy?: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setOffset(0);
      setTerm(text);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [text]);
  const query = useQuery({
    queryKey: [
      ...queryScope,
      "exercises",
      owner,
      "picker",
      term,
      offset,
      filters,
    ],
    queryFn: () => searchExercises(owner, term, offset, filters),
    gcTime: queryScope.length ? 0 : undefined,
  });
  return (
    <div className="form-stack">
      <Field
        type="search"
        label={t("training.search")}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <CatalogControls
        filters={filters}
        update={(k, v) => {
          setOffset(0);
          setFilters({ ...filters, [k]: v });
        }}
        clear={() => {
          setFilters({});
          setText("");
          setOffset(0);
        }}
      />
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
        <ul className={fancy ? "fancy-catalog-list" : "choice-list"}>
          {query.data.items.map((exercise) => (
            <li key={exercise.id}>
              <Button
                variant="outline"
                disabled={disabled}
                aria-label={
                  fancy
                    ? t("training.addNamedExercise", {
                        name: exercise.name_en,
                      })
                    : undefined
                }
                onClick={() => onPick(exercise)}
              >
                <ExerciseImage exercise={exercise} />
                <span>
                  {exercise.name_en}
                  {fancy && (
                    <small className="muted">
                      {[
                        ...(exercise.primary_muscles ?? []),
                        ...(exercise.muscle_groups ?? []),
                        ...(exercise.equipment ?? []),
                      ].join(" · ") || exercise.category}
                    </small>
                  )}
                </span>
                {fancy && (
                  <CirclePlus
                    className="fancy-catalog-add"
                    size={19}
                    aria-hidden="true"
                  />
                )}
              </Button>
              <Favorite exercise={exercise} />
            </li>
          ))}
        </ul>
      )}
      {query.isSuccess && (offset > 0 || query.data.total > offset + 24) && (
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
            disabled={query.data.total <= offset + 24}
            onClick={() => setOffset(offset + 24)}
          >
            {t("common.next")}
          </Button>
        </div>
      )}
    </div>
  );
}
