import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Avatar, Button, Field, Spinner } from "@/shared/ui";
import { useUnread } from "./chat-api";
import { myTrainees, rosterPageSize } from "./api";
import { FeedbackError } from "./coaching-info";

export function MyTraineesPage({ actor }: { actor: string }) {
  const { t } = useTranslation();
  const unread = useUnread(actor);
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const term = search.trim();
  const roster = useQuery({
    queryKey: ["my-trainees", actor, term, offset],
    queryFn: () => myTrainees(term, offset),
    refetchInterval: 30000,
  });
  return (
    <div className="page-stack">
      <header className="page-heading">
        <h1>{t("coaching.myTrainees")}</h1>
      </header>
      <div className="search-bar">
        <Field
          type="search"
          label={t("coaching.searchTrainees")}
          maxLength={100}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setOffset(0);
          }}
        />
      </div>
      {roster.isPending && <Spinner />}
      {roster.isError && <FeedbackError retry={() => void roster.refetch()} />}
      {roster.isSuccess && (
        <>
          {!roster.data.length && (
            <p className="muted" role="status">
              {t(term ? "coaching.noMatchingTrainees" : "coaching.noTrainees")}
            </p>
          )}
          {roster.data.slice(0, rosterPageSize).map((trainee) => (
            <article className="panel heading-actions" key={trainee.id}>
              <div className="actions">
                <Avatar name={trainee.avatar} />
                <div>
                  <h2>
                    <Link
                      className="text-link"
                      to={`/my-trainees/${trainee.id}`}
                    >
                      {trainee.display_name}
                    </Link>
                  </h2>
                  <p className="muted">@{trainee.username}</p>
                </div>
              </div>
              <Link
                className="button button-outline"
                to={"/my-trainees/" + trainee.id + "?tab=chat"}
              >
                {t("coaching.conversation")}
                {unread(trainee.id) > 0 &&
                  " · " + unread(trainee.id) + " " + t("coaching.unread")}
              </Link>
            </article>
          ))}
          {(offset > 0 || roster.data.length > rosterPageSize) && (
            <div className="actions">
              <Button
                variant="outline"
                disabled={!offset}
                onClick={() => setOffset(offset - rosterPageSize)}
              >
                {t("common.previous")}
              </Button>
              <Button
                variant="outline"
                disabled={roster.data.length <= rosterPageSize}
                onClick={() => setOffset(offset + rosterPageSize)}
              >
                {t("common.next")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
