import { ClipboardDialog, DialogButtons } from "@/components/clipboard-dialog";

interface Props {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  busy?: boolean;
  tone?: "danger" | "default";
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}

// "Are you sure?" dialog. Opens above other dialogs (e.g. the players table).
export function ConfirmActionModal({
  title,
  message,
  confirmLabel,
  cancelLabel,
  busy = false,
  tone = "danger",
  onConfirm,
  onClose,
}: Props) {
  return (
    <ClipboardDialog
      role="alertdialog"
      title={title}
      busy={busy}
      onClose={onClose}
      maxWidth={420}
      closeOnBackdrop
      inFront
      footer={
        <DialogButtons
          busy={busy}
          tone={tone === "danger" ? "red" : "blue"}
          label={confirmLabel}
          busyLabel="Working..."
          cancelLabel={cancelLabel}
          focusMain
          onCancel={onClose}
          onConfirm={() => void onConfirm()}
        />
      }
    >
      <p>{message}</p>
    </ClipboardDialog>
  );
}
