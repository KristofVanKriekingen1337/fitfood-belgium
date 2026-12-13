import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router";
import { ReportsPage } from "@/features/reporting/reports-page";
import { Button, Notice, Spinner } from "@/shared/ui";
import { coachingProfile } from "./api";
import { Identity } from "./trainee-card";
import "./trainees.css";
import { TraineeNavigation } from "./trainee-navigation";

export function TraineeReportsPage({ actor }: { actor: string }) {
  const { t } = useTranslation();
  const { relation = "" } = useParams();
  const [search] = useSearchParams();
  const client = useQueryClient();
  const member = useQuery({
    queryKey: ["coaching-member", actor, relation],
    queryFn: () => coachingProfile(relation),
    refetchOnMount: "always",
    refetchInterval: 30000,
  });
  const ready = member.isFetchedAfterMount;
  const profile = ready && member.isSuccess ? member.data : null;

  useEffect(() => {
    if (ready && !profile)
      client.removeQueries({ queryKey: ["coaching-data", actor, relation] });
  }, [actor, client, profile, ready, relation]);

  if (!ready) return <Spinner />;
  if (!profile)
    return (
      <div className="page-stack">
        <Notice tone="error">
          {t(member.isError ? "common.error" : "coaching.unavailable")}
        </Notice>
        <div className="actions">
          {member.isError && (
            <Button variant="outline" onClick={() => void member.refetch()}>
              {t("common.retry")}
            </Button>
          )}
          <Link className="text-link" to="/my-trainees">
            {t("coaching.myTrainees")}
          </Link>
        </div>
      </div>
    );

  return (
    <div className="page-stack td-page">
      <Link className="text-link" to="/my-trainees">
        {t("coaching.myTrainees")}
      </Link>
      <div className="td-head">
        <Identity name={profile.display_name} />
        <Notice>{t("coaching.viewing", { name: profile.display_name })}</Notice>
      </div>
      <TraineeNavigation
        relationship={relation}
        active={search.get("tab") === "body" ? "body" : "progress"}
      />
      <ReportsPage
        key={relation}
        theme="fancy"
        profile={profile}
        coaching={{ actor, relation }}
      />
    </div>
  );
}
