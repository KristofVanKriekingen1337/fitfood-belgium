import type { Session } from "@supabase/supabase-js";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { getAccount, getProfile } from "@/features/account/api";
import { ProfilePage } from "@/features/account/profile-page";
import { AuthLayout, AuthPage } from "@/features/auth/auth-page";
import {
  finishRecovery,
  isRecovering,
  restoreSession,
} from "@/features/auth/session";
import { Dashboard } from "@/features/dashboard/dashboard";
import { appearanceTheme } from "@/shared/appearance-theme";
import type { AppearanceTheme } from "@/shared/appearance-theme";
import { supabase } from "@/shared/backend";
import { setLanguage } from "@/shared/i18n";
import { Button, Notice, Spinner } from "@/shared/ui";
import { NotFound, Shell } from "./shell";

const FancyOverview = lazy(() =>
  import("@/features/dashboard/fancy-overview").then((module) => ({
    default: module.FancyOverview,
  })),
);
const TrainerPage = lazy(() =>
  import("@/features/account/trainer-page").then((module) => ({
    default: module.TrainerPage,
  })),
);
const AdminPage = lazy(() =>
  import("@/features/account/admin-page").then((module) => ({
    default: module.AdminPage,
  })),
);
const FoodPage = lazy(() =>
  import("@/features/food/food-page").then((module) => ({
    default: module.FoodPage,
  })),
);
const DiaryPage = lazy(() =>
  import("@/features/nutrition/diary-page").then((module) => ({
    default: module.DiaryPage,
  })),
);
const MealsPage = lazy(() =>
  import("@/features/nutrition/meals-page").then((module) => ({
    default: module.MealsPage,
  })),
);
const HabitsPage = lazy(() =>
  import("@/features/habits/habits-page").then((module) => ({
    default: module.HabitsPage,
  })),
);
const ExercisesPage = lazy(() =>
  import("@/features/training/exercises-page").then((module) => ({
    default: module.ExercisesPage,
  })),
);
const ProgramsPage = lazy(() =>
  import("@/features/training/programs-page").then((module) => ({
    default: module.ProgramsPage,
  })),
);
const WorkoutsPage = lazy(() =>
  import("@/features/training/workouts-page").then((module) => ({
    default: module.WorkoutsPage,
  })),
);
const WorkoutPage = lazy(() =>
  import("@/features/training/workout-page").then((module) => ({
    default: module.WorkoutPage,
  })),
);
const CoachingPage = lazy(() =>
  import("@/features/coaching/coaching-page").then((module) => ({
    default: module.CoachingPage,
  })),
);
const TraineePage = lazy(() =>
  import("@/features/coaching/trainee-page").then((module) => ({
    default: module.TraineePage,
  })),
);
const MyTraineesPage = lazy(() =>
  import("@/features/coaching/my-trainees-page").then((module) => ({
    default: module.MyTraineesPage,
  })),
);
const TraineeWorkoutPage = lazy(() =>
  import("@/features/coaching/trainee-workout-page").then((module) => ({
    default: module.TraineeWorkoutPage,
  })),
);
const TraineeReportsPage = lazy(() =>
  import("@/features/coaching/trainee-reports-page").then((module) => ({
    default: module.TraineeReportsPage,
  })),
);
const NotificationsPage = lazy(() =>
  import("@/features/coaching/notifications-page").then((module) => ({
    default: module.NotificationsPage,
  })),
);
const ReportsPage = lazy(() =>
  import("@/features/reporting/reports-page").then((module) => ({
    default: module.ReportsPage,
  })),
);
const GoalsPage = lazy(() =>
  import("@/features/engagement/engagement-page").then((module) => ({
    default: module.GoalsPage,
  })),
);
const AchievementsPage = lazy(() =>
  import("@/features/engagement/engagement-page").then((module) => ({
    default: module.AchievementsPage,
  })),
);
function LegacyTraineeRoute() {
  const { pathname, search } = useLocation();
  return (
    <Navigate
      to={pathname.replace(/^\/coaching(?=\/)/, "/my-trainees") + search}
      replace
    />
  );
}

