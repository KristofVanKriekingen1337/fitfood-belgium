import { useQuery } from "@tanstack/react-query";
import { CirclePlus, Dumbbell } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Field, Notice, Spinner } from "@/shared/ui";
import { listExercises } from "./api";
import { exerciseName } from "./model";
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
  const { t, i18n } = useTranslation();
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
    queryKey: [...queryScope, "exercises", owner, term, offset],
    queryFn: () => listExercises(owner, term, offset),
  });
  return (
    <div className="form-stack">
      <Field
        type="search"
        label={t("training.search")}
        value={text}
        onChange={(event) => setText(event.target.value)}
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
      {query.isSuccess && !query.data.length && (
        <p className="muted">{t("training.noExercises")}</p>
      )}
      {!!query.data?.length && (
        <ul className={fancy ? "fancy-catalog-list" : "choice-list"}>
          {query.data.map((exercise) => (
            <li key={exercise.id}>
              <Button
                variant="outline"
                disabled={disabled}
                aria-label={
                  fancy
                    ? t("training.addNamedExercise", {
                        name: exerciseName(exercise, i18n.language),
                      })
                    : undefined
                }
                onClick={() => onPick(exercise)}
              >
                {fancy && (
                  <span className="fancy-training-symbol">
                    <Dumbbell size={17} aria-hidden="true" />
                  </span>
                )}
                <span>
                  {exerciseName(exercise, i18n.language)}
                  {fancy && (
                    <small className="muted">
                      {[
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
            </li>
          ))}
        </ul>
      )}
      {query.isSuccess && (offset > 0 || query.data.length === 24) && (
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
            disabled={query.data.length !== 24 || offset >= 10000}
            onClick={() => setOffset(offset + 24)}
          >
            {t("common.next")}
          </Button>
        </div>
      )}
    </div>
  );
}
