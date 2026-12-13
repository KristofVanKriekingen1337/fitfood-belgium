import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useSearchParams } from "react-router";
import { z } from "zod";
import { Avatar, Button, Field, Notice, Spinner } from "@/shared/ui";
import { changeCoaching, connections, directory, requestCoaching } from "./api";
import type { Relationship } from "./api";
import { Users, UserRoundSearch, Archive, Video } from "lucide-react";

import { CoachWorkspace } from "./coach-workspace";
import { FeedbackError } from "./coaching-info";
import { VideoFeedback } from "./video-feedback";

type Action =
  | { request: string }
  | { id: string; status: Exclude<Relationship["status"], "pending"> };

function CoachProfile({
  row,
}: {
  row: Awaited<ReturnType<typeof directory>>[number];
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button
        variant="outline"
        aria-haspopup="dialog"
        onClick={() => ref.current?.showModal()}
      >
        {t("coaching.viewProfile")}
      </Button>
      <dialog className="coach-profile" aria-label={row.display_name} ref={ref}>
        <Avatar name={row.avatar ?? "bolt"} />
        <h2>{row.display_name}</h2>
        <p className="muted">@{row.username}</p>
        <strong>{row.specialties}</strong>
        <p>{row.biography}</p>
        {row.website_url && <p>{row.website_url}</p>}
        <Button onClick={() => ref.current?.close()}>
          {t("common.close")}
        </Button>
      </dialog>
    </>
  );
}
function normalizeSearch(value: string) {
  return value
    .trim()
    .replace(/^@/, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

function isArchived(row: Relationship) {
  return row.status !== "pending" && row.status !== "accepted";
}

export function CoachingPage({
  id,
  trainer,
  timezone,
}: {
  id: string;
  trainer: boolean;
  timezone: string;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [connectionSearch, setConnectionSearch] = useState("");
  const [search, setSearch] = useState("");
  const [text, setText] = useState("");
  const [offset, setOffset] = useState(0);
  const [disconnect, setDisconnect] = useState("");
  const key = ["connections", id];
  const relatives = useQuery({
    queryKey: key,
    queryFn: connections,
    refetchInterval: 30000,
  });
  const archived = relatives.data?.filter(isArchived) ?? [];
  const requested = params.get("view");
  const view =
    requested === "directory" ||
    requested === "archived" ||
    requested === "videos"
      ? requested
      : "connections";
  const term = trainer ? normalizeSearch(connectionSearch) : "";
  const visibleConnections =
    view === "archived"
      ? archived
      : (relatives.data?.filter(
          (row) =>
            !isArchived(row) &&
            row.status !== "accepted" &&
            (!term ||
              normalizeSearch(row.display_name).includes(term) ||
              normalizeSearch(row.username).includes(term)),
        ) ?? []);
  const trainers = useQuery({
    queryKey: ["trainers", id, search, offset],
    queryFn: () => directory(search, offset),
    enabled: view === "directory",
  });
  const mutation = useMutation({
    mutationFn: (action: Action) =>
      "request" in action
        ? requestCoaching(action.request)
        : changeCoaching(action.id, action.status),
    onSuccess: async (_data, action) => {
      setDisconnect("");
      if ("status" in action && action.status === "disconnected") {
        client.removeQueries({ queryKey: ["coaching-data", id, action.id] });
        client.removeQueries({ queryKey: ["coaching-member", id, action.id] });
        client.removeQueries({
          queryKey: ["shared-coaching-info", id, action.id],
        });
        await client.invalidateQueries({ queryKey: ["coaching-videos", id] });
        await client.invalidateQueries({
          queryKey: ["coaching-video-replies", id],
        });
        await client.invalidateQueries({
          queryKey: ["coaching-info-shares", id],
        });
      }
      await Promise.all([
        client.invalidateQueries({ queryKey: key }),
        client.invalidateQueries({ queryKey: ["my-trainees", id] }),
        client.invalidateQueries({ queryKey: ["notifications", id] }),
      ]);
    },
    onError: () => client.invalidateQueries({ queryKey: key }),
  });
  const query = view === "directory" ? trainers : relatives;
  const emptyLabel =
    view === "directory"
      ? "coaching.noTrainers"
      : view === "archived"
        ? "coaching.noArchived"
        : term
          ? "coaching.noMatchingConnections"
          : "coaching.noConnections";

  function cancelRequest(relation: string) {
    return (
      <Button
        variant="outline"
        disabled={mutation.isPending}
        onClick={() => mutation.mutate({ id: relation, status: "cancelled" })}
      >
        {t("coaching.cancelRequest")}
      </Button>
    );
  }

  function disconnectAction(row: Relationship) {
    return disconnect === row.id ? (
      <>
        <span>{t("coaching.disconnectConfirm")}</span>
        <Button
          variant="outline"
          disabled={mutation.isPending}
          onClick={() =>
            mutation.mutate({
              id: row.id,
              status: "disconnected",
            })
          }
        >
          {t("coaching.disconnect")}
        </Button>
        <Button variant="ghost" onClick={() => setDisconnect("")}>
          {t("common.cancel")}
        </Button>
      </>
    ) : (
      <Button variant="ghost" onClick={() => setDisconnect(row.id)}>
        {t("coaching.disconnect")}
      </Button>
    );
  }
  const legacyVideoRelationship = z.uuid().safeParse(params.get("connection"));
  if (trainer && view === "videos" && legacyVideoRelationship.success) {
    return (
      <Navigate
        to={`/my-trainees/${legacyVideoRelationship.data}?tab=videos`}
        replace
      />
    );
  }

  return (
    <div className="page-stack fancy-workspace coach-page">
      <header className="page-heading">
        <h1>
          <Users aria-hidden="true" />
          {t("coaching.title")}
        </h1>
        <p>{t("coaching.subtitle")}</p>
      </header>
      <div className="actions coach-tabs">
        <Button
          variant="outline"
          aria-pressed={view === "connections"}
          onClick={() => setParams({}, { replace: true })}
        >
          <Users aria-hidden="true" size={19} />
          {t("coaching.connections")}
        </Button>
        <Button
          variant="outline"
          aria-pressed={view === "directory"}
          onClick={() => setParams({ view: "directory" }, { replace: true })}
        >
          <UserRoundSearch aria-hidden="true" size={19} />
          {t("coaching.directory")}
        </Button>
        <Button
          variant="outline"
          aria-pressed={view === "videos"}
          onClick={() => setParams({ view: "videos" }, { replace: true })}
        >
          <Video aria-hidden="true" size={19} />
          {t("coaching.sharedVideos")}
        </Button>
        <Button
          variant="outline"
          aria-pressed={view === "archived"}
          onClick={() => setParams({ view: "archived" }, { replace: true })}
        >
          <Archive aria-hidden="true" size={19} />
          {t("coaching.archived")}
        </Button>
      </div>
      {view === "connections" && relatives.isSuccess && (
        <CoachWorkspace
          actor={id}
          connections={relatives.data}
          disconnect={disconnectAction}
        />
      )}
      {view === "videos" && relatives.isSuccess && (
        <VideoFeedback
          actor={id}
          connections={relatives.data}
          timezone={timezone}
        />
      )}
      {view === "connections" &&
        trainer &&
        relatives.data?.some((row) => row.status === "pending") && (
          <div className="search-bar">
            <Field
              type="search"
              label={t("coaching.searchConnections")}
              value={connectionSearch}
              autoComplete="off"
              maxLength={100}
              onChange={(event) => setConnectionSearch(event.target.value)}
            />
          </div>
        )}
      {view === "directory" && (
        <form
          className="search-bar"
          onSubmit={(event) => {
            event.preventDefault();
            setOffset(0);
            setSearch(text.trim());
          }}
        >
          <Field
            type="search"
            label={t("coaching.search")}
            maxLength={100}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <Button type="submit">{t("common.search")}</Button>
        </form>
      )}
      {query.isPending && <Spinner />}
      {query.isError && <FeedbackError retry={() => void query.refetch()} />}
      {mutation.isError && <Notice tone="error">{t("common.error")}</Notice>}
      {mutation.isSuccess &&
        "status" in mutation.variables &&
        mutation.variables.status === "cancelled" && (
          <Notice>{t("coaching.requestCancelled")}</Notice>
        )}
      {view !== "videos" &&
        query.isSuccess &&
        (view === "directory"
          ? query.data.length === 0
          : visibleConnections.length === 0 &&
            (view === "archived" ||
              !!term ||
              !relatives.data?.some(
                (row) => row.trainee_id === id && row.status === "accepted",
              ))) && (
          <p className="muted" role="status">
            {t(emptyLabel)}
          </p>
        )}
      {view === "directory" && (
        <div className="coach-directory">
          {trainers.data?.map((row) => {
            const current = relatives.data?.find(
              (item) =>
                item.trainee_id === id &&
                item.trainer_id === row.user_id &&
                ["pending", "accepted"].includes(item.status),
            );
            return (
              <article className="panel form-stack" key={row.user_id}>
                <div className="heading-actions">
                  <div className="actions">
                    <Avatar name={row.avatar ?? "bolt"} />
                    <div>
                      <h2>{row.display_name}</h2>
                      <p className="muted">@{row.username}</p>
                    </div>
                  </div>
                  {current?.status === "pending" ? (
                    <div className="actions">
                      <span className="muted">{t("coaching.pending")}</span>
                      {cancelRequest(current.id)}
                    </div>
                  ) : (
                    <Button
                      variant="outline"
                      disabled={mutation.isPending || Boolean(current)}
                      onClick={() => mutation.mutate({ request: row.user_id })}
                    >
                      {t(current ? "coaching.accepted" : "coaching.request")}
                    </Button>
                  )}
                </div>
                <p>{row.biography}</p>
                <p className="muted">{row.specialties}</p>
                <CoachProfile row={row} />
              </article>
            );
          })}
        </div>
      )}
      {view === "directory" &&
        trainers.isSuccess &&
        (offset > 0 || trainers.data.length === 24) && (
          <div className="actions">
            <Button
              variant="outline"
              disabled={!offset}
              onClick={() => setOffset(offset - 24)}
            >
              {t("common.previous")}
            </Button>
            <Button
              variant="outline"
              disabled={trainers.data.length !== 24 || offset >= 10000}
              onClick={() => setOffset(offset + 24)}
            >
              {t("common.next")}
            </Button>
          </div>
        )}
      {(view === "connections" || view === "archived") &&
        visibleConnections.map((row) => {
          const myTrainee = row.trainer_id === id;
          return (
            <article className="panel heading-actions" key={row.id}>
              <div className="actions">
                <Avatar name={row.avatar} />
                <div>
                  <h2>{row.display_name}</h2>
                  <p className="muted">
                    @{row.username} ·{" "}
                    {t(myTrainee ? "coaching.trainee" : "coaching.trainer")} ·{" "}
                    {t("coaching." + row.status)}
                  </p>
                </div>
              </div>
              <div className="actions">
                {row.status === "pending" && myTrainee && trainer && (
                  <>
                    <Button
                      disabled={mutation.isPending}
                      onClick={() =>
                        mutation.mutate({ id: row.id, status: "accepted" })
                      }
                    >
                      {t("coaching.accept")}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={mutation.isPending}
                      onClick={() =>
                        mutation.mutate({ id: row.id, status: "rejected" })
                      }
                    >
                      {t("coaching.reject")}
                    </Button>
                  </>
                )}
                {row.status === "pending" &&
                  !myTrainee &&
                  cancelRequest(row.id)}
                {row.status === "pending" &&
                  myTrainee &&
                  disconnectAction(row)}{" "}
              </div>
            </article>
          );
        })}
    </div>
  );
}
