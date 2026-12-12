import { zodResolver } from "@hookform/resolvers/zod";
import { Palette, ShieldCheck, UserRound } from "lucide-react";
import { lazy, Suspense, useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { z } from "zod";
import type { AppearanceTheme } from "@/shared/appearance-theme";
import { languageFor, setLanguage } from "@/shared/i18n";
import { Avatar, Button, Field, Notice, Select, Spinner } from "@/shared/ui";
import { saveProfile } from "./api";
import type { OwnProfile, ProfileValues } from "./api";
import { AppearancePreference } from "./appearance-preference";
import { MenuVisibility } from "./menu-visibility";
import "./profile.css";

const PrivacySettings = lazy(() =>
  import("./privacy-settings").then(({ PrivacySettings }) => ({
    default: PrivacySettings,
  })),
);

const sections = [
  { id: "profile", label: "account.title", Icon: UserRound },
  { id: "appearance", label: "account.appearance", Icon: Palette },
  { id: "privacy", label: "privacy.title", Icon: ShieldCheck },
] as const;
type ProfileTab = (typeof sections)[number]["id"];

const timezones = Array.from(
  new Set(["Europe/Brussels", "UTC", ...Intl.supportedValuesOf("timeZone")]),
).sort();
const profileSchema = z.object({
  username: z.string().regex(/^[a-z0-9_]{3,24}$/, "account.usernameHint"),
  displayName: z
    .string()
    .trim()
    .min(2, "account.invalidName")
    .max(60, "account.invalidName"),
  language: z.enum(["en", "nl"]),
  timezone: z
    .string()
    .refine((value) => timezones.includes(value), "account.invalidTimezone"),
  units: z.enum(["metric", "imperial"]),
  avatar: z.enum(["bolt", "peak", "orbit"]),
  adult: z.boolean(),
});

export function ProfilePage({
  profile,
  theme = "basic",
  onSaved,
}: {
  profile?: OwnProfile;
  theme?: AppearanceTheme;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  if (!profile) {
    return (
      <div className="auth-form">
        <div className="auth-heading">
          <h1>{t("account.onboard")}</h1>
          <p>{t("account.onboardText")}</p>
        </div>
        <ProfileForm onSaved={onSaved} />
      </div>
    );
  }
  return <ProfileSettings profile={profile} theme={theme} onSaved={onSaved} />;
}

function ProfileSettings({
  profile,
  theme,
  onSaved,
}: {
  profile: OwnProfile;
  theme: AppearanceTheme;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tabsId = useId();
  const tabs = useRef<Partial<Record<ProfileTab, HTMLButtonElement | null>>>(
    {},
  );
  const selected =
    sections.find(({ id }) => id === params.get("tab"))?.id ?? "profile";
  const fancy = theme === "fancy";

  function selectTab(tab: ProfileTab, replace = false) {
    if (tab === selected) return;
    const next = new URLSearchParams(params);
    if (tab === "profile") next.delete("tab");
    else next.set("tab", tab);
    setParams(next, { replace });
  }

  return (
    <div
      className={
        fancy ? "page-stack fancy-workspace fancy-profile" : "page-stack"
      }
    >
      <header className={fancy ? "page-heading fancy-title" : "page-heading"}>
        {fancy && (
          <span>
            <UserRound size={25} aria-hidden="true" />
          </span>
        )}
        <div>
          <h1>{t("account.title")}</h1>
          <p>{t("account.subtitle")}</p>
        </div>
      </header>
      <div
        role="tablist"
        aria-label={t("account.profileSections")}
        className="profile-tabs"
      >
        {sections.map(({ id, label, Icon }, index) => (
          <Button
            key={id}
            id={tabsId + "-tab-" + id}
            ref={(button) => {
              tabs.current[id] = button;
            }}
            role="tab"
            variant="outline"
            aria-selected={selected === id}
            aria-controls={tabsId + "-panel-" + id}
            tabIndex={selected === id ? 0 : -1}
            onClick={() => selectTab(id)}
            onKeyDown={(event) => {
              if (event.altKey || event.ctrlKey || event.metaKey) return;
              const last = sections.length - 1;
              let next: number;
              switch (event.key) {
                case "ArrowLeft":
                  next = index === 0 ? last : index - 1;
                  break;
                case "ArrowRight":
                  next = index === last ? 0 : index + 1;
                  break;
                case "Home":
                  next = 0;
                  break;
                case "End":
                  next = last;
                  break;
                default:
                  return;
              }
              const tab = sections[next]?.id;
              if (!tab) return;
              event.preventDefault();
              selectTab(tab, true);
              tabs.current[tab]?.focus();
            }}
          >
            <Icon size={17} aria-hidden="true" />
            {t(label)}
          </Button>
        ))}
      </div>
      {sections.map(({ id }) => (
        <div
          key={id}
          id={tabsId + "-panel-" + id}
          role="tabpanel"
          aria-labelledby={tabsId + "-tab-" + id}
          hidden={selected !== id}
          tabIndex={0}
        >
          {id === "profile" && (
            <ProfileForm profile={profile} onSaved={onSaved} />
          )}
          {id === "appearance" && (
            <div className="profile-appearance page-stack">
              <AppearancePreference saved={theme} />
              <MenuVisibility
                key={profile.user_id}
                saved={profile.hidden_menu_items ?? []}
                onSaved={onSaved}
              />
            </div>
          )}
          {id === "privacy" && selected === id && (
            <Suspense fallback={<Spinner />}>
              <PrivacySettings id={profile.user_id} />
            </Suspense>
          )}
        </div>
      ))}
    </div>
  );
}

function ProfileForm({
  profile,
  onSaved,
}: {
  profile?: OwnProfile;
  onSaved: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const [notice, setNotice] = useState<{ key: string; error?: boolean }>();
  const onboarding = !profile;
  const schema = onboarding
    ? profileSchema.refine((value) => value.adult, {
        path: ["adult"],
        message: "auth.eligibility",
      })
    : profileSchema;
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProfileValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      username: profile?.username ?? "",
      displayName: profile?.display_name ?? "",
      language: profile?.language ?? languageFor(i18n.language),
      timezone: profile?.timezone ?? "Europe/Brussels",
      units: profile?.units ?? "metric",
      avatar: profile?.avatar ?? "bolt",
      adult: false,
    },
  });

  async function submit(values: ProfileValues) {
    setNotice(undefined);
    try {
      await saveProfile(values, onboarding);
      setLanguage(values.language);
      await onSaved();
      setNotice({ key: "common.saved" });
    } catch (error) {
      const conflict =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23505";
      setNotice({
        key: conflict ? "account.usernameTaken" : "common.error",
        error: true,
      });
    }
  }

  return (
    <form
      className={onboarding ? "form-stack" : "panel form-stack form-panel"}
      onSubmit={handleSubmit(submit)}
      noValidate
    >
      <Field
        label={t("account.displayName")}
        autoComplete="nickname"
        error={errors.displayName?.message && t(errors.displayName.message)}
        {...register("displayName")}
      />
      <Field
        label={t("account.username")}
        autoComplete="username"
        hint={t("account.usernameHint")}
        error={errors.username?.message && t(errors.username.message)}
        {...register("username")}
      />
      <div className="form-grid">
        <Select label={t("common.language")} {...register("language")}>
          <option value="en">English</option>
          <option value="nl">Nederlands</option>
        </Select>
        <Select label={t("account.units")} {...register("units")}>
          <option value="metric">{t("account.metric")}</option>
          <option value="imperial">{t("account.imperial")}</option>
        </Select>
      </div>
      <Select label={t("account.timezone")} {...register("timezone")}>
        {timezones.map((timezone) => (
          <option key={timezone} value={timezone}>
            {timezone}
          </option>
        ))}
      </Select>
      <fieldset className="avatar-fieldset">
        <legend>{t("account.avatar")}</legend>
        <div className="avatar-options">
          {(["bolt", "peak", "orbit"] as const).map((avatar) => (
            <label key={avatar}>
              <input type="radio" value={avatar} {...register("avatar")} />
              <Avatar name={avatar} />
              <span>
                {t(
                  {
                    bolt: "account.avatarBolt",
                    peak: "account.avatarPeak",
                    orbit: "account.avatarOrbit",
                  }[avatar],
                )}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {onboarding && (
        <div>
          <label className="check-label">
            <input
              type="checkbox"
              {...register("adult")}
              aria-invalid={Boolean(errors.adult)}
              aria-describedby={errors.adult ? "adult-error" : undefined}
            />
            {t("account.adult")}
          </label>
          {errors.adult?.message && (
            <span id="adult-error" className="field-error">
              {t(errors.adult.message)}
            </span>
          )}
        </div>
      )}
      {notice && (
        <Notice tone={notice.error ? "error" : "info"}>{t(notice.key)}</Notice>
      )}
      <div>
        <Button type="submit" disabled={isSubmitting}>
          {t(
            isSubmitting
              ? "common.saving"
              : onboarding
                ? "account.continue"
                : "common.save",
          )}
        </Button>
      </div>
    </form>
  );
}
