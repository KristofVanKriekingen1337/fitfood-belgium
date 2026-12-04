import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { Button, Field, Notice, Spinner } from "@/shared/ui";
import { applyAsTrainer, listApplications, statusLabel } from "./api";
import type { ApplicationValues } from "./api";

const description = z
  .string()
  .trim()
  .min(3, "account.trainerRequired")
  .max(1000, "account.trainerRequired");
const website = z
  .string()
  .trim()
  .max(500, "account.trainerInvalidWebsite")
  .refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return (
        ["http:", "https:"].includes(url.protocol) &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }, "account.trainerInvalidWebsite");
const schema = z.object({
  biography: description,
  specialties: description,
  qualifications: description,
  experience: description,
  motivation: description,
  website,
});
const descriptions = [
  ["biography", "account.trainerBio"],
  ["specialties", "account.trainerSpecialties"],
  ["qualifications", "account.trainerQualifications"],
  ["experience", "account.trainerExperience"],
  ["motivation", "account.trainerMotivation"],
] as const;

export function TrainerPage({ id }: { id: string }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const key = ["applications", id];
  const query = useQuery({
    queryKey: key,
    queryFn: () => listApplications(0, id),
  });
  const submit = useMutation({
    mutationFn: applyAsTrainer,
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
  const {
    handleSubmit,
    register,
    formState: { errors },
  } = useForm<ApplicationValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      biography: "",
      specialties: "",
      qualifications: "",
      experience: "",
      motivation: "",
      website: "",
    },
  });
  const current = query.data?.[0];
  return (
    <div className="page-stack">
      <header className="page-heading">
        <h1>{t("account.trainerTitle")}</h1>
        <p>{t("account.trainerText")}</p>
      </header>
      {query.isPending && <Spinner />}
      {query.isError && (
        <div className="form-stack">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {submit.isSuccess && <Notice>{t("account.trainerSubmitted")}</Notice>}
      {current && <Notice>{t(statusLabel[current.status])}</Notice>}
      {query.isSuccess &&
        current?.status !== "pending" &&
        current?.status !== "approved" && (
          <form
            className="panel form-panel form-stack"
            noValidate
            onSubmit={handleSubmit((values) => submit.mutate(values))}
          >
            {descriptions.map(([name, label]) => (
              <div className="field" key={name}>
                <label htmlFor={name}>{t(label)}</label>
                <textarea
                  rows={3}
                  id={name}
                  {...register(name)}
                  aria-invalid={Boolean(errors[name])}
                  aria-describedby={errors[name] ? name + "-error" : undefined}
                />
                {errors[name]?.message && (
                  <span className="field-error" id={name + "-error"}>
                    {t(errors[name].message)}
                  </span>
                )}
              </div>
            ))}
            <Field
              label={t("account.trainerWebsite")}
              type="url"
              hint={t("common.optional")}
              error={errors.website?.message && t(errors.website.message)}
              {...register("website")}
            />
            {submit.isError && (
              <Notice tone="error">{t("common.error")}</Notice>
            )}
            <div>
              <Button type="submit" disabled={submit.isPending}>
                {t(
                  submit.isPending ? "common.saving" : "account.trainerSubmit",
                )}
              </Button>
            </div>
          </form>
        )}
    </div>
  );
}
