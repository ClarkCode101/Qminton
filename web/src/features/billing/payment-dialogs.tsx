import { BillingModal } from "@/features/billing/billing-modal";
import { formatCurrency } from "@/lib/format";

// Undo payment, the only payment dialog left: payments are taken with the cash
// register (cash-register.tsx). It stays open if saving fails (the error is a toast).

const cancelButtonClass =
  "inline-flex rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer";
const confirmButtonClass = {
  sky: "inline-flex rounded-full border border-sky-600 bg-sky-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:border-sky-300 disabled:bg-sky-300 cursor-pointer",
  amber:
    "inline-flex rounded-full border border-amber-500 bg-amber-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:border-amber-300 disabled:bg-amber-300 cursor-pointer",
};

// Cancel + the main button; also used by the charge / refund and split fee dialogs.
export function DialogButtons({
  busy,
  disabled = false,
  tone,
  label,
  busyLabel = "Saving...",
  onCancel,
  onConfirm,
}: {
  busy: boolean;
  disabled?: boolean;
  tone: keyof typeof confirmButtonClass;
  label: string;
  busyLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="flex justify-end gap-3">
      <button type="button" onClick={onCancel} disabled={busy} className={cancelButtonClass}>
        Cancel
      </button>
      <button type="button" onClick={onConfirm} disabled={busy || disabled} className={confirmButtonClass[tone]}>
        {busy ? busyLabel : label}
      </button>
    </div>
  );
}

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
    <BillingModal
      title="Undo payment"
      description={`Restore ${playerName}'s unpaid balance for ${formatCurrency(paymentAmount)}?`}
      onClose={close}
      maxWidthClassName="max-w-md"
    >
      <div className="space-y-4">
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-slate-600">
          This adds a payment reversal entry so the last payment amount shows as unpaid again.
        </div>
        <DialogButtons
          busy={busy}
          tone="amber"
          label="Undo payment"
          busyLabel="Reverting..."
          onCancel={close}
          onConfirm={() => void onConfirm()}
        />
      </div>
    </BillingModal>
  );
}
