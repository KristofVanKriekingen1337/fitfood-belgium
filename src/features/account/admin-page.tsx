import { ExerciseImport } from "@/features/training/exercise-import";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Field, Notice, Spinner } from "@/shared/ui";
import { backend, result } from "@/shared/backend";
import {
  listAdminApplications,
  listMembers,
  modifyAccount,
  reviewApplication,
  statusLabel,
} from "./api";
import type { AdminMember, ReviewState, TrainerApplication } from "./api";

type ReviewAction = { id: string; label: string } & (
  | { kind: "review"; value: Exclude<ReviewState, "pending"> }
  | {
      kind: "status";
      value: Exclude<AdminMember["status"], "deletion_pending">;
    }
);

function applicationActions(application: TrainerApplication): ReviewAction[] {
  const { id, status } = application;
  if (status === "pending") {
    return [
      { id, kind: "review", value: "approved", label: "account.approve" },
      { id, kind: "review", value: "rejected", label: "account.reject" },
    ];
  }
  return status === "approved"
    ? [{ id, kind: "review", value: "revoked", label: "account.revoke" }]
    : [];
}

function accountActions(member: AdminMember): ReviewAction[] {
  const { user_id: id, status } = member;
  if (status === "deletion_pending") return [];
  return [
    { id, kind: "status", value: "active", label: "account.reactivate" },
    { id, kind: "status", value: "suspended", label: "account.suspend" },
    { id, kind: "status", value: "banned", label: "account.ban" },
  ].filter((action) => action.value !== status) as ReviewAction[];
}

