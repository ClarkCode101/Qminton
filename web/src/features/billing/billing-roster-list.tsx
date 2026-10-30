import { useState } from "react";

import { getRosterGroup, PAYMENT_METHOD_LABELS, type RosterRow } from "@/features/billing/billing-roster";
import { formatCurrency } from "@/lib/format";

interface Props {
  rows: RosterRow[];
  emptyText: string;
  selectedIds: Set<number>;
  onToggleSelect: (playerId: number) => void;
  onMarkPaid: (row: RosterRow) => void;
  onPartialPayment: (row: RosterRow) => void;
  onUndoPayment: (row: RosterRow) => void;
  onAdjust: (row: RosterRow) => void;
}

const SECTIONS = [
  { key: "unpaid", label: "Unpaid", toneClassName: "text-rose-700" },
  { key: "partial", label: "Partial", toneClassName: "text-amber-700" },
  { key: "paid", label: "Paid", toneClassName: "text-emerald-700" },
] as const;

// Lines up with the select checkbox in the row (pl-2.5 + w-9 + gap-2).
const ROSTER_INDENT_CLASS = "pl-[3.375rem]";

function gamesLabel(count: number) {
  return count === 1 ? "1 game" : `${count} games`;
}

// The small gray line under a name: games, then where the payment stands.
function rowSummary(row: RosterRow): string {
  const games = gamesLabel(row.player.games_played);
  if (row.billedTotal === 0 && row.paymentTotal === 0) return `${games} · No charges yet`;
  if (row.outstandingBalance < 0) return `${games} · Credit`;
  if (row.paymentTotal > 0 && row.outstandingBalance > 0) {
    return `${games} · Paid ${formatCurrency(row.paymentTotal)} of ${formatCurrency(row.billedTotal)}`;
  }
  if (row.paymentTotal > 0) {
    const method = row.latestPaymentMethod ? ` · ${PAYMENT_METHOD_LABELS[row.latestPaymentMethod]}` : "";
    return `${games} · Paid ${formatCurrency(row.paymentTotal)}${method}`;
  }
  return games;
}

function amountClassName(row: RosterRow) {
  return row.outstandingBalance > 0 ? "text-slate-900" : "text-amber-700";
}

const smallButtonClass =
  "inline-flex min-h-9 items-center justify-center rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer";

