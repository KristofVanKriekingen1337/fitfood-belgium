import { measurements } from "./model";
import { ExerciseImage } from "./exercise-media";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Dumbbell,
  LibraryBig,
} from "lucide-react";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Field, Notice, Select } from "@/shared/ui";
import { exerciseRecords, saveProgram } from "./api";
import { ExercisePicker } from "./exercise-picker";
import { MeasurementInputs } from "./measurement-inputs";

import type { Exercise, PlanExercise, Program, Template } from "./model";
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

function focusHeading(heading: HTMLHeadingElement | null) {
  heading?.focus();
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
  persist,
  queryScope = [],
  suggestedExercise,
  fancy = false,
  onSaved,
  onClose,
}: {
  id: string;
  current?: Program;
  imperial: boolean;
  queryScope?: string[];
  persist?: (
    name: string,
    description: string,
    templates: Template[],
  ) => Promise<unknown>;
  suggestedExercise?: Exercise;
  fancy?: boolean;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [templates, setTemplates] = useState<Template[]>(
    () => current?.templates ?? [blankTemplate()],
  );
  const [picking, setPicking] = useState("");
  const [invalid, setInvalid] = useState(false);
  const pickerHeading = useRef<HTMLHeadingElement>(null);
  const pickerId = useId();
  const pickingFor =
    templates.find((template) => template.id === picking) ?? templates[0];
  const ids = [
    ...new Set(
      templates.flatMap((template) =>
        template.exercises.map((exercise) => exercise.exercise_id),
      ),
    ),
  ].sort();
  const query = useQuery({
    queryKey: [...queryScope, "exercises", id, "program", ids],
    gcTime: queryScope.length ? 0 : undefined,
    queryFn: () => exerciseRecords(id, ids),
    enabled: ids.length > 0,
  });
  const mutation = useMutation({
    mutationFn: ({
      name,
      description,
    }: {
      name: string;
      description: string;
    }) =>
      persist
        ? persist(name, description, templates)
        : saveProgram(name, description, templates, current?.id),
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

  function addExercise(template: Template, exercise: Exercise) {
    if (template.exercises.length >= 40) return;
    updateTemplate(template.id, {
      exercises: [
        ...template.exercises,
        {
          id: crypto.randomUUID(),
          exercise_id: exercise.id,
          fields: exercise.fields,
          sets: [{}],
          rest_seconds: exercise.rest_seconds,
          notes: "",
        },
      ],
    });
    if (!fancy) setPicking("");
  }

  const actions = (
    <div className="actions">
      {fancy && (
        <Button
          variant="outline"
          disabled={mutation.isPending}
          onClick={onClose}
        >
          {t("common.cancel")}
        </Button>
      )}
      <Button type="submit" disabled={mutation.isPending}>
        {t(
          mutation.isPending && fancy
            ? "common.saving"
            : fancy
              ? "training.saveProgram"
              : "common.save",
        )}
      </Button>
      {!fancy && (
        <Button variant="ghost" disabled={mutation.isPending} onClick={onClose}>
          {t("common.cancel")}
        </Button>
      )}
    </div>
  );

  return (
    <form
      className={fancy ? "page-stack fancy-program-editor" : "panel form-stack"}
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
      {fancy ? (
        <header className="page-heading heading-actions">
          <div className="fancy-title">
            <span>
              <Dumbbell size={25} aria-hidden="true" />
            </span>
            <div>
              <h1 ref={focusHeading} tabIndex={-1}>
                {t(current ? "training.editProgram" : "training.newProgram")}
              </h1>
              <p>{t("training.programBuilder")}</p>
            </div>
          </div>
          {actions}
        </header>
      ) : (
        <h2>{t(current ? "training.editProgram" : "training.newProgram")}</h2>
      )}
      {(invalid || query.isError || mutation.isError) && fancy && (
        <Notice tone="error">
          {t(invalid ? "training.invalid" : "common.error")}
        </Notice>
      )}
      <div className={fancy ? "panel form-stack" : undefined}>
        {fancy && (
          <h2>
            <ClipboardList
              className="inline-icon"
              size={20}
              aria-hidden="true"
            />
            {t("training.programDetails")}
          </h2>
        )}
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
      </div>
      <div className={fancy ? "fancy-workspace-grid" : undefined}>
        <div className={fancy ? "fancy-column" : "form-stack"}>
          {templates.map((template, index) => (
            <section
              key={template.id}
              className={
                fancy
                  ? "panel form-stack fancy-training-template"
                  : "planner-item form-stack"
              }
            >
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
                    updateTemplate(template.id, {
                      cooldown: event.target.value,
                    })
                  }
                  maxLength={500}
                />
              </div>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={template.deload}
                  onChange={(event) =>
                    updateTemplate(template.id, {
                      deload: event.target.checked,
                    })
                  }
                />
                {t("training.deload")}
              </label>
              {fancy && (
                <div className="heading-actions">
                  <h2>
                    <Dumbbell
                      className="inline-icon"
                      size={20}
                      aria-hidden="true"
                    />
                    {t("training.exercises")}
                  </h2>
                  <span className="muted">
                    {t("training.programExercises", {
                      count: template.exercises.length,
                    })}
                  </span>
                </div>
              )}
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
                  const tracked = entry.fields ?? exercise?.fields ?? [];
                  const setFields = entry.sets.map((set, setIndex) => (
                    <fieldset className="planner-set" key={setIndex}>
                      <legend>
                        {t("training.setNumber", { number: setIndex + 1 })}
                      </legend>
                      <MeasurementInputs
                        values={set}
                        fields={tracked}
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
                  ));
                  return (
                    <SortablePlanItem id={entry.id} key={entry.id}>
                      {(handle) => (
                        <>
                          <div className="heading-actions">
                            <h3
                              className={
                                fancy ? "fancy-exercise-title" : undefined
                              }
                            >
                              {exercise && (
                                <ExerciseImage exercise={exercise} />
                              )}
                              {exercise
                                ? exercise.name_en
                                : t(
                                    query.isPending
                                      ? "common.loading"
                                      : "food.unknown",
                                  )}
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
                                disabled={
                                  order === template.exercises.length - 1
                                }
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
                          <details>
                            <summary>{t("training.fields")}</summary>
                            <div className="measure-grid">
                              {measurements.map((f) => (
                                <label key={f} className="check-label">
                                  <input
                                    type="checkbox"
                                    checked={tracked.includes(f)}
                                    disabled={
                                      tracked.includes(f) &&
                                      (tracked.length === 1 ||
                                        entry.sets.some(
                                          (set) => set[f] !== undefined,
                                        ))
                                    }
                                    onChange={(event) =>
                                      updateExercise(template, entry.id, {
                                        fields: event.target.checked
                                          ? [...tracked, f]
                                          : tracked.filter((v) => v !== f),
                                      })
                                    }
                                  />
                                  {t("training." + f)}
                                </label>
                              ))}
                            </div>
                          </details>
                          {setFields}
                          <div className="actions">
                            <Button
                              variant="outline"
                              disabled={entry.sets.length >= 20}
                              onClick={() =>
                                updateExercise(template, entry.id, {
                                  sets: [
                                    ...entry.sets,
                                    { ...entry.sets.at(-1) },
                                  ],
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
              {suggestedExercise && (
                <div>
                  <Button
                    variant="outline"
                    disabled={
                      template.exercises.length >= 40 || mutation.isPending
                    }
                    onClick={() => addExercise(template, suggestedExercise)}
                  >
                    <ExerciseImage exercise={suggestedExercise} />
                    {t("training.addSuggestedExercise", {
                      name: suggestedExercise.name_en,
                    })}
                  </Button>
                </div>
              )}
              {!fancy && picking === template.id && (
                <ExercisePicker
                  queryScope={queryScope}
                  owner={id}
                  onPick={(exercise) => addExercise(template, exercise)}
                />
              )}
              {(fancy || picking !== template.id) && (
                <div>
                  <Button
                    variant="outline"
                    disabled={template.exercises.length >= 40}
                    onClick={() => {
                      setPicking(template.id);
                      if (fancy) pickerHeading.current?.focus();
                    }}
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
        </div>
        {fancy && pickingFor && (
          <section
            className="panel form-stack fancy-exercise-catalog"
            aria-labelledby={pickerId}
          >
            <h2 id={pickerId} ref={pickerHeading} tabIndex={-1}>
              <LibraryBig
                className="inline-icon"
                size={20}
                aria-hidden="true"
              />
              {t("training.exerciseDatabase")}
            </h2>
            {templates.length > 1 && (
              <Select
                value={pickingFor.id}
                label={t("training.pickerTemplate")}
                onChange={(event) => setPicking(event.target.value)}
              >
                {templates.map((template, index) => (
                  <option key={template.id} value={template.id}>
                    {template.name.trim() ||
                      t("training.templates") + " " + (index + 1)}
                  </option>
                ))}
              </Select>
            )}
            <ExercisePicker
              queryScope={queryScope}
              owner={id}
              fancy
              disabled={mutation.isPending || pickingFor.exercises.length >= 40}
              onPick={(exercise) => addExercise(pickingFor, exercise)}
            />
          </section>
        )}
      </div>
      {!fancy && (invalid || query.isError || mutation.isError) && (
        <Notice tone="error">
          {t(invalid ? "training.invalid" : "common.error")}
        </Notice>
      )}
      {!fancy && actions}
    </form>
  );
}
