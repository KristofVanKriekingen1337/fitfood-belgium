import { useEffect, useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { arrayMove } from "@dnd-kit/sortable";
import { Button, Field, Notice } from "@/shared/ui";
import { SortablePlan, SortablePlanItem } from "./sortable-plan";
import { taxonomy } from "./taxonomy";
import {
  measurements,
  type Exercise,
  type ExerciseInput,
  type Measurement,
} from "./model";
import { uploadImage } from "./api";
import { ExerciseImage } from "./exercise-media";

const presets: Record<string, Measurement[]> = {
  strength: ["reps", "weight"],
  bodyweight: ["reps"],
  weighted: ["reps", "added_weight"],
  assisted: ["reps", "assistance"],
  isometric: ["hold"],
  cardio: ["distance", "duration"],
  plyometrics: ["reps", "height"],
  bands: ["reps", "band"],
  unilateral: ["left_reps", "right_reps", "left_weight", "right_weight"],
};
const schema = z.object({
  name_en: z.string().trim().min(2).max(100),
  category: z.string().trim().min(2).max(80),
  fields: z.array(z.enum(measurements)).min(1),
  rest_seconds: z.coerce.number().int().min(0).max(900),
});
function focus(heading: HTMLHeadingElement | null) {
  heading?.focus();
}
function Choices({
  name,
  initial,
}: {
  name: "primary_muscles" | "secondary_muscles" | "equipment";
  initial?: string[];
}) {
  const { t } = useTranslation();
  const [items, setItems] = useState(initial ?? []);
  const [text, setText] = useState("");
  const list = useId();
  const add = (value: string) => {
    if (value.trim() && !items.includes(value.trim()) && items.length < 30)
      setItems([...items, value.trim()]);
    setText("");
  };
  return (
    <div className="form-stack">
      <div className="actions">
        <Field
          label={t("training." + name)}
          list={list}
          value={text}
          maxLength={80}
          onChange={(event) => {
            const value = event.target.value;
            if (taxonomy[name].includes(value)) add(value);
            else setText(value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add(text);
            }
          }}
        />
        <datalist id={list}>
          {taxonomy[name].map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
        <Button
          aria-label={t("training.addValue", { name: t("training." + name) })}
          variant="outline"
          disabled={!text.trim()}
          onClick={() => add(text)}
        >
          +
        </Button>
      </div>
      <div className="actions">
        {items.map((item) => (
          <span key={item}>
            <input type="hidden" name={name} value={item} />
            <Button
              variant="outline"
              onClick={() => setItems(items.filter((i) => i !== item))}
            >
              {item} ×
            </Button>
          </span>
        ))}
      </div>
    </div>
  );
}

export function ExerciseEditor({
  current,
  canManage,
  admin,
  pending,
  save,
  cancel,
}: {
  current?: Exercise;
  canManage: boolean;
  admin: boolean;
  pending: boolean;
  save: (data: ExerciseInput) => void;
  cancel: () => void;
}) {
  const { t } = useTranslation();
  const [invalid, setInvalid] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [fields, setFields] = useState<Measurement[]>(
    current?.fields ?? presets.strength!,
  );
  const [steps, setSteps] = useState(() =>
    (current?.instructions ?? []).map((text) => ({
      id: crypto.randomUUID(),
      text,
    })),
  );
  const [expanded, setExpanded] = useState(false);
  const [images, setImages] = useState(current?.images ?? []);
  const upload = useMutation({
    mutationFn: uploadImage,
    onSuccess: (path) => setImages((prev) => [...prev, path]),
  });
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    function guard(event: MouseEvent) {
      if (
        event.target instanceof Element &&
        event.target.closest("a") &&
        !window.confirm(t("training.discard"))
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    const url = location.href;
    function back(event: PopStateEvent) {
      if (location.href !== url && !window.confirm(t("training.discard"))) {
        event.stopImmediatePropagation();
        history.pushState(history.state, "", url);
      }
    }
    window.addEventListener("popstate", back, true);
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", guard, true);
    return () => {
      window.removeEventListener("popstate", back, true);
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", guard, true);
    };
  }, [dirty, t]);
  function controls(
    index: number,
    count: number,
    move: (a: number, b: number) => void,
    remove: () => void,
  ) {
    return (
      <div className="actions">
        <Button
          variant="ghost"
          disabled={!index}
          aria-label={t("training.reorderUp")}
          onClick={() => move(index, index - 1)}
        >
          ↑
        </Button>
        <Button
          variant="ghost"
          disabled={index === count - 1}
          aria-label={t("training.reorderDown")}
          onClick={() => move(index, index + 1)}
        >
          ↓
        </Button>
        <Button variant="ghost" onClick={remove}>
          {t("common.delete")}
        </Button>
      </div>
    );
  }
  return (
    <form
      className="panel form-stack exercise-editor"
      onChange={() => setDirty(true)}
      onClick={(e) => {
        if (
          e.target instanceof Element &&
          e.target.closest('button[type="button"]:not([data-cancel])')
        )
          setDirty(true);
      }}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const list = (key: string) => data.getAll(key).map(String);
        const parsed = schema.safeParse({
          ...Object.fromEntries(data),
          fields,
        });
        if (!parsed.success) {
          setInvalid(true);
          return;
        }
        const optional = (key: string) =>
          String(data.get(key) ?? "").trim() || null;
        save({
          ...parsed.data,
          muscle_groups: current?.muscle_groups ?? [],
          primary_muscles: list("primary_muscles"),
          secondary_muscles: list("secondary_muscles"),
          equipment: list("equipment"),
          level: optional("level"),
          force: optional("force"),
          mechanic: optional("mechanic"),
          notes: optional("notes"),
          instructions: steps.map((s) => s.text).filter((s) => s.trim()),
          images,
          global: data.has("global"),
          review: data.has("review"),
        });
      }}
    >
      <h2 tabIndex={-1} ref={focus}>
        {t(current ? "training.editExercise" : "training.customExercise")}
      </h2>
      <div className="form-grid">
        <Field
          name="name_en"
          label={t("training.name")}
          defaultValue={current?.name_en}
          maxLength={100}
          required
        />
        <Field
          name="category"
          list="exercise-categories"
          label={t("training.category")}
          defaultValue={current?.category}
          maxLength={80}
          required
        />
        <datalist id="exercise-categories">
          {taxonomy.category.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </datalist>
        {(["level", "force", "mechanic"] as const).map((key) => (
          <label className="field" key={key}>
            {t("training." + key)}
            <select name={key} defaultValue={current?.[key] ?? ""}>
              <option value="">{t("training.unspecified")}</option>
              {taxonomy[key].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <h3>{t("training.targetMuscles")}</h3>
      <div className="form-grid">
        {(["primary_muscles", "secondary_muscles", "equipment"] as const).map(
          (name) => (
            <Choices key={name} name={name} initial={current?.[name]} />
          ),
        )}
      </div>
      <h3>{t("training.instructions")}</h3>
      <SortablePlan
        ids={steps.map((s) => s.id)}
        onMove={(a, b) => {
          setDirty(true);
          setSteps(arrayMove(steps, a, b));
        }}
      >
        {steps.map((step, i) => (
          <SortablePlanItem key={step.id} id={step.id}>
            {(handle) => (
              <>
                <div className="heading-actions">
                  {handle}
                  <span>{i + 1}</span>
                  {controls(
                    i,
                    steps.length,
                    (a, b) => setSteps(arrayMove(steps, a, b)),
                    () => setSteps(steps.filter((s) => s.id !== step.id)),
                  )}
                </div>
                <textarea
                  aria-label={t("training.instructions") + " " + (i + 1)}
                  value={step.text}
                  onChange={(e) =>
                    setSteps(
                      steps.map((s) =>
                        s.id === step.id ? { ...s, text: e.target.value } : s,
                      ),
                    )
                  }
                />
              </>
            )}
          </SortablePlanItem>
        ))}
      </SortablePlan>
      <Button
        variant="outline"
        disabled={steps.length >= 100}
        onClick={() =>
          setSteps([...steps, { id: crypto.randomUUID(), text: "" }])
        }
      >
        {t("training.addStep")}
      </Button>
      <Field
        label={t("training.images") + " · JPEG ≤ 5 MiB"}
        type="file"
        accept="image/jpeg"
        disabled={upload.isPending || images.length >= 30}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) upload.mutate(file);
          e.target.value = "";
        }}
      />
      {upload.isError && <Notice tone="error">{t("common.error")}</Notice>}
      {images.map((path, i) => (
        <div className="actions" key={path}>
          <ExerciseImage
            exercise={{ name_en: current?.name_en ?? "", images: [path] }}
          />
          <Button
            disabled={!i}
            variant="outline"
            onClick={() => setImages(arrayMove(images, i, 0))}
          >
            {t("training.thumbnail")}
          </Button>
          {controls(
            i,
            images.length,
            (a, b) => setImages(arrayMove(images, a, b)),
            () => setImages(images.filter((p) => p !== path)),
          )}
        </div>
      ))}
      <h3>{t("training.exerciseSetup")}</h3>
      <div className="form-grid">
        <Field
          label={t("training.rest")}
          name="rest_seconds"
          type="number"
          min={0}
          max={900}
          defaultValue={current?.rest_seconds ?? 90}
          required
        />
        <label className="field">
          {t("training.preset")}
          <select
            value={
              Object.keys(presets).find(
                (k) => presets[k]?.join() === fields.join(),
              ) ?? ""
            }
            onChange={(e) => {
              setFields(presets[e.target.value] ?? []);
              setExpanded(!e.target.value);
            }}
          >
            <option value="">{t("training.custom")}</option>
            {Object.keys(presets).map((key) => (
              <option key={key} value={key}>
                {t("training." + key)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <details
        open={expanded}
        onToggle={(e) => setExpanded(e.currentTarget.open)}
      >
        <summary>
          {t("training.fields")} ·{" "}
          {fields.map((f) => t("training." + f)).join(", ")}
        </summary>
        <div className="measure-grid">
          {measurements.map((f) => (
            <label className="check-label" key={f}>
              <input
                type="checkbox"
                checked={fields.includes(f)}
                onChange={(e) =>
                  setFields(
                    e.target.checked
                      ? [...fields, f]
                      : fields.filter((v) => v !== f),
                  )
                }
              />
              {t("training." + f)}
            </label>
          ))}
        </div>
      </details>
      <Field
        name="notes"
        label={t("nutrition.notes")}
        defaultValue={current?.notes ?? ""}
        maxLength={2000}
      />
      {canManage && !current && (
        <label className="check-label">
          <input type="checkbox" name="global" />
          {t("training.global")}
        </label>
      )}
      {admin && current?.owner_id === null && (
        <label className="check-label">
          <input type="checkbox" name="review" />
          {t("training.reviewed")}
        </label>
      )}
      {invalid && <Notice tone="error">{t("training.invalid")}</Notice>}
      <div className="actions">
        <Button type="submit" disabled={pending || upload.isPending}>
          {t("common.save")}
        </Button>
        <Button
          data-cancel
          variant="ghost"
          onClick={() => {
            if (!dirty || window.confirm(t("training.discard"))) cancel();
          }}
        >
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}
