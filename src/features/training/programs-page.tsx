import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import type { Profile } from "@/features/account/api";
import { Button, Notice, Spinner } from "@/shared/ui";
import { programs, removeProgram, saveProgram, startWorkout } from "./api";
import type { Program } from "./model";
import { ProgramEditor } from "./program-editor";

type Action =
  | { program: Program; kind: "archive" | "remove" | "copy" }
  | { program: Program; kind: "start"; template: string };

export function ProgramsPage({ profile }: { profile: Profile }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [offset, setOffset] = useState(0);
  const [archived, setArchived] = useState(false);
  const [editor, setEditor] = useState<"new" | Program>();
  const [confirmation, setConfirmation] = useState<Action>();
  const [details, setDetails] = useState("");
  const id = profile.user_id;
  const key = ["programs", id];
  const list = useQuery({
    queryKey: [...key, archived, offset],
    queryFn: () => programs(id, archived, offset),
  });
  const refresh = () => client.invalidateQueries({ queryKey: key });
  const mutation = useMutation({
    mutationFn: ({ program, ...action }: Action) => {
      if (action.kind === "start")
        return startWorkout(program.name, program.id, action.template);
      if (action.kind === "remove") return removeProgram(program.id);
      return saveProgram(
        program.name,
        program.description ?? "",
        program.templates,
        action.kind === "archive" ? program.id : undefined,
        action.kind === "archive",
      );
    },
    onSuccess: async (created, action) => {
      setConfirmation(undefined);
      if (action.kind === "start" && created) {
        await client.invalidateQueries({ queryKey: ["workouts", id] });
        void navigate("/workouts/" + created);
      } else {
        await refresh();
      }
    },
  });
  return (
    <div className="page-stack">
      <header className="page-heading heading-actions">
        <div>
          <h1>{t("training.programs")}</h1>
          <p>{t("training.programsText")}</p>
        </div>
        <Button onClick={() => setEditor("new")}>
          <Plus size={19} aria-hidden="true" />
          {t("training.newProgram")}
        </Button>
      </header>
      <div className="actions">
        <Button
          variant="outline"
          aria-pressed={!archived}
          onClick={() => {
            setOffset(0);
            setArchived(false);
          }}
        >
          {t("training.myPrograms")}
        </Button>
        <Button
          variant="outline"
          aria-pressed={archived}
          onClick={() => {
            setOffset(0);
            setArchived(true);
          }}
        >
          {t("training.archived")}
        </Button>
      </div>
      {editor && (
        <ProgramEditor
          key={editor === "new" ? "new" : editor.id}
          id={id}
          imperial={profile.units === "imperial"}
          current={editor === "new" ? undefined : editor}
          onSaved={refresh}
          onClose={() => setEditor(undefined)}
        />
      )}
      {list.isPending && <Spinner />}
      {list.isError && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void list.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {mutation.isError && <Notice tone="error">{t("common.error")}</Notice>}
      {list.isSuccess && !list.data.length && (
        <p className="muted">{t("training.noPrograms")}</p>
      )}
      {list.data?.map((row) => (
        <article key={row.id} className="panel form-stack">
          <div className="heading-actions">
            <div>
              <h2>{row.name}</h2>
              {row.description && <p className="muted">{row.description}</p>}
            </div>
            <Button
              variant="ghost"
              aria-expanded={details === row.id}
              onClick={() => setDetails(details === row.id ? "" : row.id)}
            >
              {t("training.templates")}
            </Button>
          </div>
          {details === row.id &&
            row.templates.map((template) => (
              <div key={template.id} className="small-record heading-actions">
                <h3>
                  {template.name}
                  {template.deload && (
                    <small className="muted"> · {t("training.deload")}</small>
                  )}
                </h3>
                {!archived && (
                  <Button
                    variant="outline"
                    disabled={mutation.isPending}
                    onClick={() =>
                      mutation.mutate({
                        kind: "start",
                        program: row,
                        template: template.id,
                      })
                    }
                  >
                    <Play size={16} aria-hidden="true" />
                    {t("training.start")}
                  </Button>
                )}
              </div>
            ))}
          {confirmation?.program.id === row.id ? (
            <div className="actions">
              <p>
                {t(
                  confirmation.kind === "archive"
                    ? "training.confirmArchive"
                    : "training.removeProgram",
                )}
              </p>
              <Button
                variant="outline"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate(confirmation)}
              >
                {t(
                  confirmation.kind === "archive"
                    ? "training.archive"
                    : "common.delete",
                )}
              </Button>
              <Button
                variant="ghost"
                onClick={() => setConfirmation(undefined)}
              >
                {t("common.cancel")}
              </Button>
            </div>
          ) : (
            <div className="actions">
              {!archived && (
                <Button variant="outline" onClick={() => setEditor(row)}>
                  {t("common.edit")}
                </Button>
              )}
              <Button
                variant="ghost"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate({ kind: "copy", program: row })}
              >
                {t("training.duplicate")}
              </Button>
              {!archived && (
                <Button
                  variant="ghost"
                  onClick={() =>
                    setConfirmation({ kind: "archive", program: row })
                  }
                >
                  {t("training.archive")}
                </Button>
              )}
              <Button
                variant="ghost"
                onClick={() =>
                  setConfirmation({ kind: "remove", program: row })
                }
              >
                {t("common.delete")}
              </Button>
            </div>
          )}
        </article>
      ))}
      {list.isSuccess && (offset > 0 || list.data.length === 24) && (
        <div className="actions">
          <Button
            variant="outline"
            disabled={!offset}
            onClick={() => setOffset(offset - 24)}
          >
            {t("common.previous")}
          </Button>
          <Button
            variant="outline"
            disabled={list.data.length !== 24 || offset >= 10000}
            onClick={() => setOffset(offset + 24)}
          >
            {t("common.next")}
          </Button>
        </div>
      )}
    </div>
  );
}
