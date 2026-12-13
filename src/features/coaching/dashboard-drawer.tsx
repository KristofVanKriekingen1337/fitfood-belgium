import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { Button, Field, Notice, Select, Spinner } from "@/shared/ui";
import { exerciseRecords } from "@/features/training/api";
import { ExercisePicker } from "@/features/training/exercise-picker";
import { FeedbackError } from "./coaching-info";
import {
  catalog,
  dashboardSchema,
  fields,
  groups,
  methods,
  metricKey,
  newSlot,
  template,
  type Config,
  type Settings,
  type Slot,
  type Snapshot,
} from "./dashboard-model";
import { useCards, useItems, settings, preferences } from "./dashboard-api";
import { TraineeCard } from "./trainee-card";
import { TraineePage } from "./trainee-page";

type Props = {
  actor: string;
  row?: { id: string; display_name: string };
  data?: Snapshot;
  close: () => void;
};
export function DashboardDrawer(props: Props) {
  const { t } = useTranslation();
  const { actor, row, data, close } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState("prefs");
  const presets = useQuery({
    queryKey: ["dashboard-presets", actor],
    queryFn: () => settings(),
    gcTime: 0,
  });
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      className="td-drawer"
      aria-labelledby="td-title"
    >
      <div className="heading-actions">
        <h2 id="td-title">{row?.display_name ?? t("coaching.dash.presets")}</h2>
        <Button variant="ghost" aria-label={t("common.close")} onClick={close}>
          <X />
        </Button>
      </div>
      {row && (
        <div className="actions td-sections">
          {[
            "prefs",
            "training",
            "nutrition",
            "goalsHabits",
            "notes",
            "connection",
          ].map((k) => (
            <Button
              variant="outline"
              aria-pressed={tab === k}
              key={k}
              onClick={() => setTab(k)}
            >
              {t(k === "notes" ? "coaching.notes" : "coaching.dash." + k)}
            </Button>
          ))}
        </div>
      )}
      <div hidden={tab !== "prefs"}>
        {presets.isPending ? (
          <Spinner />
        ) : presets.isError ? (
          <FeedbackError retry={() => void presets.refetch()} />
        ) : row && !data ? (
          <FeedbackError />
        ) : (
          <Preferences
            {...props}
            initial={presets.data ?? { preferred: "general", items: [] }}
          />
        )}
      </div>
      {row && tab !== "prefs" && (
        <TraineePage
          key={tab}
          actor={actor}
          embedded={{ id: row.id, tab, close }}
        />
      )}
    </dialog>
  );
}

