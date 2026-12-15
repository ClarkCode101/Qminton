import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";

import frame from "@/components/clipboard-dialog.module.css";
import { ConfirmActionModal } from "@/components/confirm-action-modal";
import skeu from "@/components/skeu.module.css";
import { useCheckInSettings, useUpdateCheckIn } from "@/features/check-in/use-check-in";
import styles from "@/features/players/players.module.css";
import { useToast } from "@/hooks/use-toast";
import { getCheckInUrl } from "@/lib/routes";

// The "QR check-in" tab of Add Players: players scan the QR, type their name
// and skill, and are added to the queue right away. The organizer opens /
// closes check-in and can make a new code so old QR codes stop working.
export function CheckInPanel({ queueId }: { queueId: string }) {
  const settingsQuery = useCheckInSettings(queueId);
  const update = useUpdateCheckIn(queueId);
  const { showToast } = useToast();
  const [confirmNewCode, setConfirmNewCode] = useState(false);
  const settings = settingsQuery.data;
  const url = settings ? getCheckInUrl(settings.token) : "";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      showToast("Check-in link copied", "success");
    } catch {
      showToast("Failed to copy the link", "error");
    }
  };

  if (settingsQuery.isPending) {
    return <p className={frame.none}>Loading...</p>;
  }
  if (settingsQuery.isError || !settings) {
    return (
      <div className={styles.checkIn}>
        <p>Could not load check-in.</p>
        <button type="button" onClick={() => void settingsQuery.refetch()} className={skeu.key}>
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className={styles.checkIn}>
      {/* Faded while check-in is closed. */}
      <div className={`${styles.qrCard} ${settings.is_open ? "" : styles.shut}`}>
        <QRCodeSVG value={url} size={210} level="M" marginSize={1} title="QR code for player check-in" />
        <p>{settings.is_open ? "Scan to join" : "Not open yet"}</p>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={settings.is_open}
        aria-label="Check-in"
        onClick={() => update.mutate({ open: !settings.is_open })}
        disabled={update.isPending}
        className={`${skeu.lever} ${styles.switch}`}
      >
        <i aria-hidden="true" />
        <span>{settings.is_open ? "Check-in is open" : "Check-in is closed"}</span>
      </button>

      <div className={styles.pair}>
        <button type="button" onClick={() => void copyLink()} className={skeu.key}>
          Copy link
        </button>
        <button type="button" onClick={() => setConfirmNewCode(true)} className={skeu.key}>
          New code
        </button>
      </div>

      {confirmNewCode && (
        <ConfirmActionModal
          title="Make a new check-in code?"
          message="The current QR code and link will stop working. Use this if the code was shared with people who shouldn't join."
          confirmLabel="Make New Code"
          tone="default"
          busy={update.isPending}
          onConfirm={async () => {
            try {
              await update.mutateAsync({ newCode: true });
              setConfirmNewCode(false);
            } catch {
              // Toast already shown.
            }
          }}
          onClose={() => setConfirmNewCode(false)}
        />
      )}
    </div>
  );
}
