import {
  Archive,
  CalendarClock,
  CalendarDays,
  ClockAlert,
  Flag,
  Target,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { GoalSummary, goalCounts } from "./api";
import { goalTimeline } from "./goal-timeline";

const tiles = {
  active: Target,
  dueToday: CalendarClock,
  overdue: ClockAlert,
  archived: Archive,
};
export function GoalOverview({
  counts,
}: {
  counts: Awaited<ReturnType<typeof goalCounts>>;
}) {
  const { t, i18n } = useTranslation();
  return (
    <dl className="goal-tiles">
      {Object.entries(tiles).map(([key, Icon]) => {
        const count = counts[key as keyof typeof tiles];
        return (
          <div key={key} className="panel" data-kind={key}>
            <dt>
              <span>
                <Icon aria-hidden="true" />
              </span>
              {t("engagement." + key)}
            </dt>
            <dd>{count?.toLocaleString(i18n.language) ?? "—"}</dd>
          </div>
        );
      })}
    </dl>
  );
}

export function GoalInfo({
  row,
  today,
  timezone,
  date,
}: {
  row: GoalSummary;
  today: string;
  timezone: string;
  date: Intl.DateTimeFormat;
}) {
  const { t, i18n } = useTranslation();
  const { start, deadline, status, elapsed } = goalTimeline(
    row,
    today,
    timezone,
  );
  const Icon = row.archived
    ? Archive
    : status === "overdue"
      ? ClockAlert
      : status === "dueToday"
        ? CalendarClock
        : Flag;
  return (
    <>
      <div className="goal-info">
        <span className="goal-symbol">
          <Icon aria-hidden="true" />
        </span>
        <div>
          <h2>{row.name}</h2>
          {row.description && (
            <p className="whitespace-pre-wrap">{row.description}</p>
          )}
          <p className="goal-date">
            <CalendarDays size={18} aria-hidden="true" />
            {t("engagement.created")}{" "}
            <time dateTime={start}>{date.format(new Date(start))}</time>
          </p>
        </div>
        <span className="goal-status" data-status={row.outcome ?? status}>
          {t("engagement." + (row.outcome ?? status))}
        </span>
      </div>
      <div className="goal-timeline">
        <div>
          <span>{t("engagement.end")}</span>
          {deadline ? (
            <time dateTime={deadline}>{date.format(new Date(deadline))}</time>
          ) : (
            (row.deadline ?? t("engagement.noDeadline"))
          )}
        </div>
        {elapsed !== null && (
          <>
            <progress
              max={1}
              value={elapsed}
              aria-label={t("engagement.elapsed") + " · " + row.name}
            />
            <div className="muted">
              <span>{t("engagement.elapsed")}</span>
              {new Intl.NumberFormat(i18n.language, {
                style: "percent",
              }).format(elapsed)}
            </div>
          </>
        )}
      </div>
    </>
  );
}
