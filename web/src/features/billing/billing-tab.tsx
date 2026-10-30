import { useDeferredValue, useState } from "react";

import { MoreMenu, type MoreMenuItem } from "@/components/more-menu";
import { BillingActivity } from "@/features/billing/billing-activity";
import { BillingModal } from "@/features/billing/billing-modal";
import {
  billingCsvFileName,
  buildBillingCsv,
  buildBillingSummaryText,
  buildRosterRows,
  countRosterFilters,
  getBillingTotals,
  getVisibleRosterRows,
  type RosterFilter,
  type RosterRow,
  type RosterSort,
} from "@/features/billing/billing-roster";
import { BillingRosterList } from "@/features/billing/billing-roster-list";
import { BillingSetupForm } from "@/features/billing/billing-setup-form";
import { AdjustmentDialog, SplitFeeDialog } from "@/features/billing/billing-tools";
import { BulkPaymentDialog, MarkPaidDialog, PartialPaymentDialog, UndoPaymentDialog } from "@/features/billing/payment-dialogs";
import type { useBillingActions } from "@/features/billing/use-billing";
import type { BillingSetupOutput } from "@/features/queues/queue-form-schema";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/format";
import type { LedgerEntry } from "@/services/billing";
import type { Player } from "@/services/players";
import type { Queue } from "@/services/queues";

type Overlay = "setup" | "activity" | "adjust" | "split";

interface Props {
  queue: Queue;
  // Every player of the queue, including removed ones (their debts stay visible).
  players: Player[];
  ledger: LedgerEntry[];
  actions: ReturnType<typeof useBillingActions>;
  onSaveBillingSetup: (data: BillingSetupOutput) => Promise<void>;
}

// Which payment dialog is open, and for whom.
type PaymentDialog =
  | { kind: "full" | "partial" | "undo"; row: RosterRow }
  | { kind: "bulk"; rows: RosterRow[] }
  | null;

const FILTERS: [RosterFilter, string][] = [
  ["all", "All"],
  ["unpaid", "Unpaid"],
  ["partial", "Partial"],
  ["paid", "Paid"],
];