function Preferences({
  actor,
  row,
  data,
  initial,
  close,
}: Props & { initial: Settings }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [saved, setSaved] = useState(initial);
  const presets = [
    ...Object.keys(catalog).map((id) => ({
      id,
      name: t("coaching.dash." + id),
      config: saved.items.find((p) => p.id === id)?.config ?? template(id),
    })),
    ...saved.items.filter((p) => !Object.hasOwn(catalog, p.id)),
  ];
  const preferred =
    presets.find((p) => p.id === saved.preferred) ?? presets[0]!;
  const [preset, setPreset] = useState(preferred.id);
  const [name, setName] = useState(preferred.name);
  const [makeDefault, setDefault] = useState(true);
  const [draft, setDraft] = useState(data?.config ?? preferred.config);
  const [preview, setPreview] = useState(draft);
  const valid = dashboardSchema.safeParse(draft).success;
  useEffect(() => {
    const timer = setTimeout(() => setPreview(draft), 300);
    return () => clearTimeout(timer);
  }, [draft]);
  const sample = useCards(actor, row ? [row.id] : [], preview);
  const items = useItems(actor, row?.id ?? "");
  const mutation = useMutation({
    mutationFn: async (next: Settings | null) => {
      if (row) await preferences(row.id, draft);
      else if (next) await settings(next);
      return next;
    },
    onSuccess: async (next) => {
      if (next) setSaved(next);
      await client.invalidateQueries({
        queryKey: [row ? "trainee-cards" : "dashboard-presets", actor],
      });
      if (row) close();
    },
  });
  function select(id: string) {
    const chosen = presets.find((p) => p.id === id);
    setPreset(id);
    setDefault(id === saved.preferred);
    setName(chosen?.name ?? "");
    if (!row) setDraft(chosen?.config ?? template("general"));
    mutation.reset();
  }
  function savePreset(remove = false) {
    const id = preset || crypto.randomUUID();
    const rest = saved.items.filter((p) => p.id !== id);
    const next = remove
      ? rest
      : [...rest, { id, name: name.trim(), config: draft }];
    const fallback = saved.preferred === id ? "general" : saved.preferred;
    mutation.mutate(
      { items: next, preferred: !remove && makeDefault ? id : fallback },
      {
        onSuccess: () => {
          if (remove) select("general");
          else setPreset(id);
        },
      },
    );
  }
  function patch(changes: Partial<Config>) {
    setDraft({ ...draft, ...changes });
    mutation.reset();
  }
  return (
    <div className="form-stack">
      <div className="td-line">
        <Select
          label={t("coaching.dash.preset")}
          value={preset}
          onChange={(e) => select(e.target.value)}
        >
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.id === saved.preferred ? " ✓" : ""}
            </option>
          ))}
          {!row && <option value="">{t("coaching.dash.customPreset")}</option>}
        </Select>
        {row ? (
          <Button
            variant="outline"
            onClick={() =>
              patch({
                ...presets.find((p) => p.id === preset)!.config,
                primary: draft.primary,
              })
            }
          >
            {t("coaching.dash.apply")}
          </Button>
        ) : (
          !Object.hasOwn(catalog, preset) && (
            <Field
              label={t("coaching.dash.name")}
              value={name}
              maxLength={70}
              onChange={(e) => setName(e.target.value)}
            />
          )
        )}
      </div>
      {!row && (
        <label>
          <input
            type="checkbox"
            checked={makeDefault}
            onChange={(e) => setDefault(e.target.checked)}
          />{" "}
          {t("coaching.dash.preferred")}
        </label>
      )}
      <Select
        label={t("reporting.period")}
        value={draft.period}
        onChange={(e) => patch({ period: e.target.value as Config["period"] })}
      >
        {["7", "14", "30", "90", "all", "custom"].map((p) => (
          <option value={p} key={p}>
            {p === "all"
              ? t("coaching.dash.all")
              : p === "custom"
                ? t("reporting.custom")
                : t("coaching.dash.days", { count: Number(p) })}
          </option>
        ))}
      </Select>
      {draft.period === "custom" && (
        <div className="td-line">
          {(["from", "to"] as const).map((key) => (
            <Field
              type="date"
              label={t("reporting." + key)}
              key={key}
              value={draft[key] ?? ""}
              onChange={(e) => patch({ [key]: e.target.value })}
            />
          ))}
        </div>
      )}
      {draft.slots.map((slot, i) => (
        <SlotEditor
          key={i}
          index={i}
          slot={slot}
          scope={
            row
              ? ["coaching-data", actor, row.id]
              : ["dashboard-presets", actor]
          }
          subject={data?.subject ?? actor}
          items={row ? (items.data ?? { goals: [], habits: [] }) : undefined}
          update={(value) =>
            patch({ slots: draft.slots.map((s, n) => (i === n ? value : s)) })
          }
        />
      ))}
      {items.isError && <FeedbackError retry={() => void items.refetch()} />}
      {row && (
        <Select
          label={t("coaching.dash.primary")}
          value={draft.primary ?? ""}
          onChange={(e) => patch({ primary: e.target.value })}
        >
          <option value="">{t("common.none")}</option>
          {items.data?.goals
            .filter((g) => !g.archived || g.id === draft.primary)
            .map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
        </Select>
      )}
      <p className="muted">{t("coaching.dash.help")}</p>
      {!valid && <Notice>{t("coaching.dash.invalid")}</Notice>}
      {row && valid && (
        <>
          <h3>{t("coaching.dash.preview")}</h3>
          {sample.isError ? (
            <FeedbackError retry={() => void sample.refetch()} />
          ) : sample.data?.[0] ? (
            <TraineeCard preview row={row} data={sample.data[0]} />
          ) : (
            <Spinner />
          )}
        </>
      )}
      {mutation.isError && <FeedbackError />}
      {mutation.isSuccess && <Notice>{t("coaching.dash.saved")}</Notice>}
      <div className="actions td-save">
        <Button
          disabled={!valid || mutation.isPending || (!row && !name.trim())}
          onClick={() => (row ? mutation.mutate(null) : savePreset())}
        >
          {t("common.save")}
        </Button>
        {row ? (
          <Button
            variant="outline"
            onClick={() => {
              setPreset(preferred.id);
              setDraft(preferred.config);
            }}
          >
            {t("coaching.dash.reset")}
          </Button>
        ) : (
          preset &&
          !Object.hasOwn(catalog, preset) && (
            <Button
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => savePreset(true)}
            >
              {t("common.delete")}
            </Button>
          )
        )}
      </div>
    </div>
  );
}
function SlotEditor({
  scope,
  slot,
  index,
  subject,
  items,
  update,
}: {
  scope: string[];
  slot: Slot;
  index: number;
  subject: string;
  items?: {
    goals: { name: string; id: string; target?: number | null }[];
    habits: { name: string; id: string }[];
  };
  update: (slot: Slot) => void;
}) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const record = useQuery({
    queryKey: [...scope, "metric-exercise", slot.ref],
    enabled: slot.key === "exercise" && !!slot.ref,
    queryFn: () => exerciseRecords(subject, [slot.ref!]),
    gcTime: 0,
  });
  const available =
    record.data?.[0]?.fields.filter((f) => fields.includes(f)) ?? [];
  const specific = ["habit", "streak", "longest", "goal"];
  const options =
    slot.key === "goal" ? items?.goals.filter((g) => g.target) : items?.habits;
  const calculations = methods(slot.key, slot.field);
  return (
    <div className="td-slot">
      <div className="td-line">
        <Select
          label={t("reporting.metric") + " " + (index + 1)}
          value={slot.key}
          onChange={(e) => {
            setPicking(false);
            setUnsupported(false);
            update(newSlot(e.target.value));
          }}
        >
          {Object.entries(groups).map(([group, keys]) => (
            <optgroup
              key={group}
              label={t(
                "coaching.dash." + (group === "habits" ? "daily" : group),
              )}
            >
              {keys
                .filter((k) => items || !specific.includes(k))
                .map((k) => (
                  <option value={k} key={k}>
                    {t(metricKey(k))}
                  </option>
                ))}
            </optgroup>
          ))}
        </Select>
        {calculations.length > 1 && (
          <Select
            label={t("coaching.dash.calc") + " " + (index + 1)}
            value={slot.calc}
            onChange={(e) => update({ ...slot, calc: e.target.value })}
          >
            {calculations.map((k) => (
              <option key={k} value={k}>
                {t("coaching.dash." + k)}
              </option>
            ))}
          </Select>
        )}
      </div>
      {specific.includes(slot.key) && (
        <Select
          label={t(metricKey(slot.key))}
          value={slot.ref ?? ""}
          onChange={(e) =>
            update({
              ...slot,
              ref: e.target.value,
              label: options?.find((o) => o.id === e.target.value)?.name,
            })
          }
        >
          <option value="">{t("common.none")}</option>
          {options?.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </Select>
      )}
      {slot.key === "exercise" && (
        <>
          <div className="td-line">
            <Button
              variant="outline"
              aria-expanded={picking}
              onClick={() => setPicking(!picking)}
            >
              {record.data?.[0]?.name_en ??
                slot.label ??
                t("training.selectExercise")}
            </Button>
            {record.isSuccess && !available.some((f) => f === slot.field) && (
              <Notice>{t("coaching.dash.chooseExercise")}</Notice>
            )}{" "}
            {!!available.length && (
              <Select
                label={t("training.fields")}
                value={slot.field}
                onChange={(e) =>
                  update({
                    ...slot,
                    field: e.target.value,
                    allowed: available,
                    calc: "best",
                  })
                }
              >
                {available.map((f) => (
                  <option value={f} key={f}>
                    {t("training." + f)}
                  </option>
                ))}
              </Select>
            )}
          </div>
          {unsupported && <Notice>{t("coaching.dash.chooseExercise")}</Notice>}
          {picking && (
            <ExercisePicker
              queryScope={scope}
              owner={subject}
              onPick={(ex) => {
                const allowed = ex.fields.filter((f) => fields.includes(f));
                if (!allowed.length || (!items && ex.owner_id)) {
                  setUnsupported(true);
                  return;
                }
                const field =
                  allowed.find((f) => f === slot.field) ?? allowed[0]!;
                setUnsupported(false);
                setPicking(false);
                update({
                  ...slot,
                  field,
                  ref: ex.id,
                  label: ex.name_en,
                  allowed,
                  calc: methods("exercise", field).includes(slot.calc)
                    ? slot.calc
                    : "best",
                });
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
