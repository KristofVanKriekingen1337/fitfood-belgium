import { useQuery } from "@tanstack/react-query";
import {
  Award,
  Bell,
  BookOpen,
  ChartNoAxesCombined,
  ClipboardCheck,
  CookingPot,
  Dumbbell,
  History,
  LayoutGrid,
  ListChecks,
  LockKeyhole,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Target,
  UserRound,
  UsersRound,
  Utensils,
  Workflow,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet } from "react-router";
import type { Account, Profile } from "@/features/account/api";
import { unreadCount } from "@/features/coaching/api";
import { Avatar, Brand, Button, Notice } from "@/shared/ui";

const links = [
  { route: "/", icon: LayoutGrid, label: "nav.overview" },
  { route: "/diary", icon: BookOpen, label: "nutrition.title" },
  { route: "/foods", icon: Utensils, label: "food.title" },
  { route: "/meals", icon: CookingPot, label: "nutrition.meals" },
  { route: "/habits", icon: ListChecks, label: "habits.title" },
  { route: "/programs", icon: Workflow, label: "training.programs" },
  { route: "/workouts", icon: History, label: "training.workouts" },
  { route: "/exercises", icon: Dumbbell, label: "training.exercises" },
  { route: "/progress", icon: ChartNoAxesCombined, label: "reporting.title" },
  { route: "/goals", icon: Target, label: "engagement.goals" },
  { route: "/achievements", icon: Award, label: "engagement.achievements" },
  { route: "/coaching", icon: UsersRound, label: "coaching.title" },
  { route: "/notifications", icon: Bell, label: "coaching.notifications" },
  { route: "/profile", icon: UserRound, label: "nav.profile" },
  { route: "/privacy", icon: LockKeyhole, label: "privacy.title" },
  { route: "/trainer-application", icon: ClipboardCheck, label: "nav.trainer" },
  {
    route: "/administration",
    icon: ShieldCheck,
    label: "nav.administration",
    admin: true,
  },
];

export function Shell({
  account,
  profile,
  onLogout,
}: {
  account: Account;
  profile: Profile;
  onLogout: () => void;
}) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const notifications = useQuery({
    queryKey: ["notifications", profile.user_id, "unread"],
    queryFn: () => unreadCount(profile.user_id),
    refetchInterval: 60000,
  });

  return (
    <div className={"shell" + (collapsed ? " shell-collapsed" : "")}>
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main-content")?.focus();
        }}
      >
        {t("common.skip")}
      </a>
      <header className="mobile-header">
        <Link to="/" onClick={() => setMobileOpen(false)}>
          <Brand />
        </Link>
        <Button
          className="icon-button"
          variant="outline"
          aria-label={t(mobileOpen ? "common.close" : "common.menu")}
          aria-controls="app-navigation"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen(!mobileOpen)}
        >
          <Menu size={21} />
        </Button>
      </header>
      <aside
        className={"sidebar" + (mobileOpen ? " mobile-open" : "")}
        id="app-navigation"
      >
        <div className="sidebar-brand">
          <Link to="/">
            <Brand compact={collapsed} />
          </Link>
          <Button
            className="icon-button collapse-button"
            variant="ghost"
            aria-label={t(collapsed ? "common.expand" : "common.collapse")}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? (
              <PanelLeftOpen size={18} />
            ) : (
              <PanelLeftClose size={18} />
            )}
          </Button>
        </div>
        <nav aria-label={t("nav.main")}>
          <p className="nav-caption">{t("nav.main")}</p>
          {links
            .filter((item) => !item.admin || account.admin)
            .map(({ route, icon: Icon, label }) => (
              <NavLink
                key={route}
                to={route}
                aria-label={t(label)}
                title={collapsed ? t(label) : undefined}
                onClick={() => setMobileOpen(false)}
              >
                <Icon size={20} aria-hidden="true" />
                <span>{t(label)}</span>
                {route === "/notifications" && Boolean(notifications.data) && (
                  <span className="unread-count">{notifications.data}</span>
                )}
              </NavLink>
            ))}
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-profile">
            <Avatar name={profile.avatar} />
            <div>
              <strong>{profile.display_name}</strong>
              <small>@{profile.username}</small>
            </div>
          </div>
          <Button
            className="logout-button"
            variant="ghost"
            aria-label={t("auth.signOut")}
            title={collapsed ? t("auth.signOut") : undefined}
            onClick={onLogout}
          >
            <LogOut size={18} aria-hidden="true" />
            <span>{t("auth.signOut")}</span>
          </Button>
        </div>
      </aside>
      <main className="workspace-main" id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}

export function NotFound() {
  const { t } = useTranslation();
  return (
    <section className="page-stack">
      <Notice>{t("nav.notFound")}</Notice>
      <Link className="text-link" to="/">
        {t("nav.return")}
      </Link>
    </section>
  );
}
