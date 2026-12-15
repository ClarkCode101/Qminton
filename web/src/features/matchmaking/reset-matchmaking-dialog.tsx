import { useState } from "react";

import { ClipboardDialog, DialogButtons } from "@/components/clipboard-dialog";
import frame from "@/components/clipboard-dialog.module.css";
import styles from "@/features/matchmaking/match-windows.module.css";

interface Props {
  busy: boolean;
  onConfirm: (includePlayersOnBreak: boolean) => Promise<void>;
  onClose: () => void;
}

// "Reset matchmaking?" It also clears who has played with whom (pair memory).
export function ResetMatchmakingDialog({ busy, onConfirm, onClose }: Props) {
  const [includePlayersOnBreak, setIncludePlayersOnBreak] = useState(false);

  return (
    <ClipboardDialog
      role="alertdialog"
      title="Reset matchmaking?"
      busy={busy}
      onClose={onClose}
      maxWidth={480}
      closeOnBackdrop
      footer={
        <DialogButtons
          busy={busy}
          tone="red"
          label="Reset Matchmaking"
          busyLabel="Resetting..."
          onCancel={onClose}
          onConfirm={() => void onConfirm(includePlayersOnBreak)}
        />
      }
    >
      <p>All courts and Up Next are cleared, and everyone goes back to the queue. The Match Log stays.</p>
      <label className={styles.option}>
        <input
          type="checkbox"
          className={frame.tick}
          checked={includePlayersOnBreak}
          onChange={(event) => setIncludePlayersOnBreak(event.target.checked)}
          disabled={busy}
        />
        <span>
          <b>Include players on break</b>
          <small>They become Ready after the reset.</small>
        </span>
      </label>
    </ClipboardDialog>
  );
}
