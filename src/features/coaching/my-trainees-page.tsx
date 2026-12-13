import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { SlidersHorizontal, Users, Plus } from "lucide-react";
import { Button, Field, Spinner } from "@/shared/ui";
import { useUnread } from "./chat-api";
import { changeCoaching, myTrainees, rosterPageSize } from "./api";
import { FeedbackError } from "./coaching-info";
import { historyRows, useCards } from "./dashboard-api";
import { TraineeCard, Identity } from "./trainee-card";
import { DashboardDrawer } from "./dashboard-drawer";
import "./trainees.css";

export function MyTraineesPage({ actor }: { actor: string }) {
  const { t } = useTranslation();
  const unread = useUnread(actor);
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [filter, setFilter] = useState("rosterActive");
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState("");
  const [invite, setInvite] = useState(false);
  const active = filter === "rosterActive";
  useEffect(() => {
    if (search.trim() === term) return;
    const timer = setTimeout(() => {
      setTerm(search.trim());
      setOffset(0);
    }, 225);
    return () => clearTimeout(timer);
  }, [search, term]);
  const roster = useQuery({
    queryKey: ["my-trainees", actor, filter, term, offset],
    queryFn: async () =>
      active
        ? (await myTrainees(term, offset)).map((r) => ({
            ...r,
            status: "accepted" as const,
          }))
        : historyRows(filter, term, offset),
    refetchInterval: 30000,
    gcTime: 0,
  });
  const rows = roster.data?.slice(0, rosterPageSize) ?? [];
  const cards = useCards(actor, active ? rows.map((r) => r.id) : []);
  const decision = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: "accepted" | "rejected";
    }) => changeCoaching(id, status),
    onSuccess: async () => {
      setOffset(0);
      await Promise.all(
        ["my-trainees", "connections", "notifications"].map((k) =>
          client.invalidateQueries({ queryKey: [k, actor] }),
        ),
      );
    },
  });
  const chosen = rows.find((r) => r.id === open);
  const snapshot = cards.data?.find((s) => s.relationship === open);
  return (
    <div className="page-stack fancy-workspace td-page">
      <header className="page-heading heading-actions">
        <div>
          <h1>
            <Users aria-hidden="true" />
            {t("coaching.myTrainees")}
          </h1>
          <p>{t("coaching.dash.intro")}</p>
        </div>
        <div className="actions">
          <Button variant="outline" onClick={() => setOpen("presets")}>
            <SlidersHorizontal size={17} />
            {t("coaching.dash.presets")}
          </Button>
          <Button
            onClick={() => {
              setFilter("pending");
              setInvite(true);
              setOffset(0);
              setSearch("");
            }}
          >
            <Plus size={18} />
            {t("coaching.dash.add")}
          </Button>
        </div>
      </header>
      <div className="td-filter">
        <Field
          type="search"
          label={t("coaching.searchTrainees")}
          maxLength={100}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className="actions">
          {["rosterActive", "pending", "archived"].map((f) => (
            <Button
              key={f}
              variant="outline"
              aria-pressed={filter === f}
              onClick={() => {
                setFilter(f);
                setOffset(0);
                setInvite(false);
                setOpen("");
              }}
            >
              {t(
                f === "rosterActive"
                  ? "coaching.dash.rosterActive"
                  : "coaching." + f,
              )}
            </Button>
          ))}
        </div>
      </div>
      {invite && <p className="panel">{t("coaching.dash.invite")}</p>}
      {roster.isPending && <Spinner />}
      {roster.isError && <FeedbackError retry={() => void roster.refetch()} />}
      {cards.isError && <FeedbackError retry={() => void cards.refetch()} />}
      {decision.isError && <FeedbackError />}
      {roster.isSuccess && !rows.length && (
        <p className="muted" role="status">
          {t(
            term
              ? "coaching.noMatchingTrainees"
              : active
                ? "coaching.noTrainees"
                : filter === "archived"
                  ? "coaching.noArchived"
                  : "coaching.noMatchingConnections",
          )}
        </p>
      )}
      {active && cards.isLoading && <Spinner />}
      <div className="td-grid">
        {rows.map((row) =>
          active ? (
            <TraineeCard
              key={row.id}
              row={row}
              unread={unread(row.id)}
              data={cards.data?.find((s) => s.relationship === row.id)}
              open={() => setOpen(row.id)}
            />
          ) : (
            <article className="td-card" key={row.id}>
              <div className="td-head">
                <Identity name={row.display_name} />
                <h2>{row.display_name}</h2>
                <span className="td-status inactive">
                  {t("coaching." + row.status)}
                </span>
              </div>
              {row.status === "pending" ? (
                <div className="actions">
                  {(["accepted", "rejected"] as const).map((status) => (
                    <Button
                      key={status}
                      variant={status === "accepted" ? undefined : "outline"}
                      disabled={decision.isPending}
                      onClick={() => decision.mutate({ id: row.id, status })}
                    >
                      {t(
                        status === "accepted"
                          ? "coaching.accept"
                          : "coaching.reject",
                      )}
                    </Button>
                  ))}
                </div>
              ) : (
                <p className="muted">{t("coaching.dash.reconnect")}</p>
              )}
            </article>
          ),
        )}
      </div>
      {(offset > 0 || (roster.data?.length ?? 0) > rosterPageSize) && (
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
            disabled={(roster.data?.length ?? 0) <= rosterPageSize}
            onClick={() => setOffset(offset + rosterPageSize)}
          >
            {t("common.next")}
          </Button>
        </div>
      )}
      {open && (open === "presets" || chosen) && (
        <DashboardDrawer
          key={open}
          actor={actor}
          row={chosen}
          data={snapshot}
          close={() => setOpen("")}
        />
      )}
    </div>
  );
}
