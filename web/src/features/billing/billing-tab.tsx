import { useDeferredValue, useEffect, useState } from "react";

import "@/components/skeu-fonts.css";
import skeu from "@/components/skeu.module.css";
import { BillingActivity } from "@/features/billing/billing-activity";
import { BillingModal } from "@/features/billing/billing-modal";
import type { BillingOverlay } from "@/features/billing/billing-nav";
import {
  billingCsvFileName,
  buildBillingCsv,
  buildBillingSummaryText,
  buildRosterRows,
  countRosterFilters,
  getBillingTotals,
  getVisibleRosterRows,
  groupUnpaidFirst,
  type RosterFilter,
  type RosterRow,
  type RosterSort,
} from "@/features/billing/billing-roster";
import { BillingRosterList } from "@/features/billing/billing-roster-list";
import { BillingSetupForm } from "@/features/billing/billing-setup-form";
import { BillingToolbar } from "@/features/billing/billing-toolbar";
import { AdjustmentDialog, SplitFeeDialog } from "@/features/billing/billing-tools";
import styles from "@/features/billing/billing.module.css";
import { CashRegister } from "@/features/billing/cash-register";
import { UndoPaymentDialog } from "@/features/billing/payment-dialogs";
import type { useBillingActions } from "@/features/billing/use-billing";
import type { BillingSetupOutput } from "@/features/queues/queue-form-schema";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/format";
import type { LedgerEntry, PaymentMethod } from "@/services/billing";
import type { Player } from "@/services/players";
import type { Queue } from "@/services/queues";

// After a payment saved, wait at most this long for the new balance.
const RELOAD_WAIT_MS = 8_000;

interface Props {
  queue: Queue;
  // Every player of the queue, including removed ones (their debts stay visible).
  players: Player[];
  ledger: LedgerEntry[];
  actions: ReturnType<typeof useBillingActions>;
  onSaveBillingSetup: (data: BillingSetupOutput) => Promise<void>;
  // Payments, Split fee, Prices, Charge or refund: opened from the navbar.
  overlay: BillingOverlay | null;
  onOverlay: (overlay: BillingOverlay | null) => void;
}

