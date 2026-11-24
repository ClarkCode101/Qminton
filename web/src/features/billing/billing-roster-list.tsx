import { useEffect, useRef } from "react";

import type { RosterFilter, RosterRow } from "@/features/billing/billing-roster";
import styles from "@/features/billing/billing.module.css";
import { formatCurrency } from "@/lib/format";

const TABS: { value: RosterFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "unpaid", label: "Unpaid" },
  { value: "partial", label: "Partial" },
  { value: "paid", label: "Paid" },
];

interface Props {
  rows: RosterRow[];
  emptyText: string;
  filter: RosterFilter;
  counts: Record<RosterFilter, number>;
  onFilter: (filter: RosterFilter) => void;
  // The player whose bill is in the register.
  selectedId: number | null;
  // "Pay several": tapping ticks players instead of opening a bill.
  isPickingMany: boolean;
  pickedIds: Set<number>;
  onTap: (row: RosterRow) => void;
}

function gamesLabel(count: number) {
  return count === 1 ? "1 game" : `${count} games`;
}

// The small gray line under a name: games, then where the payment stands.
function rowSummary(row: RosterRow): string {
  const games = gamesLabel(row.player.games_played);
  if (row.billedTotal === 0 && row.paymentTotal === 0) return `${games}, no charges yet`;
  if (row.outstandingBalance < 0) return `${games}, credit`;
  if (row.paymentTotal > 0 && row.outstandingBalance > 0) return `${games}, paid ${formatCurrency(row.paymentTotal)}`;
  return games;
}

// The clipboard: divider tabs with counts and one line per player. Every number
// is shown once; the breakdown is on the receipt.
export function BillingRosterList({
  rows,
  emptyText,
  filter,
  counts,
  onFilter,
  selectedId,
  isPickingMany,
  pickedIds,
  onTap,
}: Props) {
  const selectedRef = useRef<HTMLButtonElement>(null);

  // "Next unpaid player" can pick someone further down the list.
  useEffect(() => {
    selectedRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [selectedId]);

  return (
    <section className={styles.board} aria-label="Players and balances">
      <div className={styles.paper}>
        <div className={styles.tabs} role="group" aria-label="Show players">
          {TABS.map(({ value, label }) => (
            <button key={value} type="button" onClick={() => onFilter(value)} aria-pressed={filter === value}>
              {label} <b>{counts[value]}</b>
            </button>
          ))}
        </div>

        <div className={styles.rows}>
          {rows.length === 0 && <p className={styles.none}>{emptyText}</p>}
          {rows.map((row) => {
            const { player, outstandingBalance } = row;
            const owes = outstandingBalance > 0;
            const isOn = isPickingMany ? pickedIds.has(player.id) : selectedId === player.id;

            return (
              <button
                key={player.id}
                ref={selectedId === player.id ? selectedRef : undefined}
                type="button"
                onClick={() => onTap(row)}
                disabled={isPickingMany && !owes}
                aria-pressed={isOn}
                aria-label={
                  isPickingMany
                    ? `Select ${player.name}, ${formatCurrency(outstandingBalance)}`
                    : `Open ${player.name}'s bill, ${formatCurrency(outstandingBalance)}`
                }
                className={`${styles.row} ${isOn && !isPickingMany ? styles.picked : ""}`}
              >
                {isPickingMany && <span className={styles.box} aria-hidden="true" />}
                <span className={styles.about}>
                  <span className={styles.who}>
                    {player.name}
                    {player.removed_at && <i>Removed</i>}
                  </span>
                  <span className={styles.sub}>{rowSummary(row)}</span>
                </span>
                {outstandingBalance !== 0 ? (
                  <span className={`${styles.amount} ${owes ? "" : styles.credit}`}>{formatCurrency(outstandingBalance)}</span>
                ) : (
                  row.paymentTotal > 0 && <span className={styles.stamp}>Paid</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
