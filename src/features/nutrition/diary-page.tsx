import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Plus,
  Search,
  Target,
  Utensils,
} from "lucide-react";
import { useRef, useState } from "react";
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
import { DiaryAmount } from "./diary-amount";
import type { AppearanceTheme } from "@/shared/appearance-theme";
import {
  FancyDiaryEntryNutrition,
  FancyDiaryNutrition,
  FancyDiaryTargetList,
} from "./fancy-diary-nutrition";
import { localDay, moveDay, summarize } from "./model";
import type { DiaryDraft, DiaryEntry } from "./model";
import { TargetsPanel } from "./targets-panel";
import { WaterPanel } from "./water-panel";
import "./fancy-diary.css";

function focusEditor(heading: HTMLHeadingElement | null) {
  heading?.focus();
}

export function DiaryPage({
  profile,
  theme,
}: {
  profile: Profile;
  theme: AppearanceTheme;
}) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const fancy = theme === "fancy";
  const owner = profile.user_id;
  const today = localDay(profile.timezone);
  const [search, setSearch] = useSearchParams();
  const requested = search.get("date") ?? "";
  const day =
    /^\d{4}-\d{2}-\d{2}$/.test(requested) &&
    !Number.isNaN(Date.parse(requested))
      ? requested
      : today;
  const [editor, setEditor] = useState<DiaryEntry | DiaryDraft["origin"]>();
  const editorTrigger = useRef<HTMLButtonElement>(null);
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

  function openEditor(
    next: NonNullable<typeof editor>,
    trigger: HTMLButtonElement,
  ) {
    editorTrigger.current = trigger;
    setEditor(next);
  }

  const dateNavigation = (
    <div className={fancy ? "fancy-date" : "panel heading-actions"}>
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
  );
  const tags = (
    <DiaryDayTags
      key={"day-tags-" + day}
      owner={owner}
      day={day}
      fancy={fancy}
    />
  );
  const editForm = editor && (
    <DiaryEditor
      key={typeof editor === "string" ? editor + "-" + day : editor.id}
      existing={typeof editor === "string" ? undefined : editor}
      initialOrigin={typeof editor === "string" ? editor : undefined}
      headingRef={fancy ? focusEditor : undefined}
      id={owner}
      day={day}
      today={today}
      zone={profile.timezone}
      onSaved={refresh}
      onClose={() => {
        setEditor(undefined);
        if (fancy) editorTrigger.current?.focus();
      }}
    />
  );
  const targetEditor = targetsOpen && (
    <TargetsPanel
      id={owner}
      today={today}
      day={day}
      current={targets.data?.targets}
      onClose={() => setTargetsOpen(false)}
    />
  );
  const nutrition = (
    <section
      className={fancy ? "panel form-stack fancy-targets" : "page-stack gap-3"}
    >
      <div className="heading-actions">
        <h2>
          {fancy && (
            <Target className="inline-icon" size={21} aria-hidden="true" />
          )}
          {t(fancy ? "nutrition.dailyTargets" : "nutrition.totals")}
        </h2>
        <Button
          variant="outline"
          aria-expanded={targetsOpen}
          onClick={() => setTargetsOpen(!targetsOpen)}
        >
          {t("nutrition.manageTargets")}
        </Button>
      </div>
      {!fancy && targetEditor}
      {fancy && targets.isPending && <Spinner />}
      {targets.isError && (
        <>
          <Notice tone="error">{t("common.error")}</Notice>
          {fancy && (
            <Button variant="outline" onClick={() => void targets.refetch()}>
              {t("common.retry")}
            </Button>
          )}
        </>
      )}
      {targets.isSuccess && !targets.data && (
        <p className="muted">{t("nutrition.targetEmpty")}</p>
      )}
      {fancy ? (
        targets.data && (
          <FancyDiaryTargetList
            targets={targets.data.targets}
            number={number}
          />
        )
      ) : (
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
      )}
    </section>
  );
  const log = (
    <section
      className={fancy ? "panel form-stack fancy-log" : "panel form-stack"}
    >
      <div className="heading-actions">
        <h2>
          {fancy && (
            <Utensils className="inline-icon" size={20} aria-hidden="true" />
          )}
          {t("nutrition.logBook")}
        </h2>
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
      {diary.data?.map((row) => (
        <article className="heading-actions small-record" key={row.id}>
          {fancy && (
            <span className="fancy-icon fancy-entry-icon">
              <Utensils size={18} aria-hidden="true" />
            </span>
          )}
          <div className={fancy ? "fancy-entry-details" : undefined}>
            <h3>{row.title}</h3>
            <p className="muted">
              {row.logged_time.slice(0, 5)} · <DiaryAmount entry={row} /> ·{" "}
              {t("nutrition." + row.status)}
              {row.category && " · " + row.category}
            </p>
            {row.notes && <p>{row.notes}</p>}
          </div>
          {fancy && <FancyDiaryEntryNutrition entry={row} number={number} />}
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
              <Button
                variant="ghost"
                onClick={(event) => openEditor(row, event.currentTarget)}
              >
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
      ))}
    </section>
  );
  const hydration = (
    <>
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
          fancy={fancy}
        />
      )}
    </>
  );

  return (
    <div
      className={
        fancy ? "page-stack fancy-workspace diary-fancy" : "page-stack"
      }
    >
      <header className="page-heading heading-actions">
        <div className={fancy ? "fancy-title" : undefined}>
          {fancy && (
            <span>
              <Utensils size={25} aria-hidden="true" />
            </span>
          )}
          <div>
            <h1>{t("nutrition.title")}</h1>
            <p>{t("nutrition.subtitle")}</p>
          </div>
        </div>
        {fancy ? (
          dateNavigation
        ) : (
          <Button onClick={(event) => openEditor("food", event.currentTarget)}>
            <Plus size={19} aria-hidden="true" />
            {t("nutrition.add")}
          </Button>
        )}
      </header>
      {fancy ? (
        <div className="fancy-workspace-grid">
          <div className="fancy-column">
            <FancyDiaryNutrition
              totals={totals}
              targets={targets.data?.targets}
              number={number}
            />
            <section className="panel form-stack fancy-logging">
              <h2>{t("nutrition.logYourFood")}</h2>
              <div className="actions">
                <Button
                  onClick={(event) => openEditor("food", event.currentTarget)}
                >
                  <Search size={18} aria-hidden="true" />
                  {t("nutrition.searchDiaryFood")}
                </Button>
                <Button
                  variant="outline"
                  onClick={(event) => openEditor("custom", event.currentTarget)}
                >
                  <ClipboardList size={18} aria-hidden="true" />
                  {t("nutrition.addCustom")}
                </Button>
                <Button
                  variant="outline"
                  onClick={(event) => openEditor("meal", event.currentTarget)}
                >
                  <ChefHat size={18} aria-hidden="true" />
                  {t("nutrition.addMeal")}
                </Button>
              </div>
              {editForm}
            </section>
            {log}
          </div>
          <div className="fancy-column">
            {nutrition}
            {targetEditor}
            {hydration}
            {tags}
          </div>
        </div>
      ) : (
        <>
          {dateNavigation}
          {tags}
          {editForm}
          {nutrition}
          {log}
          {hydration}
        </>
      )}
    </div>
  );
}
