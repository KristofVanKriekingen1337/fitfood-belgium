import { useMutation, useQuery } from "@tanstack/react-query";
import { Download, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { backend, result } from "@/shared/backend";
import { Button, Notice, Spinner } from "@/shared/ui";
import { AccountDeletion } from "./account-deletion";

const events: Record<string, string> = {
  trainer_approved: "coaching.noticeApproved",
  trainer_rejected: "coaching.noticeDenied",
  trainer_revoked: "coaching.noticeRevoked",
  coaching_requested: "privacy.requested",
  coaching_accepted: "privacy.accepted",
  coaching_rejected: "privacy.rejected",
  coaching_disconnected: "privacy.disconnected",
  nutrition_targets_changed: "privacy.targetsChanged",
  trainer_measurement_added: "privacy.measurementAdded",
  account_suspended: "privacy.suspended",
  account_banned: "privacy.banned",
  account_active: "privacy.reactivated",
};

function download(data: unknown, type: string, extension: string) {
  const blob = new Blob(
    [typeof data === "string" ? data : JSON.stringify(data, null, 2)],
    { type },
  );
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "fitfood-export." + extension;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function diaryCsv(data: Record<string, unknown>) {
  const records = Array.isArray(data.diary)
    ? (data.diary as Record<string, unknown>[])
    : [];
  const keys = [
    "logged_on",
    "logged_time",
    "title",
    "quantity",
    "unit",
    "status",
    "category",
    "notes",
  ];
  const escape = (value: unknown) => {
    const text = value == null ? "" : String(value);
    const safeText =
      typeof value === "string" && /^[\s]*[=+\-@]/.test(value)
        ? "'" + text
        : text;
    return '"' + safeText.replaceAll('"', '""') + '"';
  };
  return [
    keys.join(","),
    ...records.map((item) => keys.map((key) => escape(item[key])).join(",")),
  ].join("\r\n");
}

export function PrivacyPage({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const eventsQuery = useQuery({
    queryKey: ["account-activity", id],
    queryFn: () => result(backend().rpc("my_account_activity")),
  });
  const exportRequest = useMutation({
    mutationFn: async (format: "json" | "csv") => {
      const data = await result(backend().rpc("export_my_data"));
      if (!data) throw new Error("Export unavailable");
      if (format === "json") download(data, "application/json", "json");
      else download(diaryCsv(data), "text/csv;charset=utf-8", "csv");
    },
  });
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return (
    <div className="page-stack">
      <header className="page-heading">
        <h1>{t("privacy.title")}</h1>
        <p>{t("privacy.subtitle")}</p>
      </header>
      <section className="panel form-stack">
        <h2>
          <Download size={20} className="inline-icon" aria-hidden="true" />
          {t("privacy.export")}
        </h2>
        <div className="actions">
          <Button
            onClick={() => exportRequest.mutate("json")}
            disabled={exportRequest.isPending}
          >
            {t("privacy.json")}
          </Button>
          <Button
            variant="outline"
            onClick={() => exportRequest.mutate("csv")}
            disabled={exportRequest.isPending}
          >
            {t("privacy.csv")}
          </Button>
        </div>
        {exportRequest.isError && (
          <Notice tone="error">{t("common.error")}</Notice>
        )}
      </section>
      <AccountDeletion />
      <section className="panel form-stack">
        <h2>
          <ShieldCheck size={20} className="inline-icon" aria-hidden="true" />
          {t("privacy.activity")}
        </h2>
        {eventsQuery.isPending && <Spinner />}
        {eventsQuery.isError && (
          <div className="actions">
            <Notice tone="error">{t("common.error")}</Notice>
            <Button
              variant="outline"
              onClick={() => void eventsQuery.refetch()}
            >
              {t("common.retry")}
            </Button>
          </div>
        )}
        {eventsQuery.isSuccess && !eventsQuery.data?.length && (
          <p className="muted">{t("privacy.empty")}</p>
        )}
        {eventsQuery.data?.map((row) => (
          <div className="heading-actions small-record" key={row.id}>
            <strong>{t(events[row.action] ?? "privacy.event")}</strong>
            <time className="muted" dateTime={row.created_at}>
              {date.format(new Date(row.created_at))}
            </time>
          </div>
        ))}
      </section>
    </div>
  );
}
