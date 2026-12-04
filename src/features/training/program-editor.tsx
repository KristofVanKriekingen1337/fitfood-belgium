import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Field, Notice } from "@/shared/ui";
import { listExercises, saveProgram } from "./api";
import { ExercisePicker } from "./exercise-picker";
import { MeasurementInputs } from "./measurement-inputs";
import { exerciseName } from "./model";
import type { PlanExercise, Program, Template } from "./model";
import { SortablePlan, SortablePlanItem } from "./sortable-plan";

function blankTemplate(): Template {
  return {
    id: crypto.randomUUID(),
    name: "",
    warmup: "",
    cooldown: "",
    deload: false,
    exercises: [],
  };
}

function reorder<T>(items: T[], from: number, to: number) {
  const updated = [...items];
  const [item] = updated.splice(from, 1);
  if (item !== undefined) updated.splice(to, 0, item);
  return updated;
}

export function ProgramEditor({
  id,
  current,
  imperial,
  onSaved,
  onClose,
}: {
  id: string;
  current?: Program;
  imperial: boolean;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [templates, setTemplates] = useState<Template[]>(
    () => current?.templates ?? [blankTemplate()],
  );
  const [picking, setPicking] = useState("");
  const [invalid, setInvalid] = useState(false);
  const ids = [
    ...new Set(
      templates.flatMap((template) =>
        template.exercises.map((exercise) => exercise.exercise_id),
      ),
    ),
  ].sort();
  const query = useQuery({
    queryKey: ["exercises", id, "program", ids],
    queryFn: () => listExercises(id, "", 0, ids),
    enabled: ids.length > 0,
  });
  const mutation = useMutation({
    mutationFn: ({
      name,
      description,
    }: {
      name: string;
      description: string;
    }) => saveProgram(name, description, templates, current?.id),
    onSuccess: async () => {
      await onSaved();
      onClose();
    },
  });

  function updateTemplate(id: string, update: Partial<Template>) {
    setTemplates((previous) =>
      previous.map((entry) =>
        entry.id === id ? { ...entry, ...update } : entry,
      ),
    );
  }

  function updateExercise(
    template: Template,
    id: string,
    update: Partial<PlanExercise>,
  ) {
    updateTemplate(template.id, {
      exercises: template.exercises.map((item) =>
        item.id === id ? { ...item, ...update } : item,
      ),
    });
  }

  return (
    <form
      className="panel form-stack"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const name = String(form.get("name") ?? "").trim();
        if (
          name.length < 2 ||
          templates.some(
            (template) =>
              template.name.trim().length < 2 || !template.exercises.length,
          )
        ) {
          setInvalid(true);
          return;
        }
        setInvalid(false);
        mutation.mutate({
          name,
          description: String(form.get("description") ?? ""),
        });
      }}
    >
      <h2>{t(current ? "training.editProgram" : "training.newProgram")}</h2>
      <div className="form-grid">
        <Field
          label={t("training.programName")}
          name="name"
          defaultValue={current?.name}
          maxLength={120}
          required
        />
        <Field
          label={t("food.description")}
          name="description"
          defaultValue={current?.description ?? ""}
          maxLength={1000}
        />
      </div>
      {templates.map((template, index) => (
        <section key={template.id} className="planner-item form-stack">
          <div className="heading-actions">
            <Field
              label={t("training.templateName")}
              value={template.name}
              onChange={(event) =>
                updateTemplate(template.id, { name: event.target.value })
              }
              maxLength={120}
              required
            />
            <div className="actions">
              <Button
                className="icon-button"
                variant="ghost"
                aria-label={t("training.reorderUp")}
                disabled={!index}
                onClick={() =>
                  setTemplates(reorder(templates, index, index - 1))
                }
              >
                <ChevronUp size={18} />
              </Button>
              <Button
                className="icon-button"
                variant="ghost"
                aria-label={t("training.reorderDown")}
                disabled={index === templates.length - 1}
                onClick={() =>
                  setTemplates(reorder(templates, index, index + 1))
                }
              >
                <ChevronDown size={18} />
              </Button>
              <Button
                variant="ghost"
                disabled={templates.length >= 24}
                onClick={() =>
                  setTemplates([
                    ...templates,
                    {
                      ...template,
                      id: crypto.randomUUID(),
                      exercises: template.exercises.map((item) => ({
                        ...item,
                        id: crypto.randomUUID(),
                      })),
                    },
                  ])
                }
              >
                {t("training.duplicate")}
              </Button>
              <Button
                variant="ghost"
                disabled={templates.length === 1}
                onClick={() =>
                  setTemplates(
                    templates.filter((item) => item.id !== template.id),
                  )
                }
              >
                {t("training.removeTemplate")}
              </Button>
            </div>
          </div>
          <div className="form-grid">
            <Field
              label={t("training.warmup")}
              value={template.warmup}
              onChange={(event) =>
                updateTemplate(template.id, { warmup: event.target.value })
              }
              maxLength={500}
            />
            <Field
              label={t("training.cooldown")}
              value={template.cooldown}
              onChange={(event) =>
                updateTemplate(template.id, { cooldown: event.target.value })
              }
              maxLength={500}
            />
          </div>
          <label className="check-label">
            <input
              type="checkbox"
              checked={template.deload}
              onChange={(event) =>
                updateTemplate(template.id, { deload: event.target.checked })
              }
            />
            {t("training.deload")}
          </label>
          <SortablePlan
            ids={template.exercises.map((entry) => entry.id)}
            onMove={(from, to) =>
              updateTemplate(template.id, {
                exercises: reorder(template.exercises, from, to),
              })
            }
          >
            {template.exercises.map((entry, order) => {
              const exercise = query.data?.find(
                (item) => item.id === entry.exercise_id,
              );
              return (
                <SortablePlanItem id={entry.id} key={entry.id}>
                  {(handle) => (
                    <>
                      <div className="heading-actions">
                        <h3>
                          {exercise
                            ? exerciseName(exercise, i18n.language)
                            : t("food.unknown")}
                        </h3>
                        <div className="actions">
                          {handle}
                          <Button
                            className="icon-button"
                            variant="ghost"
                            aria-label={t("training.reorderUp")}
                            disabled={!order}
                            onClick={() =>
                              updateTemplate(template.id, {
                                exercises: reorder(
                                  template.exercises,
                                  order,
                                  order - 1,
                                ),
                              })
                            }
                          >
                            <ChevronUp size={18} />
                          </Button>
                          <Button
                            className="icon-button"
                            variant="ghost"
                            aria-label={t("training.reorderDown")}
                            disabled={order === template.exercises.length - 1}
                            onClick={() =>
                              updateTemplate(template.id, {
                                exercises: reorder(
                                  template.exercises,
                                  order,
                                  order + 1,
                                ),
                              })
                            }
                          >
                            <ChevronDown size={18} />
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() =>
                              updateTemplate(template.id, {
                                exercises: template.exercises.filter(
                                  (item) => item.id !== entry.id,
                                ),
                              })
                            }
                          >
                            {t("training.removeExercise")}
                          </Button>
                        </div>
                      </div>
                      <div className="form-grid">
                        <Field
                          label={t("training.rest")}
                          type="number"
                          min={0}
                          max={900}
                          value={entry.rest_seconds}
                          onChange={(event) =>
                            updateExercise(template, entry.id, {
                              rest_seconds: Number(event.target.value),
                            })
                          }
                          required
                        />
                        <Field
                          label={t("nutrition.notes")}
                          maxLength={500}
                          value={entry.notes}
                          onChange={(event) =>
                            updateExercise(template, entry.id, {
                              notes: event.target.value,
                            })
                          }
                        />
                      </div>
                      {entry.sets.map((set, setIndex) => (
                        <fieldset className="planner-set" key={setIndex}>
                          <legend>
                            {t("training.setNumber", { number: setIndex + 1 })}
                          </legend>
                          <MeasurementInputs
                            values={set}
                            fields={exercise?.fields ?? []}
                            imperial={imperial}
                            onUpdate={(values) =>
                              updateExercise(template, entry.id, {
                                sets: entry.sets.map((previous, i) =>
                                  i === setIndex ? values : previous,
                                ),
                              })
                            }
                          />
                        </fieldset>
                      ))}
                      <div className="actions">
                        <Button
                          variant="outline"
                          disabled={entry.sets.length >= 20}
                          onClick={() =>
                            updateExercise(template, entry.id, {
                              sets: [...entry.sets, { ...entry.sets.at(-1) }],
                            })
                          }
                        >
                          {t("training.addSet")}
                        </Button>
                        <Button
                          variant="ghost"
                          disabled={entry.sets.length <= 1}
                          onClick={() =>
                            updateExercise(template, entry.id, {
                              sets: entry.sets.slice(0, -1),
                            })
                          }
                        >
                          {t("training.removeSet")}
                        </Button>
                      </div>
                    </>
                  )}
                </SortablePlanItem>
              );
            })}
          </SortablePlan>
          {picking === template.id && (
            <ExercisePicker
              owner={id}
              onPick={(exercise) => {
                updateTemplate(template.id, {
                  exercises: [
                    ...template.exercises,
                    {
                      id: crypto.randomUUID(),
                      exercise_id: exercise.id,
                      sets: [{}],
                      rest_seconds: exercise.rest_seconds,
                      notes: "",
                    },
                  ],
                });
                setPicking("");
              }}
            />
          )}
          {picking !== template.id && (
            <div>
              <Button
                variant="outline"
                disabled={template.exercises.length >= 40}
                onClick={() => setPicking(template.id)}
              >
                {t("training.addExercise")}
              </Button>
            </div>
          )}
        </section>
      ))}
      <div>
        <Button
          variant="outline"
          disabled={templates.length >= 24}
          onClick={() => setTemplates([...templates, blankTemplate()])}
        >
          {t("training.addTemplate")}
        </Button>
      </div>
      {(invalid || query.isError || mutation.isError) && (
        <Notice tone="error">
          {t(invalid ? "training.invalid" : "common.error")}
        </Notice>
      )}
      <div className="actions">
        <Button type="submit" disabled={mutation.isPending}>
          {t("common.save")}
        </Button>
        <Button variant="ghost" disabled={mutation.isPending} onClick={onClose}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}