// Per-player billing, grouped Unpaid / Partial / Paid. One line per player;
// tap a row for the breakdown, Partial payment, Undo and Charge or refund.
export function BillingRosterList({
  rows,
  emptyText,
  selectedIds,
  onToggleSelect,
  onMarkPaid,
  onPartialPayment,
  onUndoPayment,
  onAdjust,
}: Props) {
  const [openId, setOpenId] = useState<number | null>(null);

  if (rows.length === 0) {
    return <p className="px-6 py-12 text-center text-sm text-slate-500">{emptyText}</p>;
  }

  const sections = SECTIONS.map((section) => ({
    ...section,
    rows: rows.filter((row) => getRosterGroup(row) === section.key),
  })).filter((section) => section.rows.length > 0);

  return (
    <div className="pb-2">
      {sections.map((section) => (
        <section key={section.key} aria-label={section.label}>
          <h3 className={`px-5 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] ${section.toneClassName}`}>
            {section.label} · {section.rows.length}
          </h3>
          <ul>
            {section.rows.map((row) => {
              const isOpen = openId === row.player.id;
              const owes = row.outstandingBalance > 0;
              const canUndo = row.latestReversiblePaymentAmount > 0;
              const paymentInfo = [
                row.latestPaymentMethod ? PAYMENT_METHOD_LABELS[row.latestPaymentMethod] : null,
                row.latestPaymentReference ? `Ref: ${row.latestPaymentReference}` : null,
              ].filter((part): part is string => part !== null);

              return (
                <li
                  key={row.player.id}
                  className={`border-b border-slate-100 transition-colors ${isOpen ? "bg-slate-50/80" : "hover:bg-slate-50/60"}`}
                >
                  <div className="flex items-center gap-2 pl-2.5 pr-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center">
                      {owes && (
                        <input
                          type="checkbox"
                          checked={selectedIds.has(row.player.id)}
                          onChange={() => onToggleSelect(row.player.id)}
                          className="h-4 w-4 cursor-pointer rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                          aria-label={`Select ${row.player.name} for bulk payment`}
                        />
                      )}
                    </span>

                    <button
                      type="button"
                      onClick={() => setOpenId(isOpen ? null : row.player.id)}
                      aria-expanded={isOpen}
                      aria-label={`${isOpen ? "Hide" : "Show"} billing details for ${row.player.name}`}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-sky-300 cursor-pointer"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-[15px] font-semibold leading-tight text-slate-900">{row.player.name}</span>
                          {row.player.removed_at && (
                            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${row.status.className}`}>
                              {row.status.label}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-slate-500">{rowSummary(row)}</span>
                      </span>
                      {/* Settled rows say "✓ Paid" on the right; a ₱0 here would only repeat it. */}
                      {row.outstandingBalance !== 0 && (
                        <span className={`shrink-0 text-base font-bold tabular-nums ${amountClassName(row)}`}>
                          {formatCurrency(row.outstandingBalance)}
                        </span>
                      )}
                      <svg
                        className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`}
                        viewBox="0 0 20 20"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path d="m6 8 4 4 4-4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>

                    <span className="flex w-[5.25rem] shrink-0 justify-end sm:w-24">
                      {owes ? (
                        <button
                          type="button"
                          onClick={() => onMarkPaid(row)}
                          aria-label={`Mark ${row.player.name} paid`}
                          className={`${smallButtonClass} w-full border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-300 hover:bg-emerald-100`}
                        >
                          Mark paid
                        </button>
                      ) : row.paymentTotal > 0 ? (
                        <span className="text-xs font-semibold text-emerald-700">✓ Paid</span>
                      ) : null}
                    </span>
                  </div>

                  {isOpen && (
                    <div className={`space-y-2 pb-3 pr-4 ${ROSTER_INDENT_CLASS}`}>
                      <dl className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                        {[
                          ["Court fee", formatCurrency(row.courtFeeTotal), "text-slate-700"],
                          ["Shuttle", formatCurrency(row.shuttleTotal), "text-slate-700"],
                          ["Extras", formatCurrency(row.extras), row.extras >= 0 ? "text-slate-700" : "text-rose-600"],
                          ["Total", formatCurrency(row.billedTotal), "font-semibold text-slate-900"],
                          ["Paid", formatCurrency(row.paymentTotal), "text-slate-700"],
                        ].map(([label, value, className]) => (
                          <div key={label} className="flex items-baseline gap-1.5">
                            <dt className="text-xs text-slate-500">{label}</dt>
                            <dd className={`tabular-nums ${className}`}>{value}</dd>
                          </div>
                        ))}
                      </dl>
                      <p className="text-xs text-slate-500">
                        {[row.status.label, row.skillLabel, paymentInfo.length > 0 ? `Last payment: ${paymentInfo.join(" · ")}` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {owes && (
                          <button
                            type="button"
                            onClick={() => onPartialPayment(row)}
                            aria-label={`Partial payment for ${row.player.name}`}
                            className={`${smallButtonClass} border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}
                          >
                            Partial payment
                          </button>
                        )}
                        {canUndo && (
                          <button
                            type="button"
                            onClick={() => onUndoPayment(row)}
                            aria-label={`Undo ${row.player.name}'s last payment`}
                            className={`${smallButtonClass} border-amber-200 bg-amber-50 text-amber-700 hover:border-amber-300 hover:bg-amber-100`}
                          >
                            Undo last payment ({formatCurrency(row.latestReversiblePaymentAmount)})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onAdjust(row)}
                          aria-label={`Charge or refund ${row.player.name}`}
                          className={`${smallButtonClass} border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`}
                        >
                          Charge or refund
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
