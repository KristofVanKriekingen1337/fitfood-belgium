import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { z } from "zod";
import { localDay } from "@/features/nutrition/model";
import { Button, Field, Select, Spinner, Textarea } from "@/shared/ui";
import type { Relationship } from "./api";
import { FeedbackError } from "./coaching-info";
import {
  feedbackPageSize,
  getCoachingVideos,
  getVideoReplies,
  removeCoachingVideo,
  sendVideoReply,
  shareCoachingVideo,
} from "./feedback-api";
import type { CoachingVideo, VideoInput } from "./feedback-api";
import { VideoPlayer } from "./video-player";
import { replySchema, videoSchema } from "./feedback-model";

function ShareVideoForm({
  trainers,
  timezone,
  fixed,
  initial,
  onShared,
}: {
  trainers: Relationship[];
  fixed?: string;
  initial?: string;
  timezone: string;
  onShared: () => void;
}) {
  const { t } = useTranslation();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(videoSchema),
    defaultValues: {
      relationship_id:
        fixed ?? initial ?? (trainers.length === 1 ? trainers[0]!.id : ""),
      title: "",
      url: "",
      recorded_on: localDay(timezone),
      caption: "",
    },
  });
  const retry = useRef({ key: "", id: "" });
  const share = useMutation({
    mutationFn: (video: VideoInput) => {
      const key = JSON.stringify(video);
      if (retry.current.key !== key)
        retry.current = { key, id: crypto.randomUUID() };
      return shareCoachingVideo(video, retry.current.id);
    },
    onSuccess: onShared,
  });
  return (
    <form
      className="panel form-stack"
      onSubmit={handleSubmit((video) => share.mutate(video))}
    >
      <h3>{t("coaching.shareVideo")}</h3>
      {fixed ? (
        <input type="hidden" {...register("relationship_id")} />
      ) : (
        <Select
          label={t("coaching.trainer")}
          required
          {...register("relationship_id")}
        >
          <option value="">{t("coaching.chooseTrainer")}</option>
          {trainers.map((row) => (
            <option key={row.id} value={row.id}>
              {row.display_name} (@{row.username})
            </option>
          ))}
        </Select>
      )}
      <Field
        label={t("coaching.videoTitle")}
        maxLength={120}
        {...register("title")}
      />
      {errors.relationship_id && (
        <p className="field-error" role="alert">
          {t("coaching.chooseTrainer")}
        </p>
      )}
      <Field
        label={t("coaching.youtubeLink")}
        type="url"
        maxLength={500}
        required
        hint={t("coaching.youtubeSharingHelp")}
        error={errors.url ? t("coaching.invalidYouTube") : undefined}
        {...register("url")}
      />
      <Field
        label={t("coaching.recordedOn")}
        type="date"
        required
        error={
          errors.recorded_on ? t("coaching.invalidRecordingDate") : undefined
        }
        {...register("recorded_on")}
      />
      <Textarea
        label={t("coaching.videoCaption")}
        rows={3}
        maxLength={2000}
        {...register("caption")}
      />
      <div className="actions">
        <Button type="submit" disabled={share.isPending}>
          {t("coaching.shareVideo")}
        </Button>
      </div>
      {share.isError && <FeedbackError />}
    </form>
  );
}

function FeedbackPagination({
  offset,
  hasMore,
  setOffset,
}: {
  offset: number;
  hasMore: boolean;
  setOffset: (offset: number) => void;
}) {
  const { t } = useTranslation();
  if (!offset && !hasMore) return null;
  return (
    <div className="actions">
      <Button
        variant="outline"
        disabled={!offset}
        onClick={() => setOffset(offset - feedbackPageSize)}
      >
        {t("common.previous")}
      </Button>
      <Button
        variant="outline"
        disabled={!hasMore}
        onClick={() => setOffset(offset + feedbackPageSize)}
      >
        {t("common.next")}
      </Button>
    </div>
  );
}

