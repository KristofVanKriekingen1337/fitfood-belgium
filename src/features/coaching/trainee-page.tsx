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
  const requestedTab = search.get("tab");
  const tab =
    requestedTab === "chat"
      ? "chat"
      : requestedTab === "notes"
        ? "notes"
        : requestedTab === "videos" || search.has("video")
          ? "videos"
          : "overview";
  const pickedDay = z.iso.date().safeParse(search.get("date"));
  const day = pickedDay.success ? pickedDay.data : today;
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [assignment, setAssignment] = useState("");
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const data = useQuery({
    queryKey: ["coaching-data", actor, id, subject, day],
    queryFn: async () => {
      if (!subject) return null;
      const [food, sessions, targets, assigned] = await Promise.all([
        entries(subject, day),
        workouts(subject),
        effectiveTargets(subject, day),
        programs(subject),
      ]);
      return { food, sessions, targets, assigned };
    },
    enabled: Boolean(subject) && tab === "overview",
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
    enabled: Boolean(subject) && tab === "overview",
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
      <TraineeNavigation relationship={id} active={tab} />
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
          <Button variant="ghost" onClick={() => setConfirmDisconnect(true)}>
            {t("coaching.disconnect")}
          </Button>
        )}
      </div>
      {disconnect.isError && <FeedbackError />}
      {tab === "chat" && (
        <Conversation
          key={id}
          actor={actor}
          relationship={id}
          peer={member.data?.display_name ?? t("coaching.trainee")}
          videoPath={"/my-trainees/" + id + "?tab=videos"}
        />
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
      {tab === "overview" && (
        <SharedCoachingInfo actor={actor} relationship={id} trainee={subject} />
      )}
      {tab === "overview" && data.isPending && <Spinner />}
      {tab === "overview" && data.isError && (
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
      {tab === "overview" && data.data && (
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
        </>
      )}
    </div>
  );
}
