import { useDeferredValue, useState } from "react";

import { ClipboardDialog } from "@/components/clipboard-dialog";
import skeu from "@/components/skeu.module.css";
import styles from "@/features/billing/billing-dialogs.module.css";
import { entryTypeLabel, PAYMENT_METHOD_LABELS, searchLedger } from "@/features/billing/billing-roster";
import { formatCurrency } from "@/lib/format";
import type { LedgerEntry } from "@/services/billing";

interface Props {
  ledger: LedgerEntry[];
  onShareSummary: () => void;
  onExportCsv: () => void;
  onClose: () => void;
}

function amountClassName(entry: LedgerEntry): string {
  if (entry.amount < 0) return styles.back;
  return entry.entry_type === "payment" ? styles.paid : "";
}

const dayText = (entry: LedgerEntry) =>
  new Date(entry.created_at).toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric", year: "numeric" });

// "Marked as paid · GCash · Ref: 123". The match number only when the note doesn't have it.
function detailsText(entry: LedgerEntry): string {
  const match = entry.match_no === null ? null : `#${entry.match_no}`;
  return [
    entry.note,
    entry.payment_method ? PAYMENT_METHOD_LABELS[entry.payment_method] : null,
    entry.payment_reference ? `Ref: ${entry.payment_reference}` : null,
    match && !entry.note.endsWith(match) ? `Match ${match}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

// Entries of the same day together, in the order they came.
function groupByDay(entries: LedgerEntry[]): { day: string; entries: LedgerEntry[] }[] {
  const days: { day: string; entries: LedgerEntry[] }[] = [];
  for (const entry of entries) {
    const day = dayText(entry);
    const last = days.at(-1);
    if (last?.day === day) last.entries.push(entry);
    else days.push({ day, entries: [entry] });
  }
  return days;
}

// "Payment activity": every ledger record, searchable, as a ruled record book.
export function BillingActivity({ ledger, onShareSummary, onExportCsv, onClose }: Props) {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const entries = searchLedger(ledger, deferredSearch);
  const hasQuery = deferredSearch.trim() !== "";

  return (
    <ClipboardDialog
      title="Payment activity"
      badge={hasQuery ? `${entries.length} of ${ledger.length}` : `${ledger.length} records`}
      onClose={onClose}
      maxWidth={860}
      bare
      closeOnBackdrop
    >
      <div className={styles.bookTop}>
        <div className={styles.write}>
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search activity"
            placeholder="Player, note, type or match"
          />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Clear activity search">
              ✕
            </button>
          )}
        </div>
        <button type="button" onClick={onShareSummary} className={`${skeu.key} ${styles.key}`}>
          Share summary
        </button>
        <button type="button" onClick={onExportCsv} className={`${skeu.key} ${styles.key}`}>
          Export CSV
        </button>
      </div>

      {/* Focusable so the arrow keys can scroll it. */}
      <div className={styles.book} tabIndex={0} role="region" aria-label="Records">
        {entries.length === 0 ? (
          <p className={styles.none}>{ledger.length === 0 ? "No payment activity yet." : "No activity records match this search."}</p>
        ) : (
          groupByDay(entries).map((group) => (
            <section key={group.entries[0].id}>
              <h3 className={styles.day}>{group.day}</h3>
              <ul>
                {group.entries.map((entry) => (
                  <li key={entry.id} className={styles.entry}>
                    <time dateTime={entry.created_at}>
                      {new Date(entry.created_at).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" })}
                    </time>
                    <b>{entry.player_name}</b>
                    <p>
                      <span>{entryTypeLabel(entry)}</span> · {detailsText(entry)}
                    </p>
                    <strong className={amountClassName(entry)}>{formatCurrency(entry.amount)}</strong>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </ClipboardDialog>
  );
}
