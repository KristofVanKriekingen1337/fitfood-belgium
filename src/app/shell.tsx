import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  ClipboardCheck,
  LayoutGrid,
  LockKeyhole,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  UserRound,
  UsersRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet } from "react-router";
import type { Account, OwnProfile } from "@/features/account/api";
import { unreadCount } from "@/features/coaching/api";
import { optionalMenuItems } from "@/shared/menu-items";
import type { OptionalMenuItem } from "@/shared/menu-items";
import { Avatar, Brand, Button, Notice } from "@/shared/ui";

const links: {
  route: string;
  icon: LucideIcon;
  label: string;
  admin?: boolean;
  trainer?: boolean;
  menuItem?: OptionalMenuItem;
}[] = [
  { route: "/", icon: LayoutGrid, label: "nav.overview" },
  ...optionalMenuItems.map(({ id, icon, label }) => ({
    route: "/" + id,
    icon,
    label,
    menuItem: id,
  })),
  {
    route: "/my-trainees",
    icon: UsersRound,
    label: "coaching.myTrainees",
    trainer: true,
  },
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
  profile: OwnProfile;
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
            .filter(
              ({ admin, trainer, menuItem }) =>
                (!admin || account.admin) &&
                (!trainer || account.trainer) &&
                (!menuItem || !profile.hidden_menu_items?.includes(menuItem)),
            )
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
