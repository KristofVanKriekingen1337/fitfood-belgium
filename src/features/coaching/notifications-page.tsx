import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button, Notice, Spinner } from "@/shared/ui";
import { deleteNotification, markNotification, notifications } from "./api";
import type { Notification } from "./api";

const eventLabels: Record<Notification["event"], string> = {
  requested: "coaching.requested",
  accepted: "coaching.noticeAccepted",
  rejected: "coaching.noticeRejected",
  disconnected: "coaching.noticeDisconnected",
  cancelled: "coaching.noticeCancelled",
  trainer_approved: "coaching.noticeApproved",
  trainer_rejected: "coaching.noticeDenied",
  trainer_revoked: "coaching.noticeRevoked",
  trainer_applied: "coaching.noticeApplied",
  program_assigned: "coaching.programAssigned",
  trainer_diary_changed: "coaching.diaryChanged",
  trainer_targets_changed: "coaching.targetsChanged",
  coaching_video_requested: "coaching.noticeVideoRequested",
  coaching_video_replied: "coaching.noticeVideoReplied",
};

type NotificationRow = Awaited<ReturnType<typeof notifications>>[number];

function destination(row: NotificationRow, viewer: string) {
  const { event, coaching_video_id, coaching_videos: video } = row;
  if (
    event === "coaching_video_requested" ||
    event === "coaching_video_replied"
  ) {
    if (!coaching_video_id || !video?.trainer_relationships) return null;
    return video.trainer_relationships.trainee_id === viewer
      ? `/coaching?view=videos&video=${coaching_video_id}`
      : `/my-trainees/${video.relationship_id}?tab=videos&video=${coaching_video_id}`;
  }
  if (event === "cancelled") return "/coaching?view=archived";
  if (event === "trainer_applied") return "/administration";
  if (event === "program_assigned") return "/programs";
  if (event === "trainer_diary_changed" || event === "trainer_targets_changed")
    return "/diary";
  if (event.startsWith("trainer_")) return "/trainer-application";
  return "/coaching";
}

export function NotificationsPage({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const [offset, setOffset] = useState(0);
  const [remove, setRemove] = useState("");
  const key = ["notifications", id];
  const query = useQuery({
    queryKey: [...key, offset],
    queryFn: () => notifications(id, offset),
    refetchInterval: 30000,
  });
  const formatter = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const mutation = useMutation({
    mutationFn: (action: { read?: string } | { remove: string }) =>
      "remove" in action
        ? deleteNotification(action.remove)
        : markNotification(id, action.read),
    onSuccess: async () => {
      setRemove("");
      await client.invalidateQueries({ queryKey: key });
    },
  });
  return (
    <div className="page-stack">
      <header className="page-heading heading-actions">
        <h1>{t("coaching.notifications")}</h1>
        <Button
          variant="outline"
          disabled={mutation.isPending || !query.data?.length}
          onClick={() => mutation.mutate({})}
        >
          {t("coaching.markAll")}
        </Button>
      </header>
      {query.isPending && <Spinner />}
      {query.isError && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {mutation.isError && <Notice tone="error">{t("common.error")}</Notice>}
      {query.isSuccess && !query.data.length && (
        <p className="muted">{t("coaching.noNotifications")}</p>
      )}
      {query.data?.map((row) => {
        const path = destination(row, id);
        return (
          <article className="panel heading-actions" key={row.id}>
            <div>
              <h2>
                {path ? (
                  <Link className="text-link" to={path}>
                    {t(eventLabels[row.event])}
                  </Link>
                ) : (
                  t(eventLabels[row.event])
                )}
              </h2>
              <time className="muted" dateTime={row.created_at}>
                {formatter.format(new Date(row.created_at))}
              </time>
            </div>
            <div className="actions">
              {!row.read_at && (
                <Button
                  variant="outline"
                  onClick={() => mutation.mutate({ read: row.id })}
                  disabled={mutation.isPending}
                >
                  {t("coaching.markRead")}
                </Button>
              )}
              {remove === row.id ? (
                <>
                  <Button
                    variant="outline"
                    disabled={mutation.isPending}
                    onClick={() => mutation.mutate({ remove: row.id })}
                  >
                    {t("common.delete")}
                  </Button>
                  <Button variant="ghost" onClick={() => setRemove("")}>
                    {t("common.cancel")}
                  </Button>
                </>
              ) : (
                <Button variant="ghost" onClick={() => setRemove(row.id)}>
                  {t("common.delete")}
                </Button>
              )}
            </div>
          </article>
        );
      })}
      {query.isSuccess && (offset > 0 || query.data.length === 25) && (
        <div className="actions">
          <Button
            variant="outline"
            disabled={offset === 0}
            onClick={() => setOffset(offset - 25)}
          >
            {t("common.previous")}
          </Button>
          <Button
            variant="outline"
            disabled={query.data.length !== 25 || offset >= 10000}
            onClick={() => setOffset(offset + 25)}
          >
            {t("common.next")}
          </Button>
        </div>
      )}
    </div>
  );
}
