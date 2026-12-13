import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, CalendarDays, Play, Video } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { Avatar, Select, Spinner } from "@/shared/ui";
import type { Relationship } from "./api";
import {
  coachPrograms,
  recentVideos,
  useCoachCards,
  useUnread,
} from "./chat-api";
import { FeedbackError, MyCoachingInfo } from "./coaching-info";
import { Conversation } from "./conversation";

export function SharedClips({
  actor,
  relationship,
  path,
}: {
  actor: string;
  relationship: string;
  path: string;
}) {
  const { t, i18n } = useTranslation();
  const clips = useQuery({
    queryKey: ["coaching-videos", actor, relationship, "recent"],
    queryFn: () => recentVideos(relationship),
    refetchInterval: 10000,
    gcTime: 0,
  });
  return (
    <details open className="panel">
      <summary>
        <Video aria-hidden="true" />
        {t("coaching.sharedVideos")}
      </summary>
      {clips.isPending && <Spinner />}
      {clips.isError && <FeedbackError retry={() => void clips.refetch()} />}
      {clips.isSuccess && !clips.data.length && (
        <p className="muted">{t("coaching.noVideos")}</p>
      )}
      {clips.data?.map((video) => (
        <Link
          className="recent-clip"
          key={video.id}
          to={path + "&video=" + video.id}
        >
          <span>
            <img
              alt=""
              referrerPolicy="no-referrer"
              loading="lazy"
              src={
                "https://i.ytimg.com/vi/" + video.youtube_id + "/mqdefault.jpg"
              }
            />
            <Play aria-hidden="true" />
          </span>
          <div>
            <strong>
              {video.title || video.caption || t("coaching.untitled")}
            </strong>
            <time dateTime={video.created_at}>
              {new Date(video.created_at).toLocaleDateString(i18n.language, {
                dateStyle: "medium",
              })}
            </time>
          </div>
        </Link>
      ))}
      <div className="actions">
        <Link className="button button-outline" to={path + "&share=1"}>
          {t("coaching.shareClip")}
        </Link>
        {!!clips.data?.length && (
          <Link className="text-link" to={path}>
            {t("coaching.allVideos")}
          </Link>
        )}
      </div>
    </details>
  );
}

function OurPlan({
  actor,
  coach,
  focus,
}: {
  actor: string;
  coach: Relationship;
  focus?: string;
}) {
  const { t } = useTranslation();
  const plans = useQuery({
    queryKey: ["coaching-data", actor, coach.id, "assigned"],
    queryFn: () => coachPrograms(actor, coach.trainer_id),
    gcTime: 0,
  });
  return (
    <details open className="panel">
      <summary>
        <CalendarDays aria-hidden="true" />
        {t("coaching.plan")}
      </summary>
      {focus && (
        <p>
          <strong>{t("coaching.focus")}</strong> · {focus}
        </p>
      )}
      {plans.isPending && <Spinner />}
      {plans.isError && <FeedbackError retry={() => void plans.refetch()} />}
      {plans.isSuccess && !plans.data.length && (
        <p className="muted">{t("coaching.noPlan")}</p>
      )}
      {plans.data?.map((plan) => (
        <div key={plan.id} className="coach-program">
          <Link className="text-link" to="/programs">
            {plan.name}
          </Link>
          {plan.description && <p>{plan.description}</p>}
          <div className="actions">
            {plan.templates.map((template) => (
              <span key={template.id}>{template.name}</span>
            ))}
          </div>
        </div>
      ))}
    </details>
  );
}

export function CoachWorkspace({
  actor,
  connections,
  disconnect,
}: {
  actor: string;
  connections: Relationship[];
  disconnect: (row: Relationship) => React.ReactNode;
}) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const coaches = connections.filter(
    (row) => row.trainee_id === actor && row.status === "accepted",
  );
  const coach =
    coaches.find((row) => row.id === params.get("coach")) ?? coaches[0];
  const unread = useUnread(actor);
  const profile = useCoachCards(actor, coach ? [coach.trainer_id] : [])
    .data?.[0];
  const info = <MyCoachingInfo actor={actor} connections={connections} />;
  if (!coach)
    return (
      <div className="coach-layout">
        <section className="panel form-stack">
          <h2>{t("coaching.noCoach")}</h2>
          <p>{t("coaching.start")}</p>
          <div>
            <Link
              className="button button-primary"
              to="/coaching?view=directory"
            >
              {t("coaching.directory")}
            </Link>
          </div>
        </section>
        {info}
      </div>
    );
  const path = "/coaching?view=videos&coach=" + coach.id;
  return (
    <>
      {coaches.length > 1 && (
        <Select
          label={t("coaching.chooseTrainer")}
          value={coach.id}
          onChange={(event) =>
            setParams({ coach: event.target.value }, { replace: true })
          }
        >
          {coaches.map((row) => (
            <option key={row.id} value={row.id}>
              {row.display_name} (@{row.username})
              {unread(row.id) > 0
                ? " · " + unread(row.id) + " " + t("coaching.unread")
                : ""}
            </option>
          ))}
        </Select>
      )}
      <div className="coach-layout">
        <section className="panel coach-main">
          <div className="coach-identity">
            <Avatar name={coach.avatar ?? "bolt"} />
            <div>
              <h2>
                {coach.display_name} <BadgeCheck aria-hidden="true" />
              </h2>
              <p>{profile?.specialties || "@" + coach.username}</p>
              <span>{t("coaching.connected")}</span>
            </div>
            <div className="actions">{disconnect(coach)}</div>
          </div>
          <Conversation
            key={coach.id}
            actor={actor}
            relationship={coach.id}
            peer={coach.display_name}
            videoPath={path}
          />
        </section>
        <div className="coach-side">
          <SharedClips actor={actor} relationship={coach.id} path={path} />
          <OurPlan actor={actor} coach={coach} focus={profile?.specialties} />
          {info}
        </div>
      </div>
    </>
  );
}