export function AdminPage({ actor }: { actor: string }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [view, setView] = useState<"applications" | "members">("applications");
  const [offset, setOffset] = useState(0);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [action, setAction] = useState<ReviewAction>();
  const [reason, setReason] = useState("");
  const queryKey = ["admin", actor];
  const applications = useQuery({
    queryKey: [...queryKey, "applications", offset],
    queryFn: () => listAdminApplications(offset),
    enabled: view === "applications",
  });
  const members = useQuery({
    queryKey: [...queryKey, "members", search, offset],
    queryFn: () => listMembers(search, offset),
    enabled: view === "members",
  });
  const statistics = useQuery({
    queryKey: [...queryKey, "statistics"],
    queryFn: () => result(backend().rpc("admin_statistics")),
  });
  const mutation = useMutation({
    mutationFn: ({
      selection,
      context,
    }: {
      selection: ReviewAction;
      context: string;
    }) =>
      selection.kind === "review"
        ? reviewApplication(selection.id, selection.value, context)
        : modifyAccount(selection.id, selection.value, context),
    onSuccess: async () => {
      setAction(undefined);
      setReason("");
      await client.invalidateQueries({ queryKey });
    },
  });
  const current = view === "applications" ? applications : members;

  function show(next: typeof view) {
    setView(next);
    setOffset(0);
    setAction(undefined);
  }

  function choose(selection: ReviewAction) {
    mutation.reset();
    setReason("");
    setAction(selection);
  }

  function renderActions(actions: ReviewAction[]) {
    return (
      <div className="actions">
        {actions.map((item) => (
          <Button
            key={item.value}
            variant="outline"
            onClick={() => choose(item)}
            disabled={mutation.isPending}
          >
            {t(item.label)}
          </Button>
        ))}
      </div>
    );
  }

  return (
    <div className="page-stack">
      <header className="page-heading">
        <h1>{t("account.adminTitle")}</h1>
        <Link
          className="button button-outline"
          to="/exercises?verification=needs_review"
        >
          {t("training.reviewQueue")}
        </Link>
        <p>{t("account.adminText")}</p>
      </header>
      <ExerciseImport />
      {statistics.data && (
        <section className="panel form-stack">
          <h2>{t("privacy.statistics")}</h2>
          <dl className="detail-list">
            {Object.entries(statistics.data).map(([metric, value]) => (
              <div key={metric}>
                <dt>{t("privacy." + metric)}</dt>
                <dd>{value.toLocaleString()}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <div className="actions">
        <Button
          aria-pressed={view === "applications"}
          onClick={() => show("applications")}
        >
          {t("account.review")}
        </Button>
        <Button
          variant="outline"
          aria-pressed={view === "members"}
          onClick={() => show("members")}
        >
          {t("account.members")}
        </Button>
      </div>
      {view === "members" && (
        <form
          className="actions search-form"
          onSubmit={(event) => {
            event.preventDefault();
            setSearch(searchText.trim());
            setOffset(0);
          }}
        >
          <Field
            type="search"
            label={t("common.search")}
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
          />
          <Button type="submit">{t("common.search")}</Button>
        </form>
      )}
      {action && (
        <form
          className="panel form-stack form-panel"
          onSubmit={(event) => {
            event.preventDefault();
            if (reason.trim().length >= 3)
              mutation.mutate({ selection: action, context: reason.trim() });
          }}
        >
          <h2>{t(action.label)}</h2>
          <Field
            label={t("account.reason")}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            minLength={3}
            maxLength={500}
            required
            autoFocus
          />
          {mutation.isError && (
            <Notice tone="error">{t("common.error")}</Notice>
          )}
          <div className="actions">
            <Button type="submit" disabled={mutation.isPending}>
              {t(action.label)}
            </Button>
            <Button
              variant="ghost"
              disabled={mutation.isPending}
              onClick={() => setAction(undefined)}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </form>
      )}
      {current.isPending && <Spinner />}
      {current.isError && (
        <div>
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void current.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {current.isSuccess && current.data.length === 0 && (
        <p className="muted">
          {t(
            view === "applications"
              ? "account.noApplications"
              : "account.noAccounts",
          )}
        </p>
      )}
      {view === "applications" &&
        applications.data?.map((application) => (
          <article className="panel form-stack" key={application.id}>
            <h2>{t(statusLabel[application.status])}</h2>
            <dl className="detail-list">
              <div>
                <dt>{t("account.username")}</dt>
                <dd>
                  {application.applicant_username
                    ? `@${application.applicant_username}`
                    : t("common.none")}
                </dd>
              </div>
              <div>
                <dt>{t("account.trainerBio")}</dt>
                <dd>{application.biography}</dd>
              </div>
              <div>
                <dt>{t("account.trainerSpecialties")}</dt>
                <dd>{application.specialties}</dd>
              </div>
              <div>
                <dt>{t("account.trainerQualifications")}</dt>
                <dd>{application.qualifications}</dd>
              </div>
              <div>
                <dt>{t("account.trainerExperience")}</dt>
                <dd>{application.experience}</dd>
              </div>
              <div>
                <dt>{t("account.trainerMotivation")}</dt>
                <dd>{application.motivation}</dd>
              </div>
              {application.website_url && (
                <div>
                  <dt>{t("account.trainerWebsite")}</dt>
                  <dd>{application.website_url}</dd>
                </div>
              )}
            </dl>
            {application.applicant_id !== actor &&
              renderActions(applicationActions(application))}
          </article>
        ))}
      {view === "members" &&
        members.data?.map((member) => (
          <article className="panel profile-row" key={member.user_id}>
            <div>
              <h2>{member.display_name}</h2>
              <p className="muted">
                @{member.username} ·{" "}
                {member.status === "deletion_pending"
                  ? t("account.inactive")
                  : t("account." + member.status)}
              </p>
            </div>
            {member.user_id !== actor && renderActions(accountActions(member))}
          </article>
        ))}
      {current.isSuccess && (offset > 0 || current.data.length === 25) && (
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
            disabled={current.data.length < 25 || offset >= 10000}
            onClick={() => setOffset(offset + 25)}
          >
            {t("common.next")}
          </Button>
        </div>
      )}
    </div>
  );
}
