import { ExerciseEditor } from "./exercise-editor";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dumbbell, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useParams } from "react-router";
import type { AppearanceTheme } from "@/shared/appearance-theme";
import { Button, Notice, Spinner } from "@/shared/ui";
import { catalogExercise, saveExercise } from "./api";

import {
  ExerciseBackLink,
  FancyExerciseCatalog,
  FancyExerciseDetail,
} from "./fancy-exercises";
import { exerciseIdSchema } from "./model";
import type { Exercise, ExerciseInput } from "./model";
import "./fancy-exercises.css";

type Props = {
  id: string;
  canManage: boolean;
  admin: boolean;
  theme: AppearanceTheme;
};

export function ExercisesPage(props: Props) {
  const { exerciseId } = useParams();
  return (
    <ExerciseWorkspace
      key={exerciseId ?? "overview"}
      {...props}
      exerciseId={exerciseId}
    />
  );
}

function ExerciseWorkspace({
  id,
  canManage,
  admin,
  theme,
  exerciseId,
}: Props & { exerciseId?: string }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const navigate = useNavigate();
  const { search } = useLocation();
  const fancy = theme === "fancy";
  const isDetail = exerciseId !== undefined;
  const validId = exerciseIdSchema.safeParse(exerciseId);
  const detail = useQuery({
    queryKey: ["exercises", id, "detail", exerciseId],
    queryFn: () => catalogExercise(id, validId.data ?? ""),
    enabled: validId.success,
  });
  const [editor, setEditor] = useState<Exercise | "new">();
  const [archive, setArchive] = useState(false);
  const mutation = useMutation({
    mutationFn: ({
      record,
      id,
    }: {
      record: ExerciseInput | { restore_text: true };
      id?: string;
    }) => saveExercise(record, id),
    onSuccess: async (_data, { record }) => {
      setEditor(undefined);

      setArchive(false);
      if (isDetail && "archive" in record && record.archive)
        void navigate("/exercises" + search, { replace: true });
      await client.invalidateQueries({
        predicate: (q) => q.queryKey.includes("exercises"),
      });
    },
  });
  const current = editor === "new" ? undefined : editor;
  const exercise = detail.data;
  const editorForm = canManage && editor && (
    <ExerciseEditor
      current={current}
      canManage={canManage}
      admin={admin}
      pending={mutation.isPending}
      cancel={() => setEditor(undefined)}
      save={(record) => mutation.mutate({ record, id: current?.id })}
    />
  );
  const actions = canManage &&
    !editor &&
    exercise &&
    (exercise.owner_id === id || exercise.owner_id === null) && (
      <div className="actions">
        <Button
          variant="outline"
          disabled={mutation.isPending}
          onClick={() => {
            mutation.reset();
            setArchive(false);
            setEditor(exercise);
          }}
        >
          {t("common.edit")}
        </Button>
        {!archive && (
          <Button
            variant="outline"
            disabled={mutation.isPending}
            onClick={() => {
              if (window.confirm(t("training.confirmRestore")))
                mutation.mutate({
                  id: exercise.id,
                  record: { restore_text: true },
                });
            }}
          >
            {t("training.restoreText")}
          </Button>
        )}
        {mutation.isSuccess && "restore_text" in mutation.variables.record && (
          <span role="status">{t("training.restored")}</span>
        )}
        {archive ? (
          <>
            <span>{t("training.confirmArchive")}</span>
            <Button
              variant="outline"
              disabled={mutation.isPending}
              onClick={() =>
                mutation.mutate({
                  record: { ...exercise, archive: true },
                  id: exercise.id,
                })
              }
            >
              {t("training.archive")}
            </Button>
            <Button variant="ghost" onClick={() => setArchive(false)}>
              {t("common.cancel")}
            </Button>
          </>
        ) : (
          <Button
            variant="ghost"
            disabled={mutation.isPending}
            onClick={() => setArchive(true)}
          >
            {t("training.archive")}
          </Button>
        )}
      </div>
    );
  return (
    <div
      className={
        fancy ? "page-stack fancy-workspace fancy-exercises" : "page-stack"
      }
    >
      {isDetail ? (
        <ExerciseBackLink />
      ) : (
        <header className="heading-actions page-heading">
          <div className={fancy ? "fancy-title" : undefined}>
            {fancy && (
              <span>
                <Dumbbell size={25} aria-hidden="true" />
              </span>
            )}
            <div>
              <h1>{t("training.exercises")}</h1>
              <p>{t("training.fancyExercisesText")}</p>
            </div>
          </div>
          {canManage && !editor && (
            <Button
              onClick={() => {
                setEditor("new");
              }}
            >
              <Plus size={19} aria-hidden="true" />
              {t("training.customExercise")}
            </Button>
          )}
        </header>
      )}
      {mutation.isError && <Notice tone="error">{t("common.error")}</Notice>}
      {editorForm}
      {!editor && !isDetail && <FancyExerciseCatalog owner={id} />}{" "}
      {isDetail && validId.success && detail.isPending && <Spinner />}
      {isDetail && (!validId.success || (detail.isSuccess && !exercise)) && (
        <Notice>{t("training.exerciseUnavailable")}</Notice>
      )}
      {isDetail && detail.isError && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void detail.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {exercise && !editor && (
        <FancyExerciseDetail exercise={exercise} owner={id} actions={actions} />
      )}
    </div>
  );
}
