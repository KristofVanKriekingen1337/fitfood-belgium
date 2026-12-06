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
import {
  assignProgram,
  changeCoaching,
  coachingNotes,
  coachingProfile,
  removeNote,
  saveNote,
} from "./api";
import type { PrivateNote } from "./api";
import { FeedbackError, SharedCoachingInfo } from "./coaching-info";
import { VideoFeedback } from "./video-feedback";

export function TraineePage({ actor }: { actor: string }) {
  const { t } = useTranslation();
  const { id = "" } = useParams();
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
  const pickedDay = z.iso.date().safeParse(search.get("date"));
  const day = pickedDay.success ? pickedDay.data : today;
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [assignment, setAssignment] = useState("");
  const [editing, setEditing] = useState<PrivateNote>();
  const [deleting, setDeleting] = useState("");
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [text, setText] = useState("");
  const data = useQuery({
    queryKey: ["coaching-data", actor, id, subject, day],
    queryFn: async () => {
      if (!subject) return null;
      const [food, sessions, notes, targets, assigned] = await Promise.all([
        entries(subject, day),
        workouts(subject),
        coachingNotes(id),
        effectiveTargets(subject, day),
        programs(subject),
      ]);
      return { food, sessions, notes, targets, assigned };
    },
    enabled: Boolean(subject),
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
    queryKey: ["programs", actor, "coaching"],
    queryFn: () => programs(actor),
    enabled: Boolean(subject),
  });
  const assign = useMutation({
    mutationFn: (program: string) => assignProgram(id, program),
    onSuccess: async () => {
      setAssignment("");
      await refresh();
    },
  });
  const mutation = useMutation({
    mutationFn: (
      change: { remove: string } | { content: string; note?: string },
    ) =>
      "remove" in change
        ? removeNote(change.remove)
        : saveNote(id, change.content, change.note),
    onSuccess: async () => {
      setText("");
      setEditing(undefined);
      setDeleting("");
      await refresh();
    },
  });
  const disconnect = useMutation({
    mutationFn: () => changeCoaching(id, "disconnected"),
    onSuccess: async () => {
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
    <div className="page-stack">
      <Link className="text-link" to="/my-trainees">
        {t("coaching.myTrainees")}
      </Link>
      <header className="page-heading">
        <h1>{member.data?.display_name}</h1>
      </header>
      <Notice>
        {t("coaching.viewing", { name: member.data?.display_name })}
      </Notice>
      <div className="actions">
        <Link
          className="button button-outline"
          to={"/my-trainees/" + id + "/progress"}
        >
          {t("reporting.title")}
        </Link>
        <Link
          className="button button-outline"
          to={"/my-trainees/" + id + "/progress?tab=body"}
        >
          {t("reporting.body")}
        </Link>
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
          <Button variant="ghost" onClick={() => setConfirmDisconnect(true)}>
            {t("coaching.disconnect")}
          </Button>
        )}
      </div>
      {disconnect.isError && <FeedbackError />}
      <SharedCoachingInfo actor={actor} relationship={id} trainee={subject} />
      <VideoFeedback
        key={id}
        actor={actor}
        relationship={id}
        traineeName={member.data?.display_name ?? t("coaching.trainee")}
      />
      {data.isPending && <Spinner />}
      {data.isError && (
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
      {data.data && (
        <>
          <section
            className="panel form-stack"
            aria-labelledby="coaching-diary"
          >
            <div className="heading-actions">
              <h2 id="coaching-diary">{t("nutrition.title")}</h2>
              <Field
                type="date"
                label={t("nutrition.day")}
                value={day}
                onChange={(event) => {
                  if (event.target.value)
                    setSearch({ date: event.target.value }, { replace: true });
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
                  {entry.logged_time.slice(0, 5)} ·{" "}
                  <DiaryAmount entry={entry} /> ·{" "}
                  {t("nutrition." + entry.status)}
                </p>
              </div>
            ))}
          </section>
          <section className="panel form-stack">
            <h2>{t("training.programs")}</h2>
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
            {(assign.isError || library.isError) && (
              <Notice tone="error">{t("common.error")}</Notice>
            )}
            {assign.isSuccess && <Notice>{t("coaching.assigned")}</Notice>}
            {data.data.assigned.map((row) => (
              <div key={row.id} className="small-record">
                <strong>{row.name}</strong>
                {row.description && <p className="muted">{row.description}</p>}
              </div>
            ))}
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
          <section className="panel form-stack">
            <h2>{t("coaching.notes")}</h2>
            <p className="muted">{t("coaching.notesHelp")}</p>
            <form
              className="form-stack"
              onSubmit={(event) => {
                event.preventDefault();
                if (text.trim())
                  mutation.mutate({ content: text.trim(), note: editing?.id });
              }}
            >
              <div className="field">
                <label htmlFor="private-note">{t("coaching.note")}</label>
                <textarea
                  id="private-note"
                  rows={3}
                  maxLength={2000}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  required
                />
              </div>
              <div className="actions">
                <Button type="submit" disabled={mutation.isPending}>
                  {t(editing ? "common.save" : "coaching.addNote")}
                </Button>
                {editing && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setEditing(undefined);
                      setText("");
                    }}
                  >
                    {t("common.cancel")}
                  </Button>
                )}
              </div>
            </form>
            {mutation.isError && (
              <Notice tone="error">{t("common.error")}</Notice>
            )}
            {data.data.notes.length === 0 && (
              <p className="muted">{t("coaching.noNotes")}</p>
            )}
            {data.data.notes.map((note) => (
              <article className="small-record heading-actions" key={note.id}>
                <p>{note.body}</p>
                {deleting === note.id ? (
                  <div className="actions">
                    <span>{t("coaching.deleteNote")}</span>
                    <Button
                      variant="outline"
                      disabled={mutation.isPending}
                      onClick={() => mutation.mutate({ remove: note.id })}
                    >
                      {t("common.delete")}
                    </Button>
                    <Button variant="ghost" onClick={() => setDeleting("")}>
                      {t("common.cancel")}
                    </Button>
                  </div>
                ) : (
                  <div className="actions">
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setEditing(note);
                        setText(note.body);
                      }}
                    >
                      {t("common.edit")}
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => setDeleting(note.id)}
                    >
                      {t("common.delete")}
                    </Button>
                  </div>
                )}
              </article>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
