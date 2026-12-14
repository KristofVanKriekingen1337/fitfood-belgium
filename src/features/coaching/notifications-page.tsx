import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { Button, Notice, Spinner } from "@/shared/ui";
import {
  connections,
  notificationCounts,
  deleteNotification,
  markNotification,
  notifications,
} from "./api";
import {
  Bell,
  Check,
  ClipboardCheck,
  EllipsisVertical,
  ExternalLink,
  Info,
  Layers,
  MessageCircle,
  Play,
  UserPlus,
  Users,
} from "lucide-react";
import type { AppearanceTheme } from "@/shared/appearance-theme";
import "./notifications.css";
import type { Notification, InboxFilter } from "./api";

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

function isVideo(event: Notification["event"]) {
  return (
    event === "coaching_video_requested" || event === "coaching_video_replied"
  );
}
function destination(row: NotificationRow, viewer: string) {
  const { event, coaching_video_id, coaching_videos: video } = row;
  if (isVideo(event)) {
    if (!coaching_video_id || !video?.trainer_relationships) return null;
    return video.trainer_relationships.trainee_id === viewer
      ? `/coaching?view=videos&video=${coaching_video_id}`
      : `/my-trainees/${video.relationship_id}?tab=videos&video=${coaching_video_id}`;
  }
  if (event === "accepted" && row.related_id)
    return `/coaching?coach=${row.related_id}`;
  if (event === "cancelled") return "/coaching?view=archived";
  if (event === "trainer_applied") return "/administration";
  if (event === "program_assigned") return "/programs";
  if (event === "trainer_diary_changed" || event === "trainer_targets_changed")
    return "/diary";
  if (event.startsWith("trainer_")) return "/trainer-application";
  return "/coaching";
}

const filters = [
  ["all", Layers],
  ["messages", MessageCircle],
  ["coaching", Users],
  ["requests", UserPlus],
  ["system", Info],
] as const;

function presentation(event: Notification["event"]) {
  if (isVideo(event))
    return { Icon: MessageCircle, Action: Play, label: "video" };
  if (event === "trainer_applied")
    return { Icon: ClipboardCheck, Action: ExternalLink, label: "review" };
  if (event === "accepted")
    return { Icon: Users, Action: MessageCircle, label: "connection" };
  return {
    Icon: event === "requested" ? UserPlus : Bell,
    Action: ExternalLink,
    label: "open",
  };
}

export function NotificationsPage({
  id,
  theme,
}: {
  id: string;
  theme: AppearanceTheme;
}) {
  const navigate = useNavigate();
  const fancy = theme === "fancy";
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [expanded, setExpanded] = useState("");
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const [offset, setOffset] = useState(0);
  const [remove, setRemove] = useState("");
  const key = ["notifications", id];
  const query = useQuery({
    queryKey: [...key, filter, offset],
    queryFn: () => notifications(id, offset, filter),
    refetchInterval: 30000,
  });
  const counts = useQuery({
    queryKey: [...key, "counts"],
    queryFn: () => notificationCounts(id),
    enabled: fancy,
    refetchInterval: 30000,
  });
  const people = useQuery({
    queryKey: ["connections", id],
    queryFn: connections,
    enabled: fancy,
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
    onSuccess: (_, action) => {
      if ("remove" in action) setRemove("");
      void client.invalidateQueries({ queryKey: key });
    },
  });
  const markAll = (
    <Button
      variant="outline"
      disabled={
        mutation.isPending || (!query.data?.length && !counts.data?.all)
      }
      onClick={() => mutation.mutate({})}
    >
      {fancy && <Check size={20} aria-hidden />}
      {t("coaching.markAll")}
    </Button>
  );
  return (
    <div
      className={
        fancy ? "page-stack fancy-workspace fancy-inbox" : "page-stack"
      }
    >
      {fancy ? (
        <>
          <header className="fancy-title">
            <Bell size={51} strokeWidth={1.7} aria-hidden />
            <div>
              <h1>{t("coaching.notifications")}</h1>
              <p>{t("coaching.inbox.intro")}</p>
            </div>
            <svg aria-hidden className="inbox-wave" viewBox="0 0 500 110">
              <path
                d="M0 104 C130 15 158 130 263 57 S369 79 500 4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              />
            </svg>
          </header>
          <div className="actions inbox-tools">
            {filters.map(([name, Icon]) => (
              <Button
                key={name}
                variant={filter === name ? "primary" : "outline"}
                aria-pressed={filter === name}
                onClick={() => {
                  setOffset(0);
                  setFilter(name);
                  setExpanded("");
                  setRemove("");
                }}
              >
                <Icon size={21} aria-hidden />
                {t("coaching.inbox." + name)}
                {counts.data?.[name] ? " (" + counts.data[name] + ")" : ""}
              </Button>
            ))}
            {markAll}
          </div>
        </>
      ) : (
        <header className="page-heading heading-actions">
          <h1>{t("coaching.notifications")}</h1>
          {markAll}
        </header>
      )}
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
        <p className="muted">
          {t(
            filter === "all"
              ? "coaching.noNotifications"
              : "coaching.inbox.empty",
          )}
        </p>
      )}
      {query.data?.map((row) => {
        const path = destination(row, id);
        const read = () => {
          if (!row.read_at) mutation.mutate({ read: row.id });
        };
        const { Icon, Action, label } = presentation(row.event);
        const relationship =
          row.coaching_videos?.relationship_id ?? row.related_id;
        const person =
          fancy &&
          people.data?.find(
            (item) => item.id === relationship && item.status === "accepted",
          );
        const content = (
          <>
            {fancy && (
              <span className="inbox-icon">
                <Icon size={30} aria-hidden />
              </span>
            )}
            <div className="inbox-copy">
              <h2>{t(eventLabels[row.event])}</h2>
              {person && (
                <p>
                  {t(
                    person.trainee_id === id
                      ? "coaching.trainer"
                      : "coaching.trainee",
                  )}{" "}
                  {person.display_name || person.username}
                </p>
              )}
              <time className="muted" dateTime={row.created_at}>
                {formatter.format(new Date(row.created_at))}
              </time>
            </div>
            {fancy && path && (
              <span className="button button-outline inbox-open">
                <Action size={20} aria-hidden />
                {t("coaching.inbox." + label)}
              </span>
            )}
          </>
        );
        const open = expanded === row.id;
        return (
          <article
            className={
              fancy
                ? "panel inbox-card"
                : "panel heading-actions basic-inbox-card"
            }
            key={row.id}
            data-kind={label}
          >
            {fancy && (
              <span className="inbox-dot" data-unread={!row.read_at}>
                <span className="sr-only">
                  {!row.read_at && t("coaching.unread")}
                </span>
              </span>
            )}
            {path ? (
              <Link
                className="inbox-link"
                to={path}
                onClick={(e) => {
                  if (row.read_at) return;
                  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)
                    return read();
                  e.preventDefault();
                  if (!mutation.isPending)
                    mutation.mutate(
                      { read: row.id },
                      { onSuccess: () => navigate(path) },
                    );
                }}
                onAuxClick={(e) => {
                  if (e.button === 1) read();
                }}
              >
                {content}
              </Link>
            ) : (
              <div className="inbox-link">{content}</div>
            )}
            {fancy && (
              <Button
                variant="ghost"
                aria-expanded={open}
                aria-label={t("coaching.inbox.options")}
                onClick={() => {
                  setExpanded(open ? "" : row.id);
                  setRemove("");
                }}
              >
                <EllipsisVertical aria-hidden />
              </Button>
            )}
            {(!fancy || open) && (
              <div className="actions inbox-actions">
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
            )}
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
