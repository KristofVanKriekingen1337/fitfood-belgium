import { ProgramEditor } from "@/features/training/program-editor";
import type { Program } from "@/features/training/model";
import { useCards, manage } from "./dashboard-api";
import { AssignedItems } from "./assigned-items";
import { Identity, Metrics } from "./trainee-card";
import { SharedClips } from "./coach-workspace";
import "./trainees.css";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { z } from "zod";
import { effectiveTargets, entries } from "@/features/nutrition/api";
import { DiaryAmount } from "@/features/nutrition/diary-amount";
import { localDay } from "@/features/nutrition/model";
import { TargetsPanel } from "@/features/nutrition/targets-panel";
import { programs, workouts } from "@/features/training/api";
import { completedSets } from "@/features/training/model";
import { Button, Field, Notice, Select, Spinner } from "@/shared/ui";
import { assignProgram, changeCoaching, coachingProfile } from "./api";
import { FeedbackError, SharedCoachingInfo } from "./coaching-info";
import { PrivateNotes } from "./private-notes";
import { TraineeNavigation } from "./trainee-navigation";
import { Conversation } from "./conversation";
import { VideoFeedback } from "./video-feedback";

export function TraineePage({
  actor,
  embedded,
}: {
  actor: string;
  embedded?: { id: string; tab: string; close: () => void };
}) {
  const { t } = useTranslation();
  const params = useParams();
  const id = embedded?.id ?? params.id ?? "";
  const navigate = useNavigate();
  const client = useQueryClient();
  const member = useQuery({
    queryKey: ["coaching-member", actor, id],
    queryFn: () => coachingProfile(id),
    refetchOnMount: "always",
    refetchInterval: 30000,
  });
  const ready = member.isFetchedAfterMount;
  const subject = ready && member.isSuccess ? member.data?.user_id : undefined;
  const today = localDay(member.data?.timezone ?? "Europe/Brussels");
  const [search, setSearch] = useSearchParams();
  const requestedTab =
    embedded?.tab ??
    search.get("tab") ??
    (search.has("date") ? "nutrition" : "overview");
  const tab = search.has("video") ? "videos" : requestedTab;
  const overview = tab === "overview";
  const detailed = tab === "training" || tab === "nutrition" || overview;
  const cards = useCards(actor, subject && overview ? [id] : []);
  const [editor, setEditor] = useState<Program | "new">();
  const [remove, setRemove] = useState("");
  const archive = useMutation({
    mutationFn: (program: string) =>
      manage(id, "removeProgram", { id: program }),
    onSuccess: async () => {
      setRemove("");
      await refresh();
    },
  });
  const pickedDay = z.iso.date().safeParse(search.get("date"));
  const day = pickedDay.success ? pickedDay.data : today;
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [assignment, setAssignment] = useState("");
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [offset, setOffset] = useState(0);
  const [source, setSource] = useState(0);
  const page = overview ? 0 : offset;
  const data = useQuery({
    queryKey: ["coaching-data", actor, id, subject, day, tab, page],
    gcTime: 0,
    queryFn: async () => {
      if (!subject) return null;
      const [food, sessions, targets, assigned] = await Promise.all([
        tab === "nutrition" ? entries(subject, day) : [],
        tab !== "nutrition" ? workouts(subject) : [],
        tab === "nutrition" ? effectiveTargets(subject, day) : null,
        tab !== "nutrition" ? programs(subject, false, page, actor) : [],
      ]);
      return { food, sessions, targets, assigned };
    },
    enabled: Boolean(subject) && detailed,
  });
  useEffect(() => {
    if (ready && !subject) {
      client.removeQueries({ queryKey: ["coaching-data", actor, id] });
      client.removeQueries({ queryKey: ["shared-coaching-info", actor, id] });
      client.removeQueries({ queryKey: ["coaching-videos", actor, id] });
    }
  }, [ready, actor, client, id, subject]);
  const refresh = () =>
    client.invalidateQueries({ queryKey: ["coaching-data", actor, id] });
  const library = useQuery({
    queryKey: ["programs", actor, "coaching", source],
    queryFn: () => programs(actor, false, source),
    enabled: Boolean(subject) && tab === "training",
  });
  const assign = useMutation({
    mutationFn: (program: string) => assignProgram(id, program),
    onSuccess: async () => {
      setAssignment("");
      await refresh();
    },
  });
  const disconnect = useMutation({
    mutationFn: () => changeCoaching(id, "disconnected"),
    onSuccess: async () => {
      embedded?.close();
      void navigate("/my-trainees", { replace: true });
      client.removeQueries({ queryKey: ["coaching-data", actor, id] });
      client.removeQueries({ queryKey: ["shared-coaching-info", actor, id] });
      client.removeQueries({ queryKey: ["coaching-videos", actor, id] });
      await Promise.all([
        client.invalidateQueries({ queryKey: ["my-trainees", actor] }),
        client.invalidateQueries({ queryKey: ["coaching-member", actor, id] }),
        client.invalidateQueries({ queryKey: ["connections", actor] }),
        client.invalidateQueries({ queryKey: ["notifications", actor] }),
      ]);
    },
  });
  if (!ready || member.isPending) return <Spinner />;
  if (!subject)
    return (
      <div className="page-stack">
        <Notice tone={member.isError ? "error" : "info"}>
          {t(member.isError ? "common.error" : "coaching.unavailable")}
        </Notice>
        {member.isError && (
          <div>
            <Button variant="outline" onClick={() => void member.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        )}
        <Link className="text-link" to="/my-trainees">
          {t("coaching.myTrainees")}
        </Link>
      </div>
    );
  return (
    <div className="page-stack td-page">
      {!embedded && (
        <>
          <Link className="text-link" to="/my-trainees">
            {t("coaching.myTrainees")}
          </Link>
          <header className="page-heading">
            <h1>
              <Identity name={member.data!.display_name} />
              {member.data?.display_name}
            </h1>
          </header>
          <Notice>
            {t("coaching.viewing", { name: member.data?.display_name })}
          </Notice>
          <TraineeNavigation
            relationship={id}
            active={tab === "videos" ? "chat" : tab}
          />
        </>
      )}
      {tab === "connection" && (
        <>
          <h3>{t("coaching.connected")}</h3>
          <p>{t("coaching.dash.reconnect")}</p>
          <div className="actions">
            {confirmDisconnect ? (
              <>
                <span>{t("coaching.disconnectConfirm")}</span>
                <Button
                  variant="outline"
                  disabled={disconnect.isPending}
                  onClick={() => disconnect.mutate()}
                >
                  {t("coaching.disconnect")}
                </Button>
                <Button
                  variant="ghost"
                  disabled={disconnect.isPending}
                  onClick={() => setConfirmDisconnect(false)}
                >
                  {t("common.cancel")}
                </Button>
              </>
            ) : (
              <Button
                variant="ghost"
                onClick={() => setConfirmDisconnect(true)}
              >
                {t("coaching.dash.archive")}
              </Button>
            )}
          </div>
          {disconnect.isError && <FeedbackError />}
        </>
      )}
      {tab === "goalsHabits" && <AssignedItems actor={actor} relation={id} />}
      {(tab === "videos" || tab === "chat") && (
        <div className="actions">
          <Link className="button button-outline" to={"?tab=chat"}>
            {t("coaching.conversation")}
          </Link>
          <Link
            aria-current={tab === "videos" ? "page" : undefined}
            className="button button-outline"
            to={"?tab=videos"}
          >
            {t("coaching.videoFeedback")}
          </Link>
        </div>
      )}
      {tab === "videos" && (
        <VideoFeedback
          key={id}
          actor={actor}
          relationship={id}
          traineeName={member.data?.display_name ?? t("coaching.trainee")}
        />
      )}
      {tab === "notes" && (
        <PrivateNotes key={id} actor={actor} relationship={id} />
      )}
      {(overview || tab === "chat") && (
        <div className={overview ? "td-overview" : "page-stack"}>
          {overview && (
            <div className="page-stack">
              <section className="td-card">
                {cards.isLoading ? (
                  <Spinner />
                ) : cards.isError ? (
                  <FeedbackError retry={() => void cards.refetch()} />
                ) : (
                  <Metrics
                    data={cards.data?.[0]}
                    missing={!cards.data?.length}
                  />
                )}
              </section>
              <section className="panel form-stack">
                <h2>{t("training.programs")}</h2>
                {data.data?.assigned
                  .filter((p) => p.assigned_by === actor)
                  .map((p) => (
                    <strong key={p.id}>{p.name}</strong>
                  ))}
                {data.data &&
                  !data.data.assigned.some((p) => p.assigned_by === actor) && (
                    <p className="muted">{t("coaching.noPlan")}</p>
                  )}
                <Link className="text-link" to="?tab=training">
                  {t("coaching.dash.manage")}
                </Link>
              </section>
              <section className="panel form-stack">
                <h2>{t("coaching.dash.recent")}</h2>
                {data.data?.sessions.slice(0, 3).map((w) => (
                  <p key={w.id}>
                    {w.title} · {w.workout_day}
                  </p>
                ))}
                {data.data && !data.data.sessions.length && (
                  <p>{t("training.noWorkouts")}</p>
                )}
              </section>
              <SharedCoachingInfo
                actor={actor}
                relationship={id}
                trainee={subject}
              />
            </div>
          )}
          <div className="page-stack coach-layout">
            <Conversation
              key={id}
              actor={actor}
              relationship={id}
              peer={member.data!.display_name}
              videoPath={"/my-trainees/" + id + "?tab=videos"}
            />
            {overview && (
              <SharedClips
                actor={actor}
                relationship={id}
                path={"/my-trainees/" + id + "?tab=videos"}
              />
            )}
          </div>
        </div>
      )}
      {detailed && data.isPending && <Spinner />}
      {detailed && data.isError && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button
            variant="outline"
            onClick={() => void member.refetch().then(() => data.refetch())}
          >
            {t("common.retry")}
          </Button>
        </div>
      )}
      {tab === "nutrition" && data.data && (
        <section className="panel form-stack" aria-labelledby="coaching-diary">
          <div className="heading-actions">
            <h2 id="coaching-diary">{t("nutrition.title")}</h2>
            <Field
              type="date"
              label={t("nutrition.day")}
              value={day}
              onChange={(event) => {
                if (event.target.value)
                  setSearch(
                    { tab: "nutrition", date: event.target.value },
                    { replace: true },
                  );
              }}
            />
          </div>
          <div className="actions">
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
              id={subject}
              today={today}
              day={day}
              current={data.data.targets?.targets}
              onSaved={refresh}
              onClose={() => setTargetsOpen(false)}
            />
          )}
          {data.data.food.length === 0 && (
            <p className="muted">{t("nutrition.noEntry")}</p>
          )}
          {data.data.food.map((entry) => (
            <div key={entry.id} className="small-record">
              <strong>{entry.title}</strong>
              <p className="muted">
                {entry.logged_time.slice(0, 5)} · <DiaryAmount entry={entry} />{" "}
                · {t("nutrition." + entry.status)}
              </p>
            </div>
          ))}
        </section>
      )}
      {tab === "training" && data.data && (
        <>
          {" "}
          <section className="panel form-stack">
            <h2>{t("training.programs")}</h2>
            <Button variant="outline" onClick={() => setEditor("new")}>
              {t("coaching.dash.newProgram")}
            </Button>
            {editor && (
              <ProgramEditor
                key={editor === "new" ? editor : editor.id}
                id={editor === "new" ? actor : subject}
                current={editor === "new" ? undefined : editor}
                queryScope={
                  editor === "new" ? [] : ["coaching-data", actor, id]
                }
                imperial={editor !== "new" && member.data?.units === "imperial"}
                onClose={() => setEditor(undefined)}
                onSaved={async () => {
                  await Promise.all([refresh(), library.refetch()]);
                }}
                persist={
                  editor === "new"
                    ? undefined
                    : (name, description, templates) =>
                        manage(id, "program", {
                          id: editor.id,
                          name,
                          description,
                          templates,
                        })
                }
              />
            )}
            {archive.isError && <FeedbackError />}
            <form
              className="search-bar"
              onSubmit={(event) => {
                event.preventDefault();
                if (assignment) assign.mutate(assignment);
              }}
            >
              <Select
                label={t("coaching.chooseProgram")}
                value={assignment}
                onChange={(event) => setAssignment(event.target.value)}
                disabled={library.isPending || library.isError}
              >
                <option value="">{t("common.none")}</option>
                {library.data?.map((row) => (
                  <option value={row.id} key={row.id}>
                    {row.name}
                  </option>
                ))}
              </Select>
              <Button type="submit" disabled={!assignment || assign.isPending}>
                {t("coaching.assign")}
              </Button>
            </form>
            <Pages
              offset={source}
              count={library.data?.length ?? 0}
              change={(n) => {
                setAssignment("");
                setSource(n);
              }}
            />
            {(assign.isError || library.isError) && (
              <Notice tone="error">{t("common.error")}</Notice>
            )}
            {assign.isSuccess && <Notice>{t("coaching.assigned")}</Notice>}
            {data.data.assigned
              .filter((row) => row.assigned_by === actor)
              .map((row) => (
                <div key={row.id} className="small-record">
                  <strong>{row.name}</strong>
                  {row.description && (
                    <p className="muted">{row.description}</p>
                  )}
                  <div className="actions">
                    <Button variant="outline" onClick={() => setEditor(row)}>
                      {t("common.edit")}
                    </Button>
                    {remove === row.id ? (
                      <>
                        <span>{t("coaching.dash.remove")}</span>
                        <Button
                          disabled={archive.isPending}
                          onClick={() => archive.mutate(row.id)}
                        >
                          {t("coaching.dash.release")}
                        </Button>
                        <Button variant="ghost" onClick={() => setRemove("")}>
                          {t("common.cancel")}
                        </Button>
                      </>
                    ) : (
                      <Button variant="ghost" onClick={() => setRemove(row.id)}>
                        {t("coaching.dash.release")}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            <Pages
              offset={offset}
              count={data.data.assigned.length}
              change={setOffset}
            />
          </section>
          <section className="panel form-stack">
            <h2>{t("training.workouts")}</h2>
            {data.data.sessions.length === 0 && (
              <p className="muted">{t("training.noWorkouts")}</p>
            )}
            {data.data.sessions.map((session) => (
              <div key={session.id} className="small-record heading-actions">
                <div>
                  <strong>{session.title}</strong>
                  <p className="muted">
                    {session.workout_day} ·{" "}
                    {t("training.actualSets", {
                      count: completedSets(session).length,
                    })}
                  </p>
                </div>
                {session.status === "completed" && (
                  <Link
                    className="button button-outline"
                    to={"/my-trainees/" + id + "/workouts/" + session.id}
                  >
                    {t("common.edit")}
                  </Link>
                )}
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}

function Pages({
  offset,
  count,
  change,
}: {
  offset: number;
  count: number;
  change: (n: number) => void;
}) {
  const { t } = useTranslation();
  if (!offset && count < 24) return null;
  return (
    <div className="actions">
      <Button
        disabled={!offset}
        variant="outline"
        onClick={() => change(offset - 24)}
      >
        {t("common.previous")}
      </Button>
      <Button
        disabled={count < 24}
        variant="outline"
        onClick={() => change(offset + 24)}
      >
        {t("common.next")}
      </Button>
    </div>
  );
}