function VideoConversation({
  video,
  actor,
  peer,
  canReply,
}: {
  video: CoachingVideo;
  actor: string;
  peer: string;
  canReply: boolean;
}) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const [offset, setOffset] = useState(0);
  const repliesKey = ["coaching-video-replies", actor, video.id];
  const replies = useQuery({
    queryKey: [...repliesKey, offset],
    queryFn: () => getVideoReplies(video.id, offset),
    refetchInterval: 30000,
    gcTime: 0,
  });
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    defaultValues: { body: "" },
    resolver: zodResolver(replySchema),
  });
  const reply = useMutation({
    mutationFn: ({ body }: { body: string }) => sendVideoReply(video.id, body),
    onSuccess: async () => {
      reset();
      setOffset(0);
      await client.invalidateQueries({ queryKey: repliesKey });
    },
  });
  const timestamp = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return (
    <div className="form-stack">
      <h4>{t("coaching.conversation")}</h4>
      {replies.isPending && <Spinner />}
      {replies.isError && (
        <FeedbackError retry={() => void replies.refetch()} />
      )}
      {replies.isSuccess && (
        <>
          {!replies.data.length && (
            <p className="muted">{t("coaching.noReplies")}</p>
          )}
          {replies.data
            .slice(0, feedbackPageSize)
            .reverse()
            .map((row) => (
              <div className="small-record coaching-text" key={row.id}>
                <div className="heading-actions">
                  <strong>
                    {row.author_id === actor ? t("coaching.you") : peer}
                  </strong>
                  <time className="muted" dateTime={row.created_at}>
                    {timestamp.format(new Date(row.created_at))}
                  </time>
                </div>
                <p>{row.body}</p>
              </div>
            ))}
          <FeedbackPagination
            offset={offset}
            setOffset={setOffset}
            hasMore={replies.data.length > feedbackPageSize}
          />
        </>
      )}
      {canReply && (
        <form
          className="form-stack"
          onSubmit={handleSubmit((fields) => reply.mutate(fields))}
        >
          <Textarea
            label={t("coaching.writeReply")}
            rows={2}
            maxLength={2000}
            error={errors.body ? t("coaching.invalidReply") : undefined}
            {...register("body")}
          />
          <div className="actions">
            <Button type="submit" disabled={reply.isPending}>
              {t("coaching.sendReply")}
            </Button>
          </div>
          {reply.isError && <FeedbackError />}
        </form>
      )}
    </div>
  );
}

function VideoRecord({
  video,
  actor,
  peer,
  trainee,
  active,
  selected,
  onRemoved,
}: {
  video: CoachingVideo;
  actor: string;
  peer: string;
  trainee: boolean;
  active: boolean;
  selected: boolean;
  onRemoved: () => void;
}) {
  const { t, i18n } = useTranslation();
  const region = useId();
  const [open, setOpen] = useState(selected);
  const entry = useRef<HTMLElement>(null);
  const dateId = useId();
  useEffect(() => {
    if (selected) entry.current?.focus();
  }, [selected]);
  const [confirm, setConfirm] = useState(false);
  const remove = useMutation({
    mutationFn: () => removeCoachingVideo(video.id),
    onSuccess: onRemoved,
  });
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const ownVideo = video.author_id ? video.author_id === actor : trainee;
  const day = date.format(new Date(`${video.recorded_on}T00:00:00Z`));
  return (
    <article
      className="panel form-stack coaching-text"
      ref={entry}
      tabIndex={selected ? -1 : undefined}
      aria-labelledby={dateId}
    >
      <div className="heading-actions">
        <div>
          <h3 id={dateId}>
            {video.title && video.title + " · "}
            <time dateTime={video.recorded_on}>{day}</time>
          </h3>
          <p className="muted">
            {t(ownVideo ? "coaching.videoSentTo" : "coaching.videoSentBy", {
              name: peer,
            })}
          </p>
        </div>
        <div className="actions">
          <Button
            variant="outline"
            aria-expanded={open}
            aria-controls={region}
            onClick={() => setOpen(!open)}
          >
            {t(open ? "coaching.closeVideo" : "coaching.openVideo")}
          </Button>
        </div>
      </div>
      <VideoPlayer id={video.youtube_id} title={video.title || day} />
      {video.caption && <p>{video.caption}</p>}
      {!active && <p className="muted">{t("coaching.videoReadOnly")}</p>}
      <div id={region} className="form-stack" hidden={!open}>
        {open && (
          <VideoConversation
            video={video}
            actor={actor}
            peer={peer}
            canReply={active}
          />
        )}
        {open && trainee && ownVideo && !confirm && (
          <div className="actions">
            <Button variant="ghost" onClick={() => setConfirm(true)}>
              {t("coaching.removeVideo")}
            </Button>
          </div>
        )}
        {open && trainee && ownVideo && confirm && (
          <div className="form-stack">
            <p>{t("coaching.removeVideoConfirm")}</p>
            <div className="actions">
              <Button
                variant="outline"
                disabled={remove.isPending}
                onClick={() => remove.mutate()}
              >
                {t("coaching.removeVideo")}
              </Button>
              <Button
                variant="ghost"
                disabled={remove.isPending}
                onClick={() => setConfirm(false)}
              >
                {t("common.cancel")}
              </Button>
            </div>
            {remove.isError && <FeedbackError />}
          </div>
        )}
      </div>
    </article>
  );
}