// The Billing tab (owner's skeuomorphic design, 2026-11-24): tap a player, the
// bill comes out of the cash register, press Mark paid. No payment dialogs.
export function BillingTab({ queue, players, ledger, actions, onSaveBillingSetup, overlay, onOverlay }: Props) {
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [filter, setFilter] = useState<RosterFilter>("all");
  const [sort, setSort] = useState<RosterSort>("highest-balance");

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [isPickingMany, setIsPickingMany] = useState(false);
  const [pickedIds, setPickedIds] = useState<number[]>([]);
  // Small screens: whether the register has slid up.
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);

  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [reference, setReference] = useState("");
  const [typed, setTyped] = useState<string | null>(null);
  const [rowToUndo, setRowToUndo] = useState<RosterRow | null>(null);

  const rows = buildRosterRows(players, ledger);
  const activePlayers = players.filter((player) => !player.removed_at);
  const counts = countRosterFilters(rows);
  const totals = getBillingTotals(rows, ledger);
  const visibleRows = groupUnpaidFirst(getVisibleRosterRows(rows, deferredSearch, filter, sort));
  const selectedRow = isPickingMany ? null : (rows.find((row) => row.player.id === selectedId) ?? null);
  // Only players who still owe something can be paid together.
  const pickedRows = isPickingMany ? rows.filter((row) => row.outstandingBalance > 0 && pickedIds.includes(row.player.id)) : [];

  // The ledger a payment was based on. Until the reloaded one arrives the old
  // balance is still on screen, so a second tap must not pay it again.
  const [paidFrom, setPaidFrom] = useState<LedgerEntry[] | null>(null);
  useEffect(() => {
    if (!paidFrom) return;
    const timer = setTimeout(() => setPaidFrom(null), RELOAD_WAIT_MS);
    return () => clearTimeout(timer);
  }, [paidFrom]);
  const isSaving =
    actions.markPaid.isPending || actions.markPaidBulk.isPending || actions.undoPayment.isPending || paidFrom === ledger;

  const resetPayment = () => {
    setTyped(null);
    setMethod("cash");
    setReference("");
  };

  const openBill = (playerId: number) => {
    setSelectedId(playerId);
    setIsRegisterOpen(true);
    resetPayment();
  };
  const putBillAway = () => {
    setSelectedId(null);
    setIsRegisterOpen(false);
    resetPayment();
  };

  const tapRow = (row: RosterRow) => {
    const { id } = row.player;
    if (!isPickingMany) openBill(id);
    else setPickedIds((ids) => (ids.includes(id) ? ids.filter((picked) => picked !== id) : [...ids, id]));
  };

  const setPickMany = (on: boolean) => {
    setIsPickingMany(on);
    setPickedIds([]);
    putBillAway();
    // Nobody under Paid can be picked.
    if (on && filter === "paid") setFilter("all");
  };
  const toggleEveryone = () =>
    setPickedIds(pickedRows.length > 0 ? [] : visibleRows.filter((row) => row.outstandingBalance > 0).map((row) => row.player.id));

  // Escape puts the bill away (dialogs close themselves first).
  const hasDialog = overlay !== null || rowToUndo !== null;
  const hasBill = selectedId !== null || isRegisterOpen;
  useEffect(() => {
    if (hasDialog || !hasBill) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setSelectedId(null);
      setIsRegisterOpen(false);
      setTyped(null);
      setMethod("cash");
      setReference("");
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [hasDialog, hasBill]);

  // Errors are toasts; the bill (and what was typed) then stays as it was.
  const savePayment = async (save: () => Promise<unknown>, onSaved: () => void) => {
    setPaidFrom(ledger);
    try {
      await save();
      onSaved();
    } catch {
      setPaidFrom(null);
    }
  };

  const pay = (amount?: number) => {
    const details = { paymentMethod: method, paymentReference: method === "cash" ? undefined : reference.trim() || undefined };
    if (isPickingMany) {
      const playerIds = pickedRows.map((row) => row.player.id);
      void savePayment(
        () => actions.markPaidBulk.mutateAsync({ playerIds, ...details }),
        () => setPickMany(false),
      );
    } else if (selectedRow) {
      const playerId = selectedRow.player.id;
      void savePayment(
        () =>
          actions.markPaid.mutateAsync(
            amount === undefined ? { playerId, ...details } : { playerId, note: "Partial payment", amount, ...details },
          ),
        resetPayment,
      );
    }
  };

  const undo = async (row: RosterRow) => {
    await savePayment(
      () => actions.undoPayment.mutateAsync(row.player.id),
      () => setRowToUndo(null),
    );
  };

  const openNextUnpaid = () => {
    const [next] = getVisibleRosterRows(rows, "", "unpaid", "highest-balance").filter((row) => row.player.id !== selectedId);
    if (next) openBill(next.player.id);
  };

  const shareSummary = async () => {
    const text = buildBillingSummaryText(rows, totals);
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: "Billing summary", text });
        showToast("Billing summary shared", "success");
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        showToast("Billing summary copied", "success");
        return;
      }
      showToast("Sharing is not available on this device", "error");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      showToast("Failed to share billing summary", "error");
    }
  };

  const exportCsv = () => {
    try {
      const blob = new Blob([buildBillingCsv(rows)], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = billingCsvFileName();
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast("Billing CSV exported", "success");
    } catch {
      showToast("Failed to export billing CSV", "error");
    }
  };

  // Closes the dialog only when it saved (errors are toasts).
  const saveAndClose = async (save: () => Promise<unknown>) => {
    try {
      await save();
      onOverlay(null);
    } catch {
      // Keep the dialog open with what was typed.
    }
  };
  const closeOverlay = () => onOverlay(null);

  return (
    <>
      <div className={`${skeu.floor} ${styles.screen} ${isRegisterOpen ? styles.open : ""}`}>
        <div className={styles.grid}>
          <BillingToolbar
            queue={queue}
            outstandingTotal={totals.outstandingTotal}
            search={search}
            onSearch={setSearch}
            sort={sort}
            onSort={setSort}
            isPickingMany={isPickingMany}
            pickedCount={pickedRows.length}
            pickedTotal={pickedRows.reduce((total, row) => total + row.outstandingBalance, 0)}
            onTogglePickMany={() => setPickMany(!isPickingMany)}
            onToggleEveryone={toggleEveryone}
            onOpenRegister={() => setIsRegisterOpen(true)}
          />

          <BillingRosterList
            rows={visibleRows}
            emptyText={
              rows.length === 0
                ? "No players yet. Charges show up here when players join."
                : "No players match this search or filter."
            }
            filter={filter}
            counts={counts}
            onFilter={setFilter}
            selectedId={selectedRow?.player.id ?? null}
            isPickingMany={isPickingMany}
            pickedIds={new Set(pickedRows.map((row) => row.player.id))}
            onTap={tapRow}
          />

          <div className={styles.shade} onClick={() => (isPickingMany ? setIsRegisterOpen(false) : putBillAway())} aria-hidden="true" />
          <CashRegister
            rows={rows}
            totals={totals}
            row={selectedRow}
            isPickingMany={isPickingMany}
            pickedRows={pickedRows}
            isSaving={isSaving}
            method={method}
            onMethod={setMethod}
            reference={reference}
            onReference={setReference}
            typed={typed}
            onTyped={setTyped}
            onPay={pay}
            onUndo={setRowToUndo}
            onAdjust={(row) => {
              setSelectedId(row.player.id);
              onOverlay("adjust");
            }}
            onNextUnpaid={openNextUnpaid}
            onPutAway={putBillAway}
            onClose={() => (isPickingMany ? setIsRegisterOpen(false) : putBillAway())}
            onShareSummary={() => void shareSummary()}
            onExportCsv={exportCsv}
          />
        </div>
      </div>

      {rowToUndo && (
        <UndoPaymentDialog
          playerName={rowToUndo.player.name}
          paymentAmount={rowToUndo.latestReversiblePaymentAmount}
          busy={actions.undoPayment.isPending}
          onClose={() => setRowToUndo(null)}
          onConfirm={() => undo(rowToUndo)}
        />
      )}

      {overlay === "activity" && (
        <BillingActivity ledger={ledger} onShareSummary={() => void shareSummary()} onExportCsv={exportCsv} onClose={closeOverlay} />
      )}

      {overlay === "setup" && (
        <BillingModal
          title="Billing setup"
          description="Court fee and shuttle rate. Open this when pricing needs to change."
          badge={`${formatCurrency(queue.court_fee)} + ${formatCurrency(queue.game_rate)}/game`}
          onClose={closeOverlay}
          maxWidthClassName="max-w-xl"
        >
          <div className="mb-4 rounded-2xl border border-sky-200 bg-sky-50/80 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-700">Formula</p>
            <p className="mt-2 text-sm text-slate-600">
              Total billed = one-time court fee + (games played x shuttle rate) + manual adjustments.
            </p>
          </div>
          <BillingSetupForm courtFee={queue.court_fee} gameRate={queue.game_rate} onSave={onSaveBillingSetup} />
        </BillingModal>
      )}

      {overlay === "adjust" && (
        <AdjustmentDialog
          rows={rows}
          initialPlayerId={selectedRow?.player.id}
          busy={actions.adjust.isPending}
          onSave={(input) => saveAndClose(() => actions.adjust.mutateAsync(input))}
          onClose={closeOverlay}
        />
      )}

      {overlay === "split" && (
        <SplitFeeDialog
          players={activePlayers}
          busy={actions.sharedFee.isPending}
          onSave={(input) => saveAndClose(() => actions.sharedFee.mutateAsync(input))}
          onClose={closeOverlay}
        />
      )}
    </>
  );
}
