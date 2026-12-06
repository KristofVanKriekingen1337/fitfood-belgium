import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router";
import type { Profile } from "@/features/account/api";
import { Button, Field, Notice, Select, Spinner } from "@/shared/ui";
import { saveWorkout, workout } from "./api";
import { ExercisePicker } from "./exercise-picker";
import { MeasurementInputs } from "./measurement-inputs";
import { completedSets, exerciseName, unitFor } from "./model";
import type {
  Actual,
  Measurement,
  Performance,
  SetOutcome,
  Workout,
  WorkoutDraft,
} from "./model";
import { RestTimer } from "./rest-timer";

function WorkoutLog({
  profile,
  initial,
  reload,
  coaching,
}: {
  profile: Profile;
  initial: Workout;
  reload: () => void;
  coaching?: string;
}) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const navigate = useNavigate();
  const id = profile.user_id;
  const [draft, setDraft] = useState<WorkoutDraft>({
    actual: initial.actual,
    notes: initial.notes,
    title: initial.title,
    workout_day: initial.workout_day,
  });
  const [revision, setRevision] = useState(initial.revision);
  const [edits, setEdits] = useState(0);
  const [saved, setSaved] = useState(0);
  const [picking, setPicking] = useState(false);
  const [timer, setTimer] = useState({
    value: initial.actual[0]?.rest_seconds ?? 90,
    key: 0,
  });
  const imperial = profile.units === "imperial";
  const total = completedSets(draft).length;
  const number = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 2,
  }).format;
  const mutation = useMutation({
    mutationFn: ({
      snapshot,
      finish,
    }: {
      snapshot: WorkoutDraft;
      finish: boolean;
      edit: number;
    }) =>
      saveWorkout(
        initial.id,
        revision,
        snapshot,
        finish,
        coaching ? id : undefined,
      ),
    onSuccess: async (newRevision, { edit, finish }) => {
      if (newRevision !== null) setRevision(newRevision);
      setSaved(edit);
      await Promise.all([
        client.invalidateQueries({
          queryKey: ["workout", id, initial.id],
          refetchType: "none",
        }),
        client.invalidateQueries({ queryKey: ["workouts", id] }),
        client.invalidateQueries({ queryKey: ["reports", id] }),
      ]);
      if (finish) void navigate("/workouts");
    },
  });
  const { isPending, isError, mutate } = mutation;
  const valid = draft.title.trim().length >= 2 && Boolean(draft.workout_day);
  const dirty = saved !== edits;
  const conflict =
    typeof mutation.error === "object" &&
    mutation.error !== null &&
    "code" in mutation.error &&
    mutation.error.code === "40001";
  useEffect(() => {
    if (!dirty || !valid || isPending || isError) return;
    const timeout = window.setTimeout(
      () => mutate({ snapshot: draft, finish: false, edit: edits }),
      850,
    );
    return () => window.clearTimeout(timeout);
  }, [dirty, valid, isPending, isError, mutate, draft, edits]);

  function update(patch: Partial<WorkoutDraft>) {
    setDraft((previous) => ({ ...previous, ...patch }));
    setEdits((count) => count + 1);
  }

  function replaceExercise(exerciseId: string, patch: Partial<Actual>) {
    update({
      actual: draft.actual.map((entry) =>
        entry.id === exerciseId ? { ...entry, ...patch } : entry,
      ),
    });
  }

  function replaceSet(
    exercise: Actual,
    index: number,
    patch: Partial<SetOutcome>,
  ) {
    replaceExercise(exercise.id, {
      sets: exercise.sets.map((set, position) =>
        position === index ? { ...set, ...patch } : set,
      ),
    });
  }

  function describe(values: Performance) {
    return Object.entries(values)
      .map(([field, value]) => {
        const { label, multiplier } = unitFor(field as Measurement, imperial);
        return (
          t("training." + field) +
          " " +
          (typeof value === "number" ? number(value * multiplier) : value) +
          (label ? " " + label : "")
        );
      })
      .join(" · ");
  }

  return (
    <section className="page-stack">
      <header className="page-heading heading-actions">
        <div>
          <h1>{initial.title}</h1>
          <p>
            {t("training." + initial.status)} ·{" "}
            {t("training.actualSets", { count: total })}
          </p>
        </div>
        <Link
          to={coaching ? "/my-trainees/" + coaching : "/workouts"}
          className="button button-outline"
        >
          {t(coaching ? "coaching.traineeOverview" : "training.workouts")}
        </Link>
      </header>
      <div className="panel form-stack">
        <div className="form-grid">
          <Field
            label={t("training.workoutName")}
            value={draft.title}
            onChange={(event) => update({ title: event.target.value })}
            maxLength={120}
            required
          />
          <Field
            type="date"
            label={t("training.workoutDate")}
            value={draft.workout_day}
            onChange={(event) => update({ workout_day: event.target.value })}
            required
          />
        </div>
        <Field
          label={t("nutrition.notes")}
          value={draft.notes ?? ""}
          onChange={(event) => update({ notes: event.target.value })}
          maxLength={1000}
        />
      </div>
      {initial.status === "active" && (
        <RestTimer key={timer.key} initial={timer.value} />
      )}
      {draft.actual.map((entry) => {
        const plan = initial.prescription.find((item) => item.id === entry.id);
        return (
          <article className="panel form-stack" key={entry.id}>
            <div className="heading-actions">
              <div>
                <h2>{exerciseName(entry, i18n.language)}</h2>
                {plan?.notes && (
                  <p className="muted">
                    {t("training.prescribed")} · {plan.notes}
                  </p>
                )}
              </div>
              <div className="actions">
                {initial.status === "active" && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      setTimer({
                        value: entry.rest_seconds,
                        key: timer.key + 1,
                      })
                    }
                  >
                    {t("training.timerReset")}
                  </Button>
                )}
                {!plan && (
                  <Button
                    variant="ghost"
                    onClick={() =>
                      update({
                        actual: draft.actual.filter(
                          (item) => item.id !== entry.id,
                        ),
                      })
                    }
                  >
                    {t("training.removeExercise")}
                  </Button>
                )}
              </div>
            </div>
            <Field
              label={t("nutrition.notes")}
              maxLength={500}
              value={entry.notes ?? ""}
              onChange={(event) =>
                replaceExercise(entry.id, { notes: event.target.value })
              }
            />
            {entry.sets.map((set, index) => {
              const target = plan?.sets[index];
              return (
                <fieldset
                  className={"planner-set workout-set " + set.status}
                  key={index}
                >
                  <legend>
                    {t("training.setNumber", { number: index + 1 })}
                  </legend>
                  {target && (
                    <p className="muted">
                      {t("training.prescribed")} · {describe(target) || "—"}
                    </p>
                  )}
                  <p>{t("training.actual")}</p>
                  <MeasurementInputs
                    fields={entry.fields}
                    values={set.actual}
                    imperial={imperial}
                    onUpdate={(actual) => replaceSet(entry, index, { actual })}
                  />
                  <div className="form-grid">
                    <Select
                      label={t("nutrition.status")}
                      value={set.status}
                      onChange={(event) =>
                        replaceSet(entry, index, {
                          status: event.target.value as SetOutcome["status"],
                        })
                      }
                    >
                      {(["pending", "completed", "skipped"] as const).map(
                        (value) => (
                          <option key={value} value={value}>
                            {t("training." + value)}
                          </option>
                        ),
                      )}
                    </Select>
                    <Field
                      label={t("nutrition.notes")}
                      maxLength={300}
                      value={set.notes ?? ""}
                      onChange={(event) =>
                        replaceSet(entry, index, { notes: event.target.value })
                      }
                    />
                  </div>
                  <div className="actions">
                    {set.status !== "completed" && (
                      <Button
                        variant="outline"
                        onClick={() =>
                          replaceSet(entry, index, { status: "completed" })
                        }
                      >
                        {t("training.completeSet")}
                      </Button>
                    )}
                    {!target && index === entry.sets.length - 1 && (
                      <Button
                        variant="ghost"
                        onClick={() =>
                          replaceExercise(entry.id, {
                            sets: entry.sets.slice(0, -1),
                          })
                        }
                      >
                        {t("training.removeSet")}
                      </Button>
                    )}
                  </div>
                </fieldset>
              );
            })}
            <div>
              <Button
                variant="outline"
                disabled={entry.sets.length >= 40}
                onClick={() =>
                  replaceExercise(entry.id, {
                    sets: [...entry.sets, { status: "pending", actual: {} }],
                  })
                }
              >
                {t("training.addSet")}
              </Button>
            </div>
          </article>
        );
      })}
      {picking && (
        <div className="panel">
          <ExercisePicker
            owner={id}
            onPick={(exercise) => {
              update({
                actual: [
                  ...draft.actual,
                  {
                    ...exercise,
                    id: crypto.randomUUID(),
                    exercise_id: exercise.id,
                    sets: [{ status: "pending", actual: {} }],
                  },
                ],
              });
              setPicking(false);
            }}
          />
        </div>
      )}
      {!picking && (
        <div>
          <Button
            variant="outline"
            disabled={draft.actual.length >= 60}
            onClick={() => setPicking(true)}
          >
            <Plus size={19} aria-hidden="true" />
            {t("training.addExercise")}
          </Button>
        </div>
      )}
      {isError && (
        <Notice tone="error">
          {t(conflict ? "training.stale" : "common.error")}
        </Notice>
      )}
      {mutation.isSuccess && !dirty && <Notice>{t("common.saved")}</Notice>}
      <div className="actions">
        {conflict ? (
          <Button variant="outline" onClick={reload}>
            {t("common.retry")}
          </Button>
        ) : (
          <Button
            variant={initial.status === "active" ? "outline" : "primary"}
            disabled={!valid || !dirty || isPending}
            onClick={() =>
              mutate({ snapshot: draft, edit: edits, finish: false })
            }
          >
            {t(isPending ? "common.saving" : "common.save")}
          </Button>
        )}
        {initial.status === "active" && (
          <Button
            disabled={!valid || isPending || conflict}
            onClick={() =>
              mutate({ snapshot: draft, edit: edits, finish: true })
            }
          >
            {t("training.finish")}
          </Button>
        )}
      </div>
    </section>
  );
}

export function WorkoutPage({
  profile,
  coaching,
}: {
  profile: Profile;
  coaching?: string;
}) {
  const { id = "" } = useParams();
  const { t } = useTranslation();
  const [reloads, setReloads] = useState(0);
  const query = useQuery({
    queryKey: ["workout", profile.user_id, id],
    queryFn: () => workout(id, profile.user_id),
  });
  if (query.isPending) return <Spinner />;
  if (query.isError || !query.data)
    return (
      <div className="form-stack">
        <Notice tone="error">{t("common.error")}</Notice>
        <div className="actions">
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("common.retry")}
          </Button>
          <Link to="/workouts" className="text-link">
            {t("training.workouts")}
          </Link>
        </div>
      </div>
    );
  if (coaching && query.data.status !== "completed")
    return <Notice tone="error">{t("coaching.unavailable")}</Notice>;
  return (
    <WorkoutLog
      key={id + ":" + reloads}
      initial={query.data}
      profile={profile}
      coaching={coaching}
      reload={() => {
        void query.refetch().then(({ isSuccess }) => {
          if (isSuccess) setReloads(reloads + 1);
        });
      }}
    />
  );
}
