import { useTranslation } from "react-i18next";
import { Link } from "react-router";

const sections = [
  { id: "overview", path: "", label: "coaching.traineeOverview" },
  { id: "progress", path: "/progress", label: "reporting.title" },
  { id: "body", path: "/progress?tab=body", label: "reporting.body" },
  { id: "chat", path: "?tab=chat", label: "coaching.conversation" },
  { id: "videos", path: "?tab=videos", label: "coaching.videoFeedback" },
  { id: "notes", path: "?tab=notes", label: "coaching.notes" },
] as const;

export function TraineeNavigation({
  relationship,
  active,
}: {
  relationship: string;
  active: (typeof sections)[number]["id"];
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
