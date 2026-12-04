import { zodResolver } from "@hookform/resolvers/zod";
import { Activity, Dumbbell, LockKeyhole, Utensils } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { z } from "zod";
import { backend, result, supabase } from "@/shared/backend";
import { Brand, Button, Field, LanguageSwitch, Notice } from "@/shared/ui";
import { authEntryUrl, finishRecovery } from "./session";

type Mode = "login" | "register" | "reset" | "update";
type Values = { email?: string; password?: string };

const email = z.email("auth.invalidEmail");
const newPassword = z
  .string()
  .min(12, "auth.invalidPassword")
  .max(72, "auth.invalidPassword");
const schemas = {
  login: z.object({
    email,
    password: z.string().min(1, "auth.missingPassword"),
  }),
  register: z.object({ email, password: newPassword }),
  reset: z.object({ email }),
  update: z.object({ password: newPassword }),
};

const headings = {
  login: ["auth.loginTitle", "auth.loginText", "auth.login"],
  register: ["auth.registerTitle", "auth.registerText", "auth.register"],
  reset: ["auth.resetTitle", "auth.resetText", "auth.resetRequest"],
  update: ["auth.updateTitle", "auth.updateText", "auth.update"],
} as const;

const providers = [
  {
    key: "google",
    label: "auth.providerGoogle",
    enabled: import.meta.env.VITE_ENABLE_GOOGLE === "true",
  },
  {
    key: "discord",
    label: "auth.providerDiscord",
    enabled: import.meta.env.VITE_ENABLE_DISCORD === "true",
  },
] as const;

export function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="auth-page">
      <header className="auth-header">
        <Brand />
        <LanguageSwitch />
      </header>
      <main className="auth-frame">
        <section className="auth-hero" aria-label={t("brand")}>
          <div className="hero-copy">
            <h2>{t("auth.heroTitle")}</h2>
            <p>{t("auth.heroText")}</p>
            <ul className="hero-features">
              <li>
                <Utensils size={16} />
                {t("auth.nutrition")}
              </li>
              <li>
                <Dumbbell size={17} />
                {t("auth.training")}
              </li>
              <li>
                <Activity size={17} />
                {t("auth.progress")}
              </li>
            </ul>
          </div>
        </section>
        <section className="auth-panel">{children}</section>
      </main>
    </div>
  );
}

export function AuthPage({
  mode,
  callbackFailed = false,
  onRecovered,
}: {
  mode: Mode;
  callbackFailed?: boolean;
  onRecovered?: () => void;
}) {
  const { t } = useTranslation();
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [providerBusy, setProviderBusy] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver<Values, unknown, Values>(
      schemas[mode] as z.ZodType<Values, Values>,
    ),
    defaultValues: { email: "", password: "" },
  });
  const [title, subtitle, action] = headings[mode];

  async function submit(values: Values) {
    setMessage("");
    setFailure("");
    try {
      const { auth } = backend();
      const credentials = {
        email: values.email ?? "",
        password: values.password ?? "",
      };
      if (mode === "login") {
        await result(auth.signInWithPassword(credentials));
      } else if (mode === "register") {
        await result(
          auth.signUp({
            ...credentials,
            options: { emailRedirectTo: authEntryUrl() },
          }),
        );
        setMessage("auth.confirmEmail");
      } else if (mode === "reset") {
        await result(
          auth.resetPasswordForEmail(credentials.email, {
            redirectTo: authEntryUrl(),
          }),
        );
        setMessage("auth.resetSent");
      } else {
        await result(auth.updateUser({ password: credentials.password }));
        finishRecovery();
        onRecovered?.();
      }
    } catch {
      setFailure(mode === "login" ? "auth.invalidCredentials" : "common.error");
    }
  }

  async function external(provider: "google" | "discord") {
    setFailure("");
    setProviderBusy(true);
    try {
      await result(
        backend().auth.signInWithOAuth({
          provider,
          options: { redirectTo: authEntryUrl() },
        }),
      );
    } catch {
      setFailure("common.error");
      setProviderBusy(false);
    }
  }

  const canUseProviders =
    mode === "login" && providers.some(({ enabled }) => enabled);
  return (
    <AuthLayout>
      <div className="auth-form">
        <div className="auth-heading">
          <h1>{t(title)}</h1>
          <p>{t(subtitle)}</p>
        </div>
        {!supabase && (
          <Notice>
            <LockKeyhole size={16} aria-hidden="true" />
            {t("auth.setup")}
          </Notice>
        )}
        {callbackFailed && (
          <Notice tone="error">{t("auth.callbackError")}</Notice>
        )}
        {message && <Notice>{t(message)}</Notice>}
        {failure && <Notice tone="error">{t(failure)}</Notice>}
        <form className="form-stack" onSubmit={handleSubmit(submit)} noValidate>
          {mode !== "update" && (
            <Field
              label={t("auth.email")}
              type="email"
              autoComplete="email"
              error={errors.email?.message && t(errors.email.message)}
              {...register("email")}
            />
          )}
          {mode !== "reset" && (
            <Field
              label={t(
                mode === "update" ? "auth.newPassword" : "auth.password",
              )}
              type="password"
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              error={errors.password?.message && t(errors.password.message)}
              {...register("password")}
            />
          )}
          {mode === "login" && (
            <Link className="text-link form-link" to="/forgot-password">
              {t("auth.forgot")}
            </Link>
          )}
          <Button
            className="w-full"
            type="submit"
            disabled={!supabase || isSubmitting || providerBusy}
          >
            {t(isSubmitting ? "auth.busy" : action)}
          </Button>
        </form>
        {canUseProviders && (
          <div className="providers">
            <span className="divider">{t("auth.or")}</span>
            {providers
              .filter(({ enabled }) => enabled)
              .map(({ key, label }) => (
                <Button
                  key={key}
                  variant="outline"
                  disabled={!supabase || providerBusy || isSubmitting}
                  onClick={() => void external(key)}
                >
                  {t(label)}
                </Button>
              ))}
          </div>
        )}
        {mode !== "update" && (
          <div className="auth-footer">
            <Link
              className="text-link"
              to={mode === "login" ? "/register" : "/login"}
            >
              {t(mode === "login" ? "auth.register" : "auth.login")}
            </Link>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}