// The Billing tab (ported from the old BillingView.tsx).
export function BillingTab({ queue, players, ledger, actions, onSaveBillingSetup }: Props) {
  const { showToast } = useToast();
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  // Player already picked in "Charge or refund" when opened from their row.
  const [adjustPlayerId, setAdjustPlayerId] = useState<number | undefined>(undefined);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [filter, setFilter] = useState<RosterFilter>("all");
  const [sort, setSort] = useState<RosterSort>("highest-balance");
  const [selectedBulkIds, setSelectedBulkIds] = useState<number[]>([]);
  const [paymentDialog, setPaymentDialog] = useState<PaymentDialog>(null);

  const rows = buildRosterRows(players, ledger);
  const activePlayers = players.filter((player) => !player.removed_at);
  const counts = countRosterFilters(rows);
  const totals = getBillingTotals(rows, ledger);
  const visibleRows = getVisibleRosterRows(rows, deferredSearch, filter, sort);

  // Bulk selection only keeps players who still owe something.
  const payableIds = new Set(rows.filter((row) => row.outstandingBalance > 0).map((row) => row.player.id));
  const effectiveBulkIds = selectedBulkIds.filter((id) => payableIds.has(id));
  const selectedBulkSet = new Set(effectiveBulkIds);
  const selectedBulkRows = rows.filter((row) => selectedBulkSet.has(row.player.id));
  const selectedBulkTotal = selectedBulkRows.reduce((total, row) => total + row.outstandingBalance, 0);
  const visibleBulkRows = visibleRows.filter((row) => row.outstandingBalance > 0);
  const allVisibleBulkSelected = visibleBulkRows.length > 0 && visibleBulkRows.every((row) => selectedBulkSet.has(row.player.id));

  const toggleBulk = (playerId: number) =>
    setSelectedBulkIds((ids) => (ids.includes(playerId) ? ids.filter((id) => id !== playerId) : [...ids, playerId]));

  const toggleVisibleBulk = () => {
    const visibleIds = visibleBulkRows.map((row) => row.player.id);
    setSelectedBulkIds((ids) =>
      allVisibleBulkSelected ? ids.filter((id) => !visibleIds.includes(id)) : [...new Set([...ids, ...visibleIds])],
    );
  };

  // One line of totals instead of three cards.
  const stats = [
    {
      label: "To collect",
      value: formatCurrency(totals.outstandingTotal),
      className: totals.outstandingTotal > 0 ? "text-amber-700" : "text-emerald-700",
    },
    { label: "Collected", value: formatCurrency(totals.collectedTotal), className: "text-slate-900" },
    { label: "Total billed", value: formatCurrency(totals.billedTotal), className: "text-slate-600" },
  ];

  const toolsMenuItems: MoreMenuItem[] = [
    { label: "Charge or refund", onSelect: () => openAdjust() },
    { label: "Split a fee", onSelect: () => setOverlay("split") },
    { label: "Payment activity", onSelect: () => setOverlay("activity") },
    { label: "Billing setup", onSelect: () => setOverlay("setup") },
  ];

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

  // Runs a save; closes the dialog only when it saved.
  const runAndClose = async (action: () => Promise<unknown>, close: () => void) => {
    try {
      await action();
      close();
    } catch {
      // Toast already shown; keep the dialog open with what was typed.
    }
  };
  const runPayment = (action: () => Promise<unknown>) => runAndClose(action, () => setPaymentDialog(null));

  const openAdjust = (playerId?: number) => {
    setAdjustPlayerId(playerId);
    setOverlay("adjust");
  };

  const paymentBusy = actions.markPaid.isPending || actions.markPaidBulk.isPending || actions.undoPayment.isPending;

  return (
    <div className="flex-1 overflow-hidden">
      {paymentDialog?.kind === "full" && (
        <MarkPaidDialog
          playerName={paymentDialog.row.player.name}
          outstandingBalance={paymentDialog.row.outstandingBalance}
          busy={paymentBusy}
          onClose={() => setPaymentDialog(null)}
          onConfirm={(details) =>
            runPayment(() => actions.markPaid.mutateAsync({ playerId: paymentDialog.row.player.id, ...details }))
          }
        />
      )}

      {paymentDialog?.kind === "partial" && (
        <PartialPaymentDialog
          playerName={paymentDialog.row.player.name}
          outstandingBalance={paymentDialog.row.outstandingBalance}
          busy={paymentBusy}
          onClose={() => setPaymentDialog(null)}
          onConfirm={(details) =>
            runPayment(() =>
              actions.markPaid.mutateAsync({ playerId: paymentDialog.row.player.id, note: "Partial payment", ...details }),
            )
          }
        />
      )}

      {paymentDialog?.kind === "bulk" && (
        <BulkPaymentDialog
          playerNames={paymentDialog.rows.map((row) => row.player.name)}
          totalOutstanding={paymentDialog.rows.reduce((total, row) => total + row.outstandingBalance, 0)}
          busy={paymentBusy}
          onClose={() => setPaymentDialog(null)}
          onConfirm={(details) =>
            runPayment(async () => {
              const playerIds = paymentDialog.rows.map((row) => row.player.id);
              await actions.markPaidBulk.mutateAsync({ playerIds, ...details });
              setSelectedBulkIds((ids) => ids.filter((id) => !playerIds.includes(id)));
            })
          }
        />
      )}

      {paymentDialog?.kind === "undo" && (
        <UndoPaymentDialog
          playerName={paymentDialog.row.player.name}
          paymentAmount={paymentDialog.row.latestReversiblePaymentAmount}
          busy={paymentBusy}
          onClose={() => setPaymentDialog(null)}
          onConfirm={() => runPayment(() => actions.undoPayment.mutateAsync(paymentDialog.row.player.id))}
        />
      )}

      {overlay === "activity" && (
        <BillingActivity
          ledger={ledger}
          onShareSummary={() => void shareSummary()}
          onExportCsv={exportCsv}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay === "setup" && (
        <BillingModal
          title="Billing setup"
          description="Court fee and shuttle rate. Open this when pricing needs to change."
          badge={`${formatCurrency(queue.court_fee)} + ${formatCurrency(queue.game_rate)}/game`}
          onClose={() => setOverlay(null)}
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
          initialPlayerId={adjustPlayerId}
          busy={actions.adjust.isPending}
          onSave={(input) => runAndClose(() => actions.adjust.mutateAsync(input), () => setOverlay(null))}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay === "split" && (
        <SplitFeeDialog
          players={activePlayers}
          busy={actions.sharedFee.isPending}
          onSave={(input) => runAndClose(() => actions.sharedFee.mutateAsync(input), () => setOverlay(null))}
          onClose={() => setOverlay(null)}
        />
      )}

      <div className="h-full overflow-hidden bg-[radial-gradient(circle_at_top_left,rgba(191,219,254,0.35),transparent_42%),linear-gradient(180deg,#eff6ff_0%,#f8fafc_48%,#ffffff_100%)]">
        <div className="mx-auto flex h-full w-full max-w-5xl flex-col px-4 pt-3 pb-0 sm:px-6 sm:pt-4 sm:pb-0 lg:px-8">
          <section className="relative isolate flex min-h-0 flex-1 flex-col overflow-hidden rounded-[28px] border border-sky-100 bg-white/92 shadow-[0_16px_36px_rgba(15,23,42,0.06)] backdrop-blur">
            <div className="shrink-0 border-b border-sky-100 px-5 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-6 gap-y-1">
                  <h1 className="text-lg font-semibold tracking-tight text-slate-900 lg:text-xl">Billing</h1>
                  <dl className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
                    {stats.map((stat) => (
                      <div key={stat.label} className="flex items-baseline gap-1.5">
                        <dt className="text-xs font-medium text-slate-500">{stat.label}</dt>
                        <dd className={`text-lg font-bold tabular-nums ${stat.className}`}>{stat.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <MoreMenu label="Billing tools" items={toolsMenuItems} className="relative shrink-0" />
              </div>
            </div>

            <div className="z-20 shrink-0 border-b border-sky-100 bg-white/95 px-5 py-2 backdrop-blur">
              <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
                <div className="w-full overflow-x-auto pb-0.5 lg:w-auto lg:shrink-0 lg:pb-0 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <div className="inline-flex min-w-max items-center gap-1 rounded-full border border-slate-200/80 bg-slate-50/80 p-1">
                    {FILTERS.map(([key, label]) => {
                      const isActive = filter === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setFilter(key)}
                          aria-pressed={isActive}
                          className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-medium transition cursor-pointer ${
                            isActive
                              ? "border-slate-200 bg-white text-slate-900 shadow-sm"
                              : "border-transparent bg-transparent text-slate-600 hover:border-slate-200/80 hover:bg-white/90 hover:text-slate-900"
                          }`}
                        >
                          <span>{label}</span>
                          <span
                            className={`inline-flex min-w-6 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                              isActive ? "bg-slate-100 text-slate-700" : "bg-white text-slate-500"
                            }`}
                          >
                            {counts[key]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex min-w-0 flex-1 gap-2">
                  <div className="relative min-w-0 flex-1">
                    <input
                      type="text"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      aria-label="Search billing players"
                      className="w-full rounded-xl border border-slate-200/80 bg-slate-50/80 px-4 py-2 pr-11 text-sm text-slate-800 outline-none transition placeholder:text-slate-500 focus:border-sky-400"
                      placeholder="Search players"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch("")}
                        className="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-sm font-semibold text-slate-500 transition hover:bg-white hover:text-slate-700 cursor-pointer"
                        aria-label="Clear player search"
                      >
                        X
                      </button>
                    )}
                  </div>

                  <select
                    value={sort}
                    onChange={(event) => setSort(event.target.value as RosterSort)}
                    aria-label="Sort players"
                    className="w-36 shrink-0 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-sky-400 sm:w-44"
                  >
                    <option value="highest-balance">Largest balance</option>
                    <option value="most-games">Most games</option>
                    <option value="largest-extra">Largest extras</option>
                    <option value="name">Name A–Z</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Select-all line; turns into the bulk payment bar once someone is ticked. */}
            {(visibleBulkRows.length > 0 || effectiveBulkIds.length > 0) && (
              <div
                className={`flex min-h-12 shrink-0 items-center gap-2 border-b py-1.5 pl-2.5 pr-4 transition-colors ${
                  effectiveBulkIds.length > 0 ? "border-emerald-100 bg-emerald-50/70" : "border-slate-100 bg-white"
                }`}
              >
                <label className="flex min-w-0 cursor-pointer items-center gap-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center">
                    <input
                      type="checkbox"
                      checked={allVisibleBulkSelected}
                      onChange={toggleVisibleBulk}
                      disabled={visibleBulkRows.length === 0}
                      aria-label="Select all unpaid"
                      className="h-4 w-4 cursor-pointer rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                  </span>
                  {effectiveBulkIds.length === 0 ? (
                    <span className="text-sm text-slate-500">Select all unpaid</span>
                  ) : (
                    <span className="truncate text-sm font-medium text-slate-700">
                      {effectiveBulkIds.length} selected ·{" "}
                      <span className="font-semibold text-emerald-700">{formatCurrency(selectedBulkTotal)}</span>
                    </span>
                  )}
                </label>
                {effectiveBulkIds.length > 0 && (
                  <div className="ml-auto flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedBulkIds([])}
                      aria-label="Clear selection"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700 cursor-pointer"
                    >
                      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                        <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentDialog({ kind: "bulk", rows: selectedBulkRows })}
                      className="inline-flex min-h-9 items-center rounded-xl border border-emerald-600 bg-emerald-600 px-3.5 text-sm font-medium text-white transition hover:bg-emerald-700 cursor-pointer"
                    >
                      Mark {effectiveBulkIds.length} paid
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="app-scroll-safe-bottom relative min-h-0 flex-1 overflow-auto overscroll-contain">
              <BillingRosterList
                rows={visibleRows}
                emptyText={
                  rows.length === 0
                    ? "No players yet. Charges show up here when players join."
                    : "No players match this search or filter."
                }
                selectedIds={selectedBulkSet}
                onToggleSelect={toggleBulk}
                onMarkPaid={(row) => setPaymentDialog({ kind: "full", row })}
                onPartialPayment={(row) => setPaymentDialog({ kind: "partial", row })}
                onUndoPayment={(row) => setPaymentDialog({ kind: "undo", row })}
                onAdjust={(row) => openAdjust(row.player.id)}
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