function SignedIn({
  id,
  theme,
  onLogout,
}: {
  id: string;
  theme: AppearanceTheme;
  onLogout: () => void;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const account = useQuery({
    queryKey: ["account", id],
    queryFn: getAccount,
    refetchInterval: 30000,
  });
  const profile = useQuery({
    queryKey: ["profile", id],
    queryFn: () => getProfile(id),
    enabled: account.data?.status === "active",
  });
  const profileLanguage = profile.data?.language;
  useEffect(() => {
    if (profileLanguage) setLanguage(profileLanguage);
  }, [profileLanguage]);
  const save = async () => {
    await client.invalidateQueries({ queryKey: ["account", id] });
    await client.invalidateQueries({ queryKey: ["profile", id] });
  };
  if (
    account.isError ||
    (account.data?.status === "active" && profile.isError)
  ) {
    return (
      <AuthLayout>
        <div className="auth-form form-stack">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button onClick={() => void save()}>{t("common.retry")}</Button>
          <Button variant="outline" onClick={onLogout}>
            {t("auth.signOut")}
          </Button>
        </div>
      </AuthLayout>
    );
  }
  if (
    account.isPending ||
    (account.data.status === "active" && profile.isPending)
  ) {
    return (
      <AuthLayout>
        <Spinner />
      </AuthLayout>
    );
  }
  if (account.data.status === "onboarding") {
    return (
      <AuthLayout>
        <ProfilePage onSaved={save} />
      </AuthLayout>
    );
  }
  if (account.data.status !== "active" || !profile.data) {
    return (
      <AuthLayout>
        <div className="auth-form form-stack">
          <h1>{t("account.inactive")}</h1>
          <p>{t("account.inactiveText")}</p>
          <Button variant="outline" onClick={onLogout}>
            {t("auth.signOut")}
          </Button>
        </div>
      </AuthLayout>
    );
  }
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route
          element={
            <Shell
              account={account.data}
              profile={profile.data}
              onLogout={onLogout}
            />
          }
        >
          <Route
            index
            element={
              theme === "fancy" ? (
                <FancyOverview profile={profile.data} />
              ) : (
                <Dashboard profile={profile.data} />
              )
            }
          />
          <Route
            path="profile"
            element={
              <ProfilePage
                profile={profile.data}
                theme={theme}
                onSaved={save}
              />
            }
          />
          <Route
            path="foods"
            element={<FoodPage id={id} admin={account.data.admin} />}
          />
          <Route
            path="diary"
            element={<DiaryPage profile={profile.data} theme={theme} />}
          />
          <Route path="meals" element={<MealsPage id={id} />} />
          <Route
            path="habits"
            element={<HabitsPage profile={profile.data} theme={theme} />}
          />
          <Route
            path="exercises/:exerciseId?"
            element={
              <ExercisesPage
                admin={account.data.admin}
                id={id}
                canManage={account.data.admin || account.data.trainer}
                theme={theme}
              />
            }
          />
          <Route
            path="programs"
            element={<ProgramsPage profile={profile.data} theme={theme} />}
          />
          <Route path="workouts" element={<WorkoutsPage id={id} />} />
          <Route
            path="workouts/:id"
            element={<WorkoutPage profile={profile.data} theme={theme} />}
          />
          <Route
            path="coaching"
            element={
              <CoachingPage
                id={id}
                trainer={account.data.trainer}
                timezone={profile.data.timezone}
              />
            }
          />
          {account.data.trainer && (
            <>
              <Route
                path="my-trainees"
                element={<MyTraineesPage actor={id} />}
              />
              <Route
                path="my-trainees/:id"
                element={<TraineePage actor={id} />}
              />
              <Route
                path="my-trainees/:relation/workouts/:id"
                element={<TraineeWorkoutPage actor={id} />}
              />
              <Route
                path="my-trainees/:relation/progress"
                element={<TraineeReportsPage actor={id} />}
              />
              <Route
                path="coaching/:relation/*"
                element={<LegacyTraineeRoute />}
              />
            </>
          )}
          <Route
            path="notifications"
            element={<NotificationsPage id={id} theme={theme} />}
          />
          <Route
            path="progress"
            element={<ReportsPage profile={profile.data} theme={theme} />}
          />
          <Route
            path="goals"
            element={
              <GoalsPage
                id={id}
                theme={theme}
                timezone={profile.data.timezone}
              />
            }
          />
          <Route
            path="achievements"
            element={<AchievementsPage id={id} theme={theme} />}
          />
          <Route
            path="privacy"
            element={<Navigate to="/profile?tab=privacy" replace />}
          />
          <Route path="trainer-application" element={<TrainerPage id={id} />} />
          {account.data.admin && (
            <Route path="administration" element={<AdminPage actor={id} />} />
          )}
          <Route path="login" element={<Navigate to="/" replace />} />
          <Route path="register" element={<Navigate to="/" replace />} />
          <Route path="forgot-password" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

function SessionRoutes() {
  const { t } = useTranslation();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [callbackFailed, setCallbackFailed] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const actor = useRef<string | undefined>(undefined);
  const client = useQueryClient();

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    function update(next: Session | null) {
      if (actor.current !== next?.user.id) {
        client.clear();
        actor.current = next?.user.id;
      }
      setSession(next);
      setRecovery(isRecovering(next));
    }
    void restoreSession()
      .then(({ session: restored, callbackFailed: failed }) => {
        if (!active) return;
        update(restored);
        setCallbackFailed(failed);
        if (supabase) {
          const { data } = supabase.auth.onAuthStateChange((_event, next) =>
            update(next),
          );
          unsubscribe = () => data.subscription.unsubscribe();
        }
      })
      .catch(() => {
        if (active) setCallbackFailed(true);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [client]);

  async function logout() {
    setLogoutFailed(false);
    try {
      const { error } =
        (await supabase?.auth.signOut({ scope: "local" })) ?? {};
      if (error) throw error;
      finishRecovery();
    } catch {
      setLogoutFailed(true);
    }
  }

  if (!ready)
    return (
      <AuthLayout>
        <Spinner />
      </AuthLayout>
    );
  if (session && recovery)
    return <AuthPage mode="update" onRecovered={() => setRecovery(false)} />;
  if (session)
    return (
      <>
        {logoutFailed && <Notice tone="error">{t("common.error")}</Notice>}
        <SignedIn
          key={session.user.id}
          id={session.user.id}
          theme={appearanceTheme
            .catch("basic")
            .parse(session.user.user_metadata?.diary_theme)}
          onLogout={() => void logout()}
        />
      </>
    );

  return (
    <Routes>
      <Route
        path="register"
        element={<AuthPage key="register" mode="register" />}
      />
      <Route
        path="forgot-password"
        element={<AuthPage key="reset" mode="reset" />}
      />
      <Route
        path="*"
        element={
          <AuthPage key="login" mode="login" callbackFailed={callbackFailed} />
        }
      />
    </Routes>
  );
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15000, retry: 1 } },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <HashRouter>
        <SessionRoutes />
      </HashRouter>
    </QueryClientProvider>
  );
}
