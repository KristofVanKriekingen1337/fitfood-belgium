import {
  Award,
  CalendarCheck,
  Check,
  ClipboardList,
  Crown,
  Dumbbell,
  Footprints,
  LockKeyhole,
  Sparkles,
  Trophy,
  Utensils,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/shared/ui";
import type { Achievement } from "./api";
import { xpPerLevel, type achievementStats } from "./achievement-stats";
import "./fancy-achievements.css";

const symbols: Record<string, LucideIcon> = {
  first_workout: Footprints,
  ten_workouts: Dumbbell,
  hundred_workouts: Crown,
  first_program: ClipboardList,
  first_meal: Utensils,
  ten_habit_days: CalendarCheck,
};

function TrophyEmblem() {
  return (
    <div className="badge-emblem" aria-hidden="true">
      <div className="badge-gem">
        <Trophy strokeWidth={1.8} />
      </div>
      <Sparkles />
      <Sparkles />
    </div>
  );
}

export function AchievementInvite({
  pending,
  enable,
}: {
  pending: boolean;
  enable: () => void;
}) {
  const { t } = useTranslation();
  return (
    <section className="panel badge-banner badge-invite">
      <TrophyEmblem />
      <div>
        <h2>{t("engagement.earnBadges")}</h2>
        <p>{t("engagement.optIn", { xp: xpPerLevel })}</p>
        <Button disabled={pending} onClick={enable}>
          <Sparkles size={18} aria-hidden="true" />
          {t("engagement.on")}
        </Button>
      </div>
    </section>
  );
}

type Filter = "allBadges" | "unlocked" | "locked";

export function FancyAchievements({
  rows,
  stats,
}: {
  rows: Achievement[];
  stats: ReturnType<typeof achievementStats>;
}) {
  const { t, i18n } = useTranslation();
  const [filter, setFilter] = useState<Filter>("allBadges");
  const { level, levelProgress, xp, unlocked, locked } = stats;
  const number = new Intl.NumberFormat(i18n.language).format;
  const counts = { allBadges: rows.length, unlocked, locked };
  const visible = rows.filter(
    (row) => filter === "allBadges" || row.unlocked === (filter === "unlocked"),
  );
  if (!rows.length)
    return <p className="panel muted">{t("engagement.noBadges")}</p>;
  return (
    <>
      <section className="panel badge-banner">
        <TrophyEmblem />
        <div className="badge-level">
          <h2>{t("engagement.level", { level })}</h2>
          <progress
            aria-label={t("engagement.levelProgress")}
            value={levelProgress}
            max={xpPerLevel}
          />
          <p>
            {locked
              ? t("engagement.nextLevel", {
                  xp: xpPerLevel - levelProgress,
                  level: level + 1,
                })
              : t("engagement.allEarned")}
          </p>
        </div>
        <dl>
          <div>
            <dt>
              <Zap aria-hidden="true" size={18} />
              {t("engagement.totalXp")}
            </dt>
            <dd>{number(xp)}</dd>
          </div>
          <div>
            <dt>
              <Award aria-hidden="true" size={18} />
              {t("engagement.unlocked")}
            </dt>
            <dd>
              {unlocked} <span>/ {rows.length}</span>
            </dd>
          </div>
        </dl>
      </section>
      <div className="actions badge-filters">
        {(["allBadges", "unlocked", "locked"] as const).map((value) => (
          <Button
            variant="outline"
            aria-pressed={filter === value}
            key={value}
            onClick={() => setFilter(value)}
          >
            {t("engagement." + value)} ({counts[value]})
          </Button>
        ))}
      </div>
      {!visible.length && (
        <p role="status" className="panel muted">
          {t(
            filter === "locked"
              ? "engagement.allEarned"
              : "engagement.noneEarned",
          )}
        </p>
      )}
      <div className="badge-collection">
        {visible.map((item) => {
          const Icon = symbols[item.id] ?? Award;
          const StateIcon = item.unlocked ? Check : LockKeyhole;
          const title = t("engagement." + item.id);
          const value = Math.min(item.progress, item.threshold);
          return (
            <article
              className="panel badge-card"
              key={item.id}
              data-earned={item.unlocked}
            >
              <header>
                <div className="badge-gem">
                  <Icon aria-hidden="true" />
                </div>
                <span className="badge-state">
                  <StateIcon size={15} aria-hidden="true" />
                  {t(
                    item.unlocked ? "engagement.unlocked" : "engagement.locked",
                  )}
                </span>
              </header>
              <div>
                <h2>{title}</h2>
                <p>
                  {t("engagement.criteria." + item.id, {
                    count: item.threshold,
                    defaultValue: "",
                  })}
                </p>
              </div>
              <footer>
                <div>
                  <strong>
                    <Zap size={16} aria-hidden="true" />
                    {t("engagement.xp", {
                      count: item.unlocked ? item.earned_xp : item.points,
                    })}
                  </strong>
                  <span>
                    {number(value)} / {number(item.threshold)}
                  </span>
                </div>
                <progress
                  aria-label={title + " · " + t("engagement.current")}
                  value={value}
                  max={item.threshold}
                />
              </footer>
            </article>
          );
        })}
      </div>
    </>
  );
}
