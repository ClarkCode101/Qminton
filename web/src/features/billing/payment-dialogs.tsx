import { ClipboardDialog, DialogButtons } from "@/components/clipboard-dialog";
import styles from "@/features/billing/billing-dialogs.module.css";
import { formatCurrency } from "@/lib/format";

// Undo payment, the only payment dialog left: payments are taken with the cash
// register (cash-register.tsx). It stays open if saving fails (the error is a toast).
export function UndoPaymentDialog({
  playerName,
  paymentAmount,
  busy,
  onClose,
  onConfirm,
}: {
  playerName: string;
  paymentAmount: number;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const close = () => !busy && onClose();

  return (
    <ClipboardDialog
      title="Undo payment"
      onClose={close}
      maxWidth={420}
      footer={
        <DialogButtons busy={busy} tone="gold" label="Undo payment" busyLabel="Reverting..." onCancel={close} onConfirm={() => void onConfirm()} />
      }
    >
      <p>{`Restore ${playerName}'s unpaid balance for ${formatCurrency(paymentAmount)}?`}</p>
      <p className={styles.note}>The payment stays in the records, with a reversal added.</p>
    </ClipboardDialog>
  );
}
