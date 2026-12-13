import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { MessageCircle, Send, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button, Spinner } from "@/shared/ui";
import { chatPage, markMessagesRead, sendMessage } from "./chat-api";
import { FeedbackError } from "./coaching-info";
import { messageSchema, messageVideos } from "./feedback-model";
import { VideoPlayer } from "./video-player";
import "./coaching.css";

export function Conversation({
  actor,
  relationship,
  peer,
  videoPath,
}: {
  actor: string;
  relationship: string;
  peer: string;
  videoPath: string;
}) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const key = ["coaching-data", actor, relationship, "messages"];
  const history = useInfiniteQuery({
    queryKey: key,
    initialPageParam: null as number | null,
    queryFn: ({ pageParam }) => chatPage(relationship, pageParam),
    getNextPageParam: (page) =>
      page.length === 40 ? page.at(-1)?.id : undefined,
    refetchInterval: 5000,
    gcTime: 0,
    retry: 1,
  });
  const [draft, setDraft] = useState("");
  const [invalid, setInvalid] = useState(false);
  const token = useRef("");
  const pane = useRef<HTMLDivElement>(null);
  const rows = history.data?.pages.flat().reverse() ?? [];
  const last = rows.at(-1)?.id;
  const unread = rows
    .filter((row) => row.author_id !== actor && !row.read_at)
    .map((row) => row.id);
  const unreadKey = unread.join(",");
  useEffect(() => {
    const box = pane.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [last]);
  useEffect(() => {
    const box = pane.current;
    if (!box || !unreadKey) return;
    const seen = new Set<number>();
    let timer: number | undefined;
    function submit() {
      const ids = [...seen];
      seen.clear();
      if (ids.length)
        void markMessagesRead(relationship, ids)
          .then(() => {
            void client.invalidateQueries({ queryKey: ["unread-chat", actor] });
            void client.invalidateQueries({
              queryKey: ["coaching-data", actor, relationship, "messages"],
            });
          })
          .catch(() => {
            /* The next visible poll retries unacknowledged messages. */
          });
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && document.visibilityState === "visible") {
            seen.add(Number(entry.target.getAttribute("data-unread")));
            observer.unobserve(entry.target);
          }
        }
        if (seen.size) {
          window.clearTimeout(timer);
          timer = window.setTimeout(submit, 350);
        }
      },
      { threshold: 0.01 },
    );
    function observe() {
      observer.disconnect();
      box
        ?.querySelectorAll("[data-unread]")
        .forEach((node) => observer.observe(node));
    }
    observe();
    document.addEventListener("visibilitychange", observe);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", observe);
    };
  }, [actor, client, relationship, unreadKey, history.dataUpdatedAt]);
  const send = useMutation({
    mutationFn: (body: string) =>
      sendMessage(relationship, body, token.current),
    onSuccess: async () => {
      token.current = "";
      setDraft("");
      await Promise.all([
        client.invalidateQueries({ queryKey: key }),
        client.invalidateQueries({ queryKey: ["coaching-videos", actor] }),
      ]);
    },
  });
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const label = t("coaching.conversation");
  return (
    <section className="conversation" aria-label={label}>
      <h2>
        <MessageCircle size={20} aria-hidden="true" />
        {label}
      </h2>
      {history.isPending && <Spinner />}
      {history.isError && (
        <FeedbackError retry={() => void history.refetch()} />
      )}
      {history.isSuccess && (
        <div
          className="chat-log"
          ref={pane}
          role="log"
          tabIndex={0}
          aria-label={label}
        >
          {history.hasNextPage && (
            <Button
              variant="outline"
              disabled={history.isFetching}
              onClick={() => void history.fetchNextPage()}
            >
              {t("coaching.older")}
            </Button>
          )}
          {!rows.length && (
            <p className="muted">{t("coaching.noMessages", { name: peer })}</p>
          )}
          {rows.map((row) => {
            const mine = row.author_id === actor;
            const isNew = !mine && !row.read_at;
            return (
              <div
                key={row.id}
                className="chat-row"
                data-mine={mine}
                data-unread={isNew ? row.id : undefined}
              >
                <div className="chat-bubble">
                  <p>{row.body}</p>
                  {row.coaching_videos.map((video) => (
                    <div key={video.id}>
                      <VideoPlayer
                        id={video.youtube_id}
                        title={video.title || t("coaching.sharedVideos")}
                        inline
                      />
                      <Link
                        className="text-link"
                        to={videoPath + "&video=" + video.id}
                      >
                        {t("coaching.discuss")}
                      </Link>
                    </div>
                  ))}
                </div>
                <small>
                  {mine ? t("coaching.you") : peer} ·{" "}
                  <time dateTime={row.created_at}>
                    {date.format(new Date(row.created_at))}
                  </time>
                  {isNew && " · " + t("coaching.unread")}
                </small>
              </div>
            );
          })}
        </div>
      )}
      <form
        className="chat-compose"
        onSubmit={(event) => {
          event.preventDefault();
          const value = messageSchema.safeParse(draft);
          setInvalid(!value.success);
          if (!value.success || send.isPending) return;
          token.current ||= crypto.randomUUID();
          send.mutate(value.data);
        }}
      >
        <Link
          className="button button-ghost"
          to={videoPath + "&share=1"}
          aria-label={t("coaching.shareVideo")}
        >
          <Video aria-hidden="true" />
        </Link>
        <textarea
          rows={2}
          maxLength={2000}
          required
          disabled={send.isPending}
          value={draft}
          aria-label={t("coaching.message")}
          placeholder={t("coaching.message")}
          onChange={(event) => {
            token.current = "";
            setInvalid(false);
            setDraft(event.target.value);
          }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <Button
          type="submit"
          disabled={send.isPending || !draft.trim()}
          aria-label={t("coaching.send")}
        >
          <Send size={20} aria-hidden="true" />
        </Button>
      </form>
      {messageVideos(draft).length > 0 && (
        <p className="muted">{t("coaching.youtubeSharingHelp")}</p>
      )}
      {invalid && <p role="alert">{t("coaching.invalidMessage")}</p>}
      {send.isError && <FeedbackError />}
    </section>
  );
}
