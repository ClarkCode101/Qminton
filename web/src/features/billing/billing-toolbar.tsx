import { useEffect, useRef, useState } from "react";

import skeu from "@/components/skeu.module.css";
import type { RosterSort } from "@/features/billing/billing-roster";
import styles from "@/features/billing/billing.module.css";
import { formatCurrency } from "@/lib/format";
import type { Queue } from "@/services/queues";

const SORTS: { value: RosterSort; label: string }[] = [
  { value: "highest-balance", label: "Largest balance" },
  { value: "most-games", label: "Most games" },
  { value: "largest-extra", label: "Largest extras" },
  { value: "name", label: "Name A–Z" },
];

function SortKey({ sort, onSort }: { sort: RosterSort; onSort: (sort: RosterSort) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const label = SORTS.find((option) => option.value === sort)?.label ?? "";

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isOpen]);

  return (
    <div
      ref={boxRef}
      className={styles.sorter}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !isOpen) return;
        // Only close the menu, not the bill that is open in the register.
        event.stopPropagation();
        setIsOpen(false);
      }}
    >
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        aria-label={`Sort players: ${label}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className={`${skeu.key} ${styles.sortKey}`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5" />
        </svg>
        <span className={styles.sortName}>{label}</span>
      </button>
      {isOpen && (
        <div role="menu" className={styles.menu}>
          {SORTS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitemradio"
              aria-checked={option.value === sort}
              onClick={() => {
                onSort(option.value);
                setIsOpen(false);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface Props {
  queue: Queue;
  outstandingTotal: number;
  search: string;
  onSearch: (search: string) => void;
  sort: RosterSort;
  onSort: (sort: RosterSort) => void;
  // "Pay several": pick players in the list, then pay them in one go.
  isPickingMany: boolean;
  pickedCount: number;
  pickedTotal: number;
  onTogglePickMany: () => void;
  onToggleEveryone: () => void;
  // Small screens: show the register.
  onOpenRegister: () => void;
}

// Top of the Billing tab: gold plate, search, sort and Pay several. Small
// screens also get the total here, because the register is hidden there.
export function BillingToolbar({
  queue,
  outstandingTotal,
  search,
  onSearch,
  sort,
  onSort,
  isPickingMany,
  pickedCount,
  pickedTotal,
  onTogglePickMany,
  onToggleEveryone,
  onOpenRegister,
}: Props) {
  const canPayPicked = isPickingMany && pickedCount > 0;

  return (
    <header className={styles.top}>
      <h2 className="sr-only">Billing</h2>
      <div className={`${skeu.plate} ${styles.plateBox}`}>
        <h1 title={queue.name}>{queue.name}</h1>
        <p>
          Shuttle {formatCurrency(queue.game_rate)} a game, court fee {formatCurrency(queue.court_fee)}
        </p>
      </div>
      <span className={styles.space} />

      <button
        type="button"
        onClick={onOpenRegister}
        className={`${styles.due} ${isPickingMany ? styles.dueWhole : ""} ${canPayPicked ? styles.duePay : ""}`}
      >
        <span>
          {canPayPicked ? "Pay" : isPickingMany ? "Tap who is paying" : "Still to collect"}
          <strong>{canPayPicked ? formatCurrency(pickedTotal) : isPickingMany ? "" : formatCurrency(outstandingTotal)}</strong>
        </span>
      </button>

      <div className={styles.find}>
        <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
          <path strokeLinecap="round" d="m21 21-4.35-4.35M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Z" />
        </svg>
        <input
          type="text"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          aria-label="Search billing players"
          placeholder="Find a player"
          autoComplete="off"
        />
        {search && (
          <button type="button" onClick={() => onSearch("")} aria-label="Clear player search">
            ✕
          </button>
        )}
      </div>

      <SortKey sort={sort} onSort={onSort} />

      {isPickingMany && (
        <button type="button" onClick={onToggleEveryone} className={`${skeu.key} ${styles.toolKey} ${styles.manyKey}`}>
          {pickedCount > 0 ? "Clear" : "Select all"}
        </button>
      )}
      <button
        type="button"
        onClick={onTogglePickMany}
        className={`${skeu.key} ${styles.toolKey} ${isPickingMany ? styles.manyKey : ""}`}
      >
        {isPickingMany ? "Cancel" : "Pay several"}
      </button>
    </header>
  );
}
