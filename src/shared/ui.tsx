import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { clsx } from "clsx";
import {
  ChevronDown,
  Globe2,
  LoaderCircle,
  Mountain,
  Orbit,
  Zap,
} from "lucide-react";
import { useId } from "react";
import type { ComponentProps, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { twMerge } from "tailwind-merge";
import { languageFor, setLanguage } from "./i18n";

const button = cva("button", {
  variants: {
    variant: {
      primary: "button-primary",
      outline: "button-outline",
      ghost: "button-ghost",
    },
  },
  defaultVariants: { variant: "primary" },
});

export function Button({
  variant,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & VariantProps<typeof button>) {
  return (
    <button
      type={type}
      className={twMerge(clsx(button({ variant }), className))}
      {...props}
    />
  );
}

export function Field({
  label,
  error,
  hint,
  id: explicitId,
  ...props
}: ComponentProps<"input"> & { label: string; error?: string; hint?: string }) {
  const generatedId = useId();
  const id = explicitId ?? generatedId;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        {...props}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? id + "-help" : undefined}
      />
      {error || hint ? (
        <span id={id + "-help"} className={error ? "field-error" : "muted"}>
          {error ?? hint}
        </span>
      ) : null}
    </div>
  );
}

export function Select({
  label,
  className,
  id: explicitId,
  ...props
}: ComponentProps<"select"> & { label: string }) {
  const generatedId = useId();
  const id = explicitId ?? generatedId;
  return (
    <div className={clsx("field", className)}>
      <label htmlFor={id}>{label}</label>
      <div className="select-wrap">
        <select {...props} id={id} />
        <ChevronDown size={16} aria-hidden="true" />
      </div>
    </div>
  );
}

export function Textarea({
  label,
  error,
  ...props
}: ComponentProps<"textarea"> & { label: string; error?: string }) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea
        {...props}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? id + "-error" : undefined}
      />
      {error && (
        <span id={id + "-error"} className="field-error">
          {error}
        </span>
      )}
    </div>
  );
}

export function Notice({
  children,
  tone = "info",
}: {
  children: ReactNode;
  tone?: "info" | "error";
}) {
  return (
    <p
      className={clsx("notice", tone === "error" && "notice-error")}
      role={tone === "error" ? "alert" : "status"}
    >
      {children}
    </p>
  );
}

export function Spinner() {
  const { t } = useTranslation();
  return (
    <div className="loading" role="status">
      <LoaderCircle aria-hidden="true" size={20} />
      {t("common.loading")}
    </div>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="brand" role="img" aria-label={t("brand")}>
      <span className="brand-mark">
        <Zap
          aria-hidden="true"
          size={24}
          strokeWidth={2.5}
          fill="currentColor"
        />
      </span>
      {!compact && (
        <span aria-hidden="true" className="wordmark">
          FITFOOD<small>BELGIUM</small>
        </span>
      )}
    </span>
  );
}

export function LanguageSwitch() {
  const { i18n, t } = useTranslation();
  const current = languageFor(i18n.language);
  return (
    <div className="language-control">
      <Globe2 size={17} aria-hidden="true" />
      <select
        aria-label={t("common.language")}
        value={current}
        onChange={(event) => setLanguage(languageFor(event.target.value))}
      >
        <option value="en">English</option>
        <option value="nl">Nederlands</option>
      </select>
      <ChevronDown size={14} aria-hidden="true" />
    </div>
  );
}

const avatars = { bolt: Zap, peak: Mountain, orbit: Orbit };
export type AvatarName = keyof typeof avatars;

export function Avatar({ name }: { name: AvatarName }) {
  const Icon = avatars[name];
  return (
    <span aria-hidden="true" className="avatar">
      <Icon size={18} />
    </span>
  );
}
