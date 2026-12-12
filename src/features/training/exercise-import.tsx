import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Button, Notice } from "@/shared/ui";
import { reviewImport } from "./api";
export function ExerciseImport() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const action = useMutation({
    mutationFn: reviewImport,
    onSuccess: (_, approval) => {
      if (approval) void client.invalidateQueries({ queryKey: ["exercises"] });
    },
  });
  const report = action.data;
  return (
    <section className="panel form-stack">
      <h2>{t("training.exercises")}</h2>
      <Button
        variant="outline"
        disabled={action.isPending}
        onClick={() => action.mutate(null)}
      >
        {t("training.dryRun")}
      </Button>
      {action.isError && <Notice tone="error">{t("common.error")}</Notice>}
      {report === null && <Notice>{t("training.noImport")}</Notice>}
      {report && (
        <>
          <code>{report.commit.slice(0, 12)}</code>
          <dl className="detail-list">
            {Object.entries({
              exercises: report.total,
              created: report.create,
              blocked: report.locked + report.conflicts,
              withheld: report.unresolved,
              written: report.written,
            }).map(
              ([key, v]) =>
                v !== null && (
                  <div key={key}>
                    <dt>{t("training." + key)}</dt>
                    <dd>{v}</dd>
                  </div>
                ),
            )}
          </dl>
          <details>
            <summary>
              {t("training.matches")} ({report.matches.length})
            </summary>
            {report.matches.map((match) => (
              <p key={match.id + match.source}>
                <Link to={"/exercises/" + match.id}>{match.source}</Link>
              </p>
            ))}
          </details>
          {report.written === null && (
            <Button
              disabled={action.isPending}
              onClick={() => {
                if (window.confirm(t("training.approveImport") + "?"))
                  action.mutate(report.id);
              }}
            >
              {t("training.approveImport")}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
