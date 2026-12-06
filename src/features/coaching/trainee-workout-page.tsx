import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { WorkoutPage } from "@/features/training/workout-page";
import { Notice, Spinner } from "@/shared/ui";
import { coachingProfile } from "./api";

export function TraineeWorkoutPage({ actor }: { actor: string }) {
  const { t } = useTranslation();
  const { relation = "" } = useParams();
  const member = useQuery({
    queryKey: ["coaching-member", actor, relation],
    queryFn: () => coachingProfile(relation),
    refetchInterval: 30000,
  });
  if (member.isPending) return <Spinner />;
  if (!member.isSuccess || !member.data)
    return (
      <section className="page-stack">
        <Notice tone="error">{t("coaching.unavailable")}</Notice>
        <Link className="text-link" to="/my-trainees">
          {t("coaching.myTrainees")}
        </Link>
      </section>
    );
  return (
    <div className="page-stack">
      <Notice>
        {t("coaching.viewing", { name: member.data.display_name })}
      </Notice>
      <WorkoutPage profile={member.data} coaching={relation} />
    </div>
  );
}
