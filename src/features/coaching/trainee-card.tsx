import {
  Apple,
  Dumbbell,
  Target,
  TrendingUp,
  Flame,
  MessageSquare,
  Settings,
  UserRound,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "@/shared/ui";
import {
  groups,
  initials,
  metricKey,
  progress,
  template,
  unit,
  type Snapshot,
} from "./dashboard-model";

export function Identity({ name }: { name: string }) {
  return (
    <span aria-hidden="true" className="td-avatar">
      {initials(name)}
    </span>
  );
}

export function Metrics({
  data,
  configure,
  missing = false,
}: {
  data?: Snapshot;
  configure?: () => void;
  missing?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const fmt = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 2,
  });
  const config = data?.config ?? template("general");
  const goal = data?.goal;
  const pct = goal ? progress(goal) : null;
  return (
    <div className="td-stats">
      <div className="td-values">
        {config.slots.map((slot, i) => {
          const k = slot.key;
          const Icon = groups.training.includes(k)
            ? Dumbbell
            : groups.nutrition.includes(k)
              ? Apple
              : groups.habits.includes(k)
                ? Flame
                : groups.goals.includes(k)
                  ? Target
                  : TrendingUp;
          const value = data?.metrics[i];
          return (
            <div key={i}>
              <Icon aria-hidden="true" size={22} />
              <strong>
                {value == null
                  ? t(
                      missing
                        ? "coaching.dash.notShared"
                        : "coaching.dash.noData",
                    )
                  : fmt.format(value) + " " + unit(slot)}
              </strong>
              <span>
                {slot.label && slot.label + " · "}
                {k === "exercise" && slot.field
                  ? t("training." + slot.field)
                  : t(metricKey(k))}
              </span>
              {groups.goals.includes(k) && (
                <small>
                  {t(
                    k === "completed"
                      ? "coaching.dash.lifetime"
                      : "coaching.dash.asOf",
                  )}
                </small>
              )}{" "}
              {slot.calc !== "value" && (
                <small>{t("coaching.dash." + slot.calc)}</small>
              )}
            </div>
          );
        })}
      </div>
      <small className="muted">
        {config.period === "custom"
          ? config.from + " – " + config.to
          : config.period === "all"
            ? t("coaching.dash.all")
            : t("coaching.dash.days", { count: Number(config.period) })}
      </small>
      {goal ? (
        <div className="td-goal">
          <div>
            <strong>{goal.name}</strong>
            {pct !== null && <b>{fmt.format(pct)}%</b>}
          </div>
          {pct !== null && (
            <>
              <progress
                aria-label={goal.name}
                value={Math.min(100, pct)}
                max={100}
              />
              <span>
                {fmt.format(goal.current!)} / {fmt.format(goal.target!)}
              </span>
            </>
          )}
          {goal.outcome && <span> · {t("engagement." + goal.outcome)}</span>}
          {goal.deadline && (
            <small>
              {" "}
              · {t("coaching.dash.deadline")} {goal.deadline}
            </small>
          )}
        </div>
      ) : configure ? (
        <button className="text-link td-empty" onClick={configure}>
          {t("coaching.dash.emptyGoal")}
        </button>
      ) : (
        <p className="muted">{t("coaching.dash.emptyGoal")}</p>
      )}
    </div>
  );
}
export function TraineeCard({
  row,
  data,
  open,
  unread = 0,
  preview = false,
}: {
  row: { id: string; display_name: string };
  data?: Snapshot;
  open?: () => void;
  unread?: number;
  preview?: boolean;
}) {
  const { t } = useTranslation();
  const path = "/my-trainees/" + row.id;
  return (
    <article className="td-card">
      <div className="td-head">
        <Identity name={row.display_name} />
        <h2>
          {preview ? (
            row.display_name
          ) : (
            <Link to={path}>{row.display_name}</Link>
          )}
        </h2>
        <span className="td-status">{t("coaching.dash.rosterActive")}</span>
      </div>
      <Metrics data={data} configure={open} missing={!data} />
      {!preview && (
        <div className="td-buttons">
          <Link className="button button-outline" to={path}>
            <UserRound />
            {t("coaching.viewProfile")}
          </Link>
          <Link className="button button-outline" to={path + "?tab=chat"}>
            <MessageSquare />
            {t("coaching.dash.message")}
            {unread > 0 && (
              <b aria-label={unread + " " + t("coaching.unread")}>{unread}</b>
            )}
          </Link>
          <Button variant="outline" onClick={open}>
            <Settings />
            {t("coaching.dash.manage")}
          </Button>
        </div>
      )}
    </article>
  );
}
