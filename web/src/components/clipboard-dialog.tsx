import { useEffect, useId, type ReactNode } from "react";

import styles from "@/components/clipboard-dialog.module.css";
import "@/components/skeu-fonts.css";
import skeu from "@/components/skeu.module.css";

interface Props {
  title: string;
  // Small text beside the title, e.g. "12 records".
  badge?: string;
  // What the ✕ is called for screen readers; "Close <title>" when left out.
  closeLabel?: string;
  onClose: () => void;
  // Saving: ✕, Esc and a tap outside do nothing.
  busy?: boolean;
  children: ReactNode;
  // Stays in view under the scrolling part: the Cancel / save keys.
  footer?: ReactNode;
  maxWidth?: number;
  // The children bring their own scrolling part (with the .scroll class).
  bare?: boolean;
  // Forms stay open on a tap outside (only ✕, Cancel or Esc close them), so
  // nothing typed is lost. Read-only windows and confirmations pass true.
  closeOnBackdrop?: boolean;
  role?: "dialog" | "alertdialog";
  // Above another open dialog.
  inFront?: boolean;
}

// Dialogs on screen, the one in front last: Esc closes only that one.
const openDialogs: string[] = [];

// The app's dialog frame: a sheet of paper on a clipboard.
export function ClipboardDialog({
  title,
  badge,
  closeLabel = `Close ${title}`,
  onClose,
  busy = false,
  children,
  footer,
  maxWidth = 460,
  bare = false,
  closeOnBackdrop = false,
  role = "dialog",
  inFront = false,
}: Props) {
  const titleId = useId();

  useEffect(() => {
    openDialogs.push(titleId);
    return () => {
      openDialogs.splice(openDialogs.indexOf(titleId), 1);
    };
  }, [titleId]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy && openDialogs.at(-1) === titleId) onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [busy, onClose, titleId]);

  return (
    <div className={`${styles.shade} ${inFront ? styles.front : ""}`} onClick={closeOnBackdrop && !busy ? onClose : undefined}>
      <div
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        className={styles.board}
        style={{ maxWidth }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={`${styles.sheet} ${bare ? styles.whole : ""}`}>
          <div className={styles.head}>
            <h2 id={titleId}>{title}</h2>
            {badge && <p>{badge}</p>}
            <button type="button" onClick={onClose} disabled={busy} aria-label={closeLabel} className={styles.close}>
              ✕
            </button>
          </div>
          {bare ? children : <div className={styles.body}>{children}</div>}
          {footer && <div className={styles.foot}>{footer}</div>}
        </div>
      </div>
    </div>
  );
}

// Cancel + the main key, for a dialog's footer.
export function DialogButtons({
  busy,
  disabled = false,
  tone,
  label,
  busyLabel = "Saving...",
  cancelLabel = "Cancel",
  focusMain = false,
  onCancel,
  onConfirm,
}: {
  busy: boolean;
  disabled?: boolean;
  // red = something is removed or cleared.
  tone: "blue" | "gold" | "red";
  label: string;
  busyLabel?: string;
  cancelLabel?: string;
  // Enter confirms right away ("Are you sure?" dialogs).
  focusMain?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <>
      <button type="button" onClick={onCancel} disabled={busy} className={`${skeu.key} ${styles.key}`}>
        {cancelLabel}
      </button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={busy || disabled}
        autoFocus={focusMain}
        className={`${skeu.key} ${skeu[tone]} ${styles.key} ${styles.main}`}
      >
        {busy ? busyLabel : label}
      </button>
    </>
  );
}
