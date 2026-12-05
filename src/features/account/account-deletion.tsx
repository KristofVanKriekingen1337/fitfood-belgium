import { useMutation } from "@tanstack/react-query";
import { useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button, Notice } from "@/shared/ui";
import { deleteOwnAccount } from "./api";

export function AccountDeletion() {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const descriptionId = useId();
  const deletion = useMutation({ mutationFn: deleteOwnAccount });

  if (import.meta.env.VITE_ENABLE_ACCOUNT_DELETION !== "true") return null;

  return (
    <section
      className="panel form-panel"
      aria-label={t("privacy.deleteAccount")}
    >
      <Button
        ref={trigger}
        variant="outline"
        className="account-delete-action"
        aria-haspopup="dialog"
        disabled={deletion.isSuccess}
        onClick={() => {
          deletion.reset();
          dialog.current?.showModal();
        }}
      >
        {t("privacy.deleteAccount")}
      </Button>
      <dialog
        ref={dialog}
        className="panel account-deletion-dialog"
        aria-label={t("privacy.deletionTitle")}
        aria-describedby={descriptionId}
        onClose={() => trigger.current?.focus()}
        onCancel={(event) => {
          if (deletion.isPending) event.preventDefault();
        }}
      >
        <div className="form-stack">
          <h2>{t("privacy.deletionTitle")}</h2>
          <p id={descriptionId}>{t("privacy.deletionHelp")}</p>
          {deletion.isError && (
            <Notice tone="error">{t(deletion.error.message)}</Notice>
          )}
          {deletion.isSuccess && <Notice>{t("privacy.deletionDone")}</Notice>}
          <div className="actions">
            <Button
              variant="outline"
              disabled={deletion.isPending}
              onClick={() => dialog.current?.close()}
            >
              {t(deletion.isSuccess ? "common.close" : "common.cancel")}
            </Button>
            {!deletion.isSuccess && (
              <Button
                variant="outline"
                className="account-delete-action"
                disabled={deletion.isPending}
                onClick={() => deletion.mutate()}
              >
                {t(
                  deletion.isPending
                    ? "privacy.deletingAccount"
                    : "privacy.deleteAccount",
                )}
              </Button>
            )}
          </div>
        </div>
      </dialog>
    </section>
  );
}
