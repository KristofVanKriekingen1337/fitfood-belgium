import { useTranslation } from "react-i18next";
import { Link } from "react-router";

const sections = [
  { id: "overview", path: "", label: "coaching.dash.overview" },
  { id: "progress", path: "/progress", label: "reporting.title" },
  { id: "training", path: "?tab=training", label: "reporting.training" },
  { id: "nutrition", path: "?tab=nutrition", label: "reporting.nutrition" },
  { id: "body", path: "/progress?tab=body", label: "reporting.body" },
  {
    id: "goalsHabits",
    path: "?tab=goalsHabits",
    label: "coaching.dash.goalsHabits",
  },
  { id: "chat", path: "?tab=chat", label: "coaching.conversation" },
  { id: "notes", path: "?tab=notes", label: "coaching.notes" },
] as const;

export function TraineeNavigation({
  relationship,
  active,
}: {
  relationship: string;
  active: string;
}) {
  const { t } = useTranslation();
  return (
    <nav className="actions" aria-label={t("coaching.traineeSections")}>
      {sections.map(({ id, path, label }) => (
        <Link
          key={id}
          className="button button-outline trainee-section"
          aria-current={active === id ? "page" : undefined}
          to={`/my-trainees/${relationship}${path}`}
        >
          {t(label)}
        </Link>
      ))}
    </nav>
  );
}
