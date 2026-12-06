import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Field, Notice } from "@/shared/ui";
import { saveExercise } from "./api";
import { ExercisePicker } from "./exercise-picker";
import { exerciseName, measurements } from "./model";
import type { Exercise, ExerciseInput, Measurement } from "./model";

export function ExercisesPage({
  id,
  canManage,
}: {
  id: string;
  canManage: boolean;
}) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const [picked, setPicked] = useState<Exercise>();
  const [editor, setEditor] = useState<Exercise | "new">();
  const [archive, setArchive] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const mutation = useMutation({
    mutationFn: ({ record, id }: { record: ExerciseInput; id?: string }) =>
      saveExercise(record, id),
    onSuccess: async () => {
      setEditor(undefined);
      setPicked(undefined);
      setArchive(false);
      await client.invalidateQueries({ queryKey: ["exercises", id] });
    },
  });
  const current = editor === "new" ? undefined : editor;
  const canEdit =
    canManage && picked && (picked.owner_id === id || picked.owner_id === null);
  return (
    <div className="page-stack">
      <header className="heading-actions page-heading">
        <div>
          <h1>{t("training.exercises")}</h1>
          <p>
            {t(
              canManage ? "training.exercisesText" : "training.missingExercise",
            )}
          </p>
        </div>
        {canManage && (
          <Button
            onClick={() => {
              setInvalid(false);
              setEditor("new");
            }}
          >
            <Plus size={19} aria-hidden="true" />
            {t("training.customExercise")}
          </Button>
        )}
      </header>
      {canManage && editor && (
        <form
          className="panel form-panel form-stack"
          key={editor === "new" ? "new" : editor.id}
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const text = (name: string) => String(data.get(name) ?? "").trim();
            const list = (name: string) =>
              text(name)
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean)
                .slice(0, 30);
            const fields = data.getAll("fields") as Measurement[];
            const rest = Number(text("rest"));
            if (
              text("name").length < 2 ||
              text("category").length < 2 ||
              !fields.length ||
              !Number.isInteger(rest) ||
              rest < 0 ||
              rest > 900
            ) {
              setInvalid(true);
              return;
            }
            setInvalid(false);
            mutation.mutate({
              id: current?.id,
              record: {
                name_en: text("name"),
                name_nl: text("name_nl") || null,
                category: text("category"),
                instructions: text("instructions") || null,
                rest_seconds: rest,
                fields,
                global: data.has("global"),
                muscle_groups: list("muscles"),
                equipment: list("equipment"),
              },
            });
          }}
        >
          <h2>
            {t(current ? "training.editExercise" : "training.customExercise")}
          </h2>
          <div className="form-grid">
            <Field
              name="name"
              label={t("training.name")}
              defaultValue={current?.name_en}
              maxLength={100}
              required
            />
            <Field
              name="name_nl"
              label={t("food.nameNl")}
              defaultValue={current?.name_nl ?? ""}
              maxLength={100}
            />
            <Field
              name="category"
              label={t("food.category")}
              defaultValue={current?.category}
              maxLength={80}
              required
            />
            <Field
              name="rest"
              label={t("training.rest")}
              type="number"
              min={0}
              max={900}
              defaultValue={current?.rest_seconds ?? 90}
              required
            />
          </div>
          <Field
            name="muscles"
            label={t("training.muscles")}
            hint={t("training.listHelp")}
            defaultValue={current?.muscle_groups.join(", ")}
            maxLength={600}
          />
          <Field
            name="equipment"
            label={t("training.equipment")}
            hint={t("training.listHelp")}
            defaultValue={current?.equipment.join(", ")}
            maxLength={600}
          />
          <div className="field">
            <label htmlFor="exercise-instructions">
              {t("training.instructions")}
            </label>
            <textarea
              id="exercise-instructions"
              name="instructions"
              defaultValue={current?.instructions ?? ""}
              rows={3}
              maxLength={2000}
            />
          </div>
          <fieldset>
            <legend>{t("training.fields")}</legend>
            <div className="measure-grid">
              {measurements.map((field) => (
                <label className="check-label" key={field}>
                  <input
                    type="checkbox"
                    name="fields"
                    value={field}
                    defaultChecked={current?.fields.includes(field)}
                  />
                  {t("training." + field)}
                </label>
              ))}
            </div>
          </fieldset>
          {!current && (
            <label className="check-label">
              <input type="checkbox" name="global" />
              {t("training.global")}
            </label>
          )}
          {invalid && <Notice tone="error">{t("training.invalid")}</Notice>}
          <div className="actions">
            <Button disabled={mutation.isPending} type="submit">
              {t("common.save")}
            </Button>
            <Button variant="ghost" onClick={() => setEditor(undefined)}>
              {t("common.cancel")}
            </Button>
          </div>
        </form>
      )}
      {mutation.isError && <Notice tone="error">{t("common.error")}</Notice>}
      <div className="panel">
        <ExercisePicker
          owner={id}
          onPick={(exercise) => {
            setArchive(false);
            setPicked(exercise);
          }}
        />
      </div>
      {picked && (
        <article className="panel form-stack">
          <div className="heading-actions">
            <h2>{exerciseName(picked, i18n.language)}</h2>
            <Button variant="ghost" onClick={() => setPicked(undefined)}>
              {t("common.close")}
            </Button>
          </div>
          <p className="muted">{picked.category}</p>
          {picked.instructions && <p>{picked.instructions}</p>}
          <dl className="detail-list">
            <div>
              <dt>{t("training.fields")}</dt>
              <dd>
                {picked.fields
                  .map((field) => t("training." + field))
                  .join(", ")}
              </dd>
            </div>
            <div>
              <dt>{t("training.muscles")}</dt>
              <dd>{picked.muscle_groups.join(", ") || "—"}</dd>
            </div>
            <div>
              <dt>{t("training.equipment")}</dt>
              <dd>{picked.equipment.join(", ") || "—"}</dd>
            </div>
            <div>
              <dt>{t("training.rest")}</dt>
              <dd>{picked.rest_seconds}</dd>
            </div>
          </dl>
          {canEdit && (
            <div className="actions">
              <Button
                variant="outline"
                onClick={() => {
                  setInvalid(false);
                  setEditor(picked);
                }}
              >
                {t("common.edit")}
              </Button>
              {archive ? (
                <>
                  <span>{t("training.confirmArchive")}</span>
                  <Button
                    variant="outline"
                    onClick={() =>
                      mutation.mutate({
                        record: { ...picked, archive: true },
                        id: picked.id,
                      })
                    }
                    disabled={mutation.isPending}
                  >
                    {t("training.archive")}
                  </Button>
                  <Button variant="ghost" onClick={() => setArchive(false)}>
                    {t("common.cancel")}
                  </Button>
                </>
              ) : (
                <Button variant="ghost" onClick={() => setArchive(true)}>
                  {t("training.archive")}
                </Button>
              )}
            </div>
          )}
        </article>
      )}
    </div>
  );
}
