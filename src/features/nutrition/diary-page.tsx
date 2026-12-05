import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import type { Profile } from "@/features/account/api";
import { nutrientKeys } from "@/features/food/model";
import { Button, Field, Notice, Spinner } from "@/shared/ui";
import {
  copyDiary,
  effectiveTargets,
  entries,
  removeEntry,
  waterEntries,
} from "./api";
import { DiaryEditor } from "./diary-editor";
import { DiaryDayTags } from "./diary-day-tags";
import { foodMeasurement, localDay, moveDay, summarize } from "./model";
import type { DiaryEntry } from "./model";
import { TargetsPanel } from "./targets-panel";
import { WaterPanel } from "./water-panel";

export function DiaryPage({ profile }: { profile: Profile }) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const owner = profile.user_id;
  const today = localDay(profile.timezone);
  const [search, setSearch] = useSearchParams();
  const requested = search.get("date") ?? "";
  const day =
    /^\d{4}-\d{2}-\d{2}$/.test(requested) &&
    !Number.isNaN(Date.parse(requested))
      ? requested
      : today;
  const [editor, setEditor] = useState<DiaryEntry | "new">();
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [copy, setCopy] = useState<DiaryEntry | "day">();
  const [deleteId, setDeleteId] = useState("");
  const diary = useQuery({
    queryKey: ["diary", owner, day],
    queryFn: () => entries(owner, day),
  });
  const water = useQuery({
    queryKey: ["water", owner, day],
    queryFn: () => waterEntries(owner, day),
  });
  const targets = useQuery({
    queryKey: ["targets", owner, day],
    queryFn: () => effectiveTargets(owner, day),
  });
  const refresh = () =>
    client.invalidateQueries({ queryKey: ["diary", owner] });
  const deletion = useMutation({
    mutationFn: (id: string) => removeEntry(id),
    onSuccess: async () => {
      setDeleteId("");
      await refresh();
    },
  });
  const copying = useMutation({
    mutationFn: ({
      destination,
      item,
    }: {
      destination: string;
      item: DiaryEntry | "day";
    }) => copyDiary(day, destination, item === "day" ? undefined : item.id),
    onSuccess: async () => {
      setCopy(undefined);
      await refresh();
    },
  });
  const totals = summarize(diary.data ?? []);
  const number = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 2,
  }).format;
  const formatDay = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(day + "T12:00:00Z"));

  function changeDay(next: string) {
    if (!next) return;
    setEditor(undefined);
    setCopy(undefined);
    setDeleteId("");
    copying.reset();
    setSearch(next === today ? {} : { date: next });
  }

  return (
    <div className="page-stack">
      <header className="page-heading heading-actions">
        <div>
          <h1>{t("nutrition.title")}</h1>
          <p>{t("nutrition.subtitle")}</p>
        </div>
        <Button onClick={() => setEditor("new")}>
          <Plus size={19} aria-hidden="true" />
          {t("nutrition.add")}
        </Button>
      </header>
      <div className="panel heading-actions">
        <div className="actions">
          <Button
            className="icon-button"
            variant="outline"
            aria-label={t("common.previous")}
            onClick={() => changeDay(moveDay(day, -1))}
          >
            <ChevronLeft size={18} />
          </Button>
          <Field
            type="date"
            label={t("nutrition.day")}
            value={day}
            onChange={(event) => changeDay(event.target.value)}
          />
          <Button
            className="icon-button"
            variant="outline"
            aria-label={t("common.next")}
            onClick={() => changeDay(moveDay(day, 1))}
          >
            <ChevronRight size={18} />
          </Button>
          <Button variant="ghost" onClick={() => changeDay(today)}>
            {t("common.today")}
          </Button>
        </div>
        <p className="muted">
          <CalendarDays className="inline-icon" size={17} aria-hidden="true" />
          {formatDay}
        </p>
      </div>
      <DiaryDayTags key={"day-tags-" + day} owner={owner} day={day} />
      {editor && (
        <DiaryEditor
          key={editor === "new" ? "new-" + day : editor.id}
          existing={editor === "new" ? undefined : editor}
          id={owner}
          day={day}
          today={today}
          zone={profile.timezone}
          onSaved={refresh}
          onClose={() => setEditor(undefined)}
        />
      )}
      <section className="page-stack gap-3">
        <div className="heading-actions">
          <h2>{t("nutrition.totals")}</h2>
          <Button
            variant="outline"
            aria-expanded={targetsOpen}
            onClick={() => setTargetsOpen(!targetsOpen)}
          >
            {t("nutrition.manageTargets")}
          </Button>
        </div>
        {targetsOpen && (
          <TargetsPanel
            id={owner}
            today={today}
            day={day}
            current={targets.data?.targets}
            onClose={() => setTargetsOpen(false)}
          />
        )}
        {targets.isError && <Notice tone="error">{t("common.error")}</Notice>}
        {targets.isSuccess && !targets.data && (
          <p className="muted">{t("nutrition.targetEmpty")}</p>
        )}
        <div className="stats-grid nutrition-stats">
          {nutrientKeys.map((key) => {
            const { value, partial } = totals[key];
            const target = targets.data?.targets[key];
            const unit = key === "kcal" ? "kcal" : "g";
            return (
              <div className="panel stat" key={key}>
                <h3>{t("food." + key)}</h3>
                <p>
                  {value === null ? "—" : number(value)} <small>{unit}</small>
                </p>
                {target != null && (
                  <small>
                    {t("nutrition.targetValue", {
                      value: number(target) + " " + unit,
                    })}
                  </small>
                )}
                {partial && <small>{t("nutrition.partial")}</small>}
              </div>
            );
          })}
        </div>
      </section>
      <section className="panel form-stack">
        <div className="heading-actions">
          <h2>{t("nutrition.logBook")}</h2>
          <Button
            variant="outline"
            disabled={!diary.data?.length}
            onClick={() => setCopy("day")}
          >
            {t("nutrition.copyDay")}
          </Button>
        </div>
        {copy && (
          <form
            className="search-bar"
            onSubmit={(event) => {
              event.preventDefault();
              const destination = String(
                new FormData(event.currentTarget).get("destination") ?? "",
              );
              if (destination) copying.mutate({ destination, item: copy });
            }}
          >
            <Field
              type="date"
              name="destination"
              label={t("nutrition.destination")}
              defaultValue={moveDay(day, 1)}
              required
            />
            <Button type="submit" disabled={copying.isPending}>
              {t(copy === "day" ? "nutrition.copyDay" : "nutrition.copy")}
            </Button>
            <Button variant="ghost" onClick={() => setCopy(undefined)}>
              {t("common.cancel")}
            </Button>
          </form>
        )}
        {copying.isSuccess && !copy && (
          <Notice>
            {t("nutrition.copySuccess", { count: copying.data ?? 0 })}
          </Notice>
        )}
        {(copying.isError || deletion.isError || diary.isError) && (
          <Notice tone="error">{t("common.error")}</Notice>
        )}
        {diary.isPending && <Spinner />}
        {diary.isError && (
          <div>
            <Button variant="outline" onClick={() => void diary.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        )}
        {diary.isSuccess && diary.data.length === 0 && (
          <p className="muted">{t("nutrition.noEntry")}</p>
        )}
        {diary.data?.map((row) => {
          const measurement = foodMeasurement(row);
          const amount =
            measurement?.size === undefined
              ? undefined
              : `${number(row.quantity * measurement.size)} ${measurement.basis}`;
          return (
            <article className="heading-actions small-record" key={row.id}>
              <div>
                <h3>{row.title}</h3>
                <p className="muted">
                  {row.logged_time.slice(0, 5)} · {number(row.quantity)}{" "}
                  {row.unit === "portion" ? t("nutrition.portion") : row.unit}
                  {amount && " (" + amount + ")"} ·{" "}
                  {t("nutrition." + row.status)}
                  {row.category && " · " + row.category}
                </p>
                {row.notes && <p>{row.notes}</p>}
              </div>
              {deleteId === row.id ? (
                <div className="actions">
                  <p>{t("nutrition.remove")}</p>
                  <Button
                    variant="outline"
                    disabled={deletion.isPending}
                    onClick={() => deletion.mutate(row.id)}
                  >
                    {t("common.delete")}
                  </Button>
                  <Button variant="ghost" onClick={() => setDeleteId("")}>
                    {t("common.cancel")}
                  </Button>
                </div>
              ) : (
                <div className="actions">
                  <Button variant="ghost" onClick={() => setEditor(row)}>
                    {t("common.edit")}
                  </Button>
                  <Button variant="ghost" onClick={() => setCopy(row)}>
                    {t("nutrition.copy")}
                  </Button>
                  <Button variant="ghost" onClick={() => setDeleteId(row.id)}>
                    {t("common.delete")}
                  </Button>
                </div>
              )}
            </article>
          );
        })}
      </section>
      {water.isPending && <Spinner />}
      {water.isError && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void water.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {water.data && (
        <WaterPanel
          key={day}
          owner={owner}
          day={day}
          entries={water.data}
          target={targets.data?.targets.water}
        />
      )}
    </div>
  );
}
