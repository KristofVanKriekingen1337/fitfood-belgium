import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Button, Notice, Spinner, Textarea } from "@/shared/ui";
import type { Relationship } from "./api";
import {
  changeCoachingInfoShare,
  getCoachingInfo,
  getCoachingInfoShares,
  saveCoachingInfo,
} from "./feedback-api";
import type { CoachingInfoFields } from "./feedback-api";
import { coachingInfoSchema } from "./feedback-model";

const emptyInfo = { allergies: "", notes: "" };

export function FeedbackError({ retry }: { retry?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="actions">
      <Notice tone="error">{t("common.error")}</Notice>
      {retry && (
        <Button variant="outline" onClick={retry}>
          {t("common.retry")}
        </Button>
      )}
    </div>
  );
}

function CoachingInfoForm({
  owner,
  fields,
}: {
  owner: string;
  fields: CoachingInfoFields;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    defaultValues: fields,
    resolver: zodResolver(coachingInfoSchema),
  });
  const save = useMutation({
    mutationFn: (next: CoachingInfoFields) => saveCoachingInfo(owner, next),
    onSuccess: async (_result, next) => {
      reset(next);
      await client.invalidateQueries({ queryKey: ["my-coaching-info", owner] });
    },
  });
  return (
    <form
      className="form-stack"
      onSubmit={handleSubmit((next) => save.mutate(next))}
    >
      <Textarea
        label={t("coaching.allergies")}
        rows={2}
        maxLength={1000}
        error={errors.allergies ? t("coaching.invalidInfo") : undefined}
        {...register("allergies")}
      />
      <Textarea
        label={t("coaching.otherInfo")}
        rows={3}
        maxLength={3000}
        error={errors.notes ? t("coaching.invalidInfo") : undefined}
        {...register("notes")}
      />
      <div className="actions">
        <Button type="submit" disabled={save.isPending}>
          {t("common.save")}
        </Button>
      </div>
      {save.isError && <FeedbackError />}
      {save.isSuccess && <Notice>{t("coaching.infoSaved")}</Notice>}
    </form>
  );
}

export function MyCoachingInfo({
  actor,
  connections,
}: {
  actor: string;
  connections: Relationship[];
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const info = useQuery({
    queryKey: ["my-coaching-info", actor],
    queryFn: () => getCoachingInfo(actor),
  });
  const sharesKey = ["coaching-info-shares", actor];
  const shares = useQuery({
    queryKey: sharesKey,
    queryFn: getCoachingInfoShares,
  });
  const share = useMutation({
    mutationFn: ({
      relationship,
      sharing,
    }: {
      relationship: string;
      sharing: boolean;
    }) => changeCoachingInfoShare(relationship, sharing),
    onSettled: () => client.invalidateQueries({ queryKey: sharesKey }),
  });
  const trainers = connections.filter(
    (row) => row.trainee_id === actor && row.status === "accepted",
  );
  const [editing, setEditing] = useState(false);
  const hasInfo = Boolean(info.data?.allergies || info.data?.notes);

  return (
    <details className="panel coach-info">
      <summary>{t("coaching.myInfo")}</summary>
      <div className="form-stack">
        <p className="muted">{t("coaching.infoHelp")}</p>
        {info.isPending && <Spinner />}
        {info.isError && <FeedbackError retry={() => void info.refetch()} />}
        {info.isSuccess && (
          <>
            <Button
              variant="outline"
              aria-expanded={editing}
              onClick={() => setEditing(!editing)}
            >
              {t(editing ? "common.cancel" : "common.edit")}
            </Button>
            {editing ? (
              <CoachingInfoForm owner={actor} fields={info.data ?? emptyInfo} />
            ) : (
              hasInfo && (
                <dl className="coaching-text">
                  <dt>{t("coaching.allergies")}</dt>
                  <dd>{info.data?.allergies || "—"}</dd>
                  <dt>{t("coaching.otherInfo")}</dt>
                  <dd>{info.data?.notes || "—"}</dd>
                </dl>
              )
            )}
          </>
        )}
        <h3>{t("coaching.infoSharing")}</h3>
        {shares.isPending && <Spinner />}
        {shares.isError && (
          <FeedbackError retry={() => void shares.refetch()} />
        )}
        {share.isError && <FeedbackError />}
        {trainers.length === 0 && (
          <p className="muted">{t("coaching.shareNeedsTrainer")}</p>
        )}
        {shares.isSuccess &&
          trainers.map((trainer) => {
            const shared = shares.data.some(
              (row) => row.relationship_id === trainer.id,
            );
            const title = shared
              ? t("coaching.stopSharingInfo")
              : t("coaching.shareInfo");
            return (
              <div className="small-record heading-actions" key={trainer.id}>
                <div>
                  <strong>{trainer.display_name}</strong>
                  <p className="muted">
                    {t(shared ? "coaching.infoShared" : "coaching.infoPrivate")}
                  </p>
                </div>
                <Button
                  variant="outline"
                  aria-label={`${title} · ${trainer.display_name} (@${trainer.username})`}
                  disabled={share.isPending || (!shared && !hasInfo)}
                  onClick={() =>
                    share.mutate({ relationship: trainer.id, sharing: !shared })
                  }
                >
                  {title}
                </Button>
              </div>
            );
          })}
      </div>
    </details>
  );
}

export function SharedCoachingInfo({
  actor,
  relationship,
  trainee,
}: {
  actor: string;
  relationship: string;
  trainee: string;
}) {
  const { t } = useTranslation();
  const info = useQuery({
    queryKey: ["shared-coaching-info", actor, relationship, trainee],
    queryFn: () => getCoachingInfo(trainee),
    refetchInterval: 30000,
    gcTime: 0,
  });
  return (
    <section
      className="panel form-stack"
      aria-labelledby="shared-coaching-info"
    >
      <h2 id="shared-coaching-info">{t("coaching.sharedInfo")}</h2>
      {info.isPending && <Spinner />}
      {info.isError && <FeedbackError retry={() => void info.refetch()} />}
      {info.isSuccess &&
        (info.data?.allergies || info.data?.notes ? (
          <dl className="form-stack coaching-text">
            {info.data.allergies && (
              <div>
                <dt>
                  <strong>{t("coaching.allergies")}</strong>
                </dt>
                <dd>{info.data.allergies}</dd>
              </div>
            )}
            {info.data.notes && (
              <div>
                <dt>
                  <strong>{t("coaching.otherInfo")}</strong>
                </dt>
                <dd>{info.data.notes}</dd>
              </div>
            )}
          </dl>
        ) : (
          <p className="muted">{t("coaching.noSharedInfo")}</p>
        ))}
    </section>
  );
}