type FeedbackScope =
  | { connections: Relationship[]; timezone: string }
  | { relationship: string; traineeName: string };

export function VideoFeedback({
  actor,
  ...scope
}: { actor: string } & FeedbackScope) {
  const { t } = useTranslation();
  const client = useQueryClient();

  const [offset, setOffset] = useState(0);
  const [params, setParams] = useSearchParams();
  const selection = params.get("video");
  const adding = params.has("share");
  function setAdding(value: boolean) {
    const next = new URLSearchParams(params);
    if (value) next.set("share", "1");
    else next.delete("share");
    setParams(next, { replace: true });
  }
  const selected = z.uuid().safeParse(selection);
  const relationship = "relationship" in scope ? scope.relationship : "";
  const trainers =
    "connections" in scope
      ? scope.connections.filter(
          (row) => row.trainee_id === actor && row.status === "accepted",
        )
      : [];
  const preferred = trainers.find((row) => row.id === params.get("coach"));
  const filter = relationship || preferred?.id || "";
  const videosKey = ["coaching-videos", actor];
  const videos = useQuery({
    queryKey: [...videosKey, filter, selection, offset],
    queryFn: () =>
      getCoachingVideos(actor, filter, selected.data ?? "", offset),
    enabled: selection === null || selected.success,
    refetchInterval: 30000,
    gcTime: 0,
  });

  async function refresh() {
    if (adding) setAdding(false);
    setOffset(0);
    await client.invalidateQueries({ queryKey: videosKey });
  }

  function showAll() {
    const next = new URLSearchParams(params);
    next.delete("video");
    next.delete("coach");
    next.delete("share");
    if (relationship) next.set("tab", "videos");
    setParams(next, { replace: true });
  }

  return (
    <section className="form-stack" aria-labelledby="video-feedback">
      <div className="heading-actions">
        <h2 id="video-feedback">
          {t(relationship ? "coaching.videoFeedback" : "coaching.sharedVideos")}
        </h2>
        {selection !== null ? (
          <Button variant="outline" onClick={showAll}>
            {t("coaching.allVideos")}
          </Button>
        ) : (
          (trainers.length > 0 || relationship) && (
            <Button aria-expanded={adding} onClick={() => setAdding(!adding)}>
              {t(adding ? "common.cancel" : "coaching.addVideo")}
            </Button>
          )
        )}
      </div>
      {preferred && selection === null && !adding && (
        <div className="actions">
          <strong>{preferred.display_name}</strong>
          <Button
            variant="outline"
            onClick={() => {
              setOffset(0);
              showAll();
            }}
          >
            {t("coaching.allVideos")}
          </Button>
        </div>
      )}
      {"connections" in scope && !trainers.length && selection === null && (
        <p className="muted">{t("coaching.videoNeedsTrainer")}</p>
      )}
      {selection !== null &&
        (!selected.success || videos.data?.length === 0) && (
          <p className="muted" role="status">
            {t("coaching.videoUnavailable")}
          </p>
        )}
      {adding &&
        (trainers.length > 0 || relationship) &&
        selection === null && (
          <ShareVideoForm
            trainers={trainers}
            timezone={
              "timezone" in scope
                ? scope.timezone
                : Intl.DateTimeFormat().resolvedOptions().timeZone
            }
            fixed={relationship || undefined}
            initial={preferred?.id}
            onShared={() => {
              if (preferred) {
                showAll();
                setOffset(0);
                void client.invalidateQueries({ queryKey: videosKey });
              } else void refresh();
            }}
          />
        )}
      {videos.isLoading && <Spinner />}
      {videos.isError && <FeedbackError retry={() => void videos.refetch()} />}
      {videos.isSuccess && (
        <>
          {!videos.data.length && selection === null && (
            <p className="muted">{t("coaching.noVideos")}</p>
          )}
          {videos.data.slice(0, feedbackPageSize).map((video) => {
            const trainee = "connections" in scope;
            const peer =
              "traineeName" in scope
                ? scope.traineeName
                : (scope.connections.find(
                    (row) => row.id === video.relationship_id,
                  )?.display_name ?? t("coaching.trainer"));
            return (
              <VideoRecord
                key={`${video.id}:${selection ?? "list"}`}
                video={video}
                actor={actor}
                peer={peer}
                trainee={trainee}
                active={video.trainer_relationships.status === "accepted"}
                selected={selection === video.id}
                onRemoved={() => {
                  if (selection !== null) showAll();
                  void refresh();
                }}
              />
            );
          })}
          {selection === null && (
            <FeedbackPagination
              offset={offset}
              setOffset={setOffset}
              hasMore={videos.data.length > feedbackPageSize}
            />
          )}
        </>
      )}
    </section>
  );
}
