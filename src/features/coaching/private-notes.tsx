import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Notice, Spinner } from "@/shared/ui";
import { coachingNotes, removeNote, saveNote } from "./api";
import type { PrivateNote } from "./api";
import { FeedbackError } from "./coaching-info";

export function PrivateNotes({
  actor,
  relationship,
}: {
  actor: string;
  relationship: string;
}) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const [editing, setEditing] = useState<PrivateNote>();
  const [deleting, setDeleting] = useState("");
  const [text, setText] = useState("");
  const queryKey = ["coaching-data", actor, relationship, "notes"];
  const notes = useQuery({
    queryKey,
    queryFn: () => coachingNotes(relationship),
  });
  const mutation = useMutation({
    mutationFn: (
      change: { remove: string } | { content: string; note?: string },
    ) =>
      "remove" in change
        ? removeNote(change.remove)
        : saveNote(relationship, change.content, change.note),
    onSuccess: async () => {
      setText("");
      setEditing(undefined);
      setDeleting("");
      await client.invalidateQueries({ queryKey });
    },
  });
  return (
    <section className="panel form-stack" aria-labelledby="private-notes">
      <h2 id="private-notes">{t("coaching.notes")}</h2>
      <p className="muted">{t("coaching.notesHelp")}</p>
      {notes.isPending && <Spinner />}
      {notes.isError && <FeedbackError retry={() => void notes.refetch()} />}
      {notes.isSuccess && (
        <form
          className="form-stack"
          onSubmit={(event) => {
            event.preventDefault();
            if (text.trim())
              mutation.mutate({ content: text.trim(), note: editing?.id });
          }}
        >
          <div className="field">
            <label htmlFor="private-note">{t("coaching.note")}</label>
            <textarea
              id="private-note"
              rows={3}
              maxLength={2000}
              value={text}
              onChange={(event) => setText(event.target.value)}
              required
            />
          </div>
          <div className="actions">
            <Button type="submit" disabled={mutation.isPending}>
              {t(editing ? "common.save" : "coaching.addNote")}
            </Button>
            {editing && (
              <Button
                variant="ghost"
                onClick={() => {
                  setEditing(undefined);
                  setText("");
                }}
              >
                {t("common.cancel")}
              </Button>
            )}
          </div>
        </form>
      )}
      {mutation.isError && <Notice tone="error">{t("common.error")}</Notice>}
      {notes.data?.length === 0 && (
        <p className="muted">{t("coaching.noNotes")}</p>
      )}
      {notes.data?.map((note) => (
        <article className="small-record heading-actions" key={note.id}>
          <div>
            <p>{note.body}</p>
            <small className="muted">
              {new Date(note.created_at).toLocaleString(i18n.language)}
              {note.edited_at &&
                " · " +
                  t("coaching.dash.edited") +
                  " " +
                  new Date(note.edited_at).toLocaleString(i18n.language)}
            </small>
          </div>
          {deleting === note.id ? (
            <div className="actions">
              <span>{t("coaching.deleteNote")}</span>
              <Button
                variant="outline"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate({ remove: note.id })}
              >
                {t("common.delete")}
              </Button>
              <Button variant="ghost" onClick={() => setDeleting("")}>
                {t("common.cancel")}
              </Button>
            </div>
          ) : (
            <div className="actions">
              <Button
                variant="ghost"
                onClick={() => {
                  setEditing(note);
                  setText(note.body);
                }}
              >
                {t("common.edit")}
              </Button>
              <Button variant="ghost" onClick={() => setDeleting(note.id)}>
                {t("common.delete")}
              </Button>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
