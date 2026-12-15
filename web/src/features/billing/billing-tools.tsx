import { useDeferredValue, useEffect, useRef, useState } from "react";

import { ClipboardDialog, DialogButtons } from "@/components/clipboard-dialog";
import frame from "@/components/clipboard-dialog.module.css";
import skeu from "@/components/skeu.module.css";
import styles from "@/features/billing/billing-dialogs.module.css";
import { adjustmentAmountSchema, fieldError, isValid, noteSchema, previewAmount } from "@/features/billing/billing-form-schema";
import { formatSharePreview, splitAmountEvenly, type RosterRow } from "@/features/billing/billing-roster";
import { formatCurrency } from "@/lib/format";
import type { Player } from "@/services/players";

// "Charge or refund" (one player) and "Split a fee" (many players).
// The amount is always typed as a positive number; Charge / Refund picks the sign.

type Kind = "charge" | "refund";

const byName = (left: Player, right: Player) => left.name.localeCompare(right.name);

function gamesText(player: Player): string {
  return player.games_played === 1 ? "1 game" : `${player.games_played} games`;
}

function KindSwitch({ kind, onChange }: { kind: Kind; onChange: (kind: Kind) => void }) {
  return (
    <div role="group" aria-label="Charge or refund" className={styles.choices}>
      {(
        [
          ["charge", "Charge"],
          ["refund", "Refund"],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          onClick={() => onChange(value)}
          aria-pressed={kind === value}
          className={`${skeu.key} ${styles.key} ${styles[value]}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function AmountField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const error = fieldError(adjustmentAmountSchema, value);
  return (
    <label className="block">
      <span className={styles.label}>{label}</span>
      <span className={styles.write}>
        ₱
        <input
          type="text"
          inputMode="numeric"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-label={label}
          aria-invalid={error ? true : undefined}
        />
      </span>
      {error && <span className={styles.error}>{error}</span>}
    </label>
  );
}

function ReasonField({ value, placeholder, onChange }: { value: string; placeholder: string; onChange: (value: string) => void }) {
  const error = fieldError(noteSchema, value);
  return (
    <label className="block">
      <span className={styles.label}>Reason</span>
      <span className={styles.write}>
        <input
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-label="Reason"
          aria-invalid={error ? true : undefined}
          placeholder={placeholder}
        />
      </span>
      {error && <span className={styles.error}>{error}</span>}
    </label>
  );
}

const REASON_PLACEHOLDER: Record<Kind, string> = {
  charge: "e.g. Drinks, extra shuttle",
  refund: "e.g. Left early, discount",
};

function balanceText(row: RosterRow): string {
  if (row.outstandingBalance > 0) return `Owes ${formatCurrency(row.outstandingBalance)}`;
  if (row.outstandingBalance < 0) return `Credit ${formatCurrency(-row.outstandingBalance)}`;
  return row.paymentTotal > 0 ? "Paid" : "No charges yet";
}

// One player. `rows` includes removed players who still have a billing record.
export function AdjustmentDialog({
  rows,
  initialPlayerId,
  busy,
  onSave,
  onClose,
}: {
  rows: RosterRow[];
  initialPlayerId?: number;
  busy: boolean;
  onSave: (input: { playerId: number; amount: number; note: string }) => Promise<void>;
  onClose: () => void;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(initialPlayerId ?? null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [kind, setKind] = useState<Kind>("charge");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const pickerRef = useRef<HTMLDivElement | null>(null);

  // Nobody is picked until you choose, so a charge can't land on the wrong person.
  const selected = rows.find((row) => row.player.id === selectedId) ?? null;
  const query = deferredSearch.trim().toLowerCase();
  const options = [...rows]
    .sort((left, right) => byName(left.player, right.player))
    .filter((row) => !query || row.player.name.toLowerCase().includes(query));
  const amountOk = isValid(adjustmentAmountSchema, amount);
  const noteOk = isValid(noteSchema, note);
  const signedAmount = kind === "charge" ? previewAmount(amount) : -previewAmount(amount);
  const close = () => !busy && onClose();

  useEffect(() => {
    if (!isPickerOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!pickerRef.current?.contains(event.target as Node)) setIsPickerOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isPickerOpen]);

  // The button says what is still missing, then exactly what will be saved.
  const buttonLabel = !selected
    ? "Choose a player"
    : !amountOk
      ? "Enter an amount"
      : !noteOk
        ? "Add a reason"
        : kind === "charge"
          ? `Charge ${selected.player.name} ${formatCurrency(signedAmount)}`
          : `Refund ${formatCurrency(-signedAmount)} to ${selected.player.name}`;

  return (
    <ClipboardDialog
      title="Charge or refund"
      onClose={close}
      footer={
        <DialogButtons
          busy={busy}
          disabled={!selected || !amountOk || !noteOk}
          tone={kind === "charge" ? "blue" : "gold"}
          label={buttonLabel}
          onCancel={close}
          onConfirm={() => {
            if (selected) void onSave({ playerId: selected.player.id, amount: signedAmount, note: note.trim() });
          }}
        />
      }
    >
      <div ref={pickerRef}>
        <span className={styles.label}>Player</span>
        <button
          type="button"
          onClick={() => setIsPickerOpen((open) => !open)}
          aria-haspopup="listbox"
          aria-expanded={isPickerOpen}
          aria-label={`Player: ${selected?.player.name ?? "none"}`}
          className={`${styles.write} ${styles.pickKey}`}
        >
          {selected ? (
            <span>
              <b>{selected.player.name}</b>
              <small>{balanceText(selected)}</small>
            </span>
          ) : (
            <span>Choose a player</span>
          )}
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
          </svg>
        </button>

        {isPickerOpen && (
          <div className={styles.options}>
            <div className={styles.write}>
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search players"
                placeholder="Search players"
                autoFocus
              />
            </div>
            <div role="listbox" aria-label="Players" className={styles.list}>
              {options.length === 0 ? (
                <p className={styles.none}>No players match this search.</p>
              ) : (
                options.map((row) => (
                  <button
                    key={row.player.id}
                    type="button"
                    role="option"
                    aria-selected={row.player.id === selected?.player.id}
                    onClick={() => {
                      setSelectedId(row.player.id);
                      setIsPickerOpen(false);
                      setSearch("");
                    }}
                    className={styles.option}
                  >
                    <span>
                      {row.player.name}
                      {row.player.removed_at && <small> (removed)</small>}
                    </span>
                    <small>{balanceText(row)}</small>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      <KindSwitch kind={kind} onChange={setKind} />
      <AmountField label="Amount" value={amount} onChange={setAmount} />
      <ReasonField value={note} placeholder={REASON_PLACEHOLDER[kind]} onChange={setNote} />

      {selected && amountOk && (
        <p className={styles.sum}>
          <span>{selected.player.name}&apos;s balance</span>
          <span>
            {formatCurrency(selected.outstandingBalance)} → <strong>{formatCurrency(selected.outstandingBalance + signedAmount)}</strong>
          </span>
        </p>
      )}
    </ClipboardDialog>
  );
}

// One fee split evenly across the players you pick (players still in the queue).
export function SplitFeeDialog({
  players,
  busy,
  onSave,
  onClose,
}: {
  players: Player[];
  busy: boolean;
  onSave: (input: { playerIds: number[]; totalAmount: number; note: string }) => Promise<void>;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<Kind>("charge");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const availableIds = new Set(players.map((player) => player.id));
  const effectiveIds = selectedIds.filter((id) => availableIds.has(id));
  const query = deferredSearch.trim().toLowerCase();
  const options = [...players].sort(byName).filter((player) => !query || player.name.toLowerCase().includes(query));
  const amountOk = isValid(adjustmentAmountSchema, amount);
  const noteOk = isValid(noteSchema, note);
  const total = previewAmount(amount);
  // Shares of the typed (positive) amount, for the preview.
  const shares = splitAmountEvenly(total, effectiveIds.length);
  const sameShare = shares.length > 0 && shares.every((share) => share === shares[0]);
  const close = () => !busy && onClose();

  const toggle = (playerId: number) =>
    setSelectedIds((ids) => (ids.includes(playerId) ? ids.filter((id) => id !== playerId) : [...ids, playerId]));
  const selectAll = () => setSelectedIds((ids) => [...new Set([...ids, ...options.map((player) => player.id)])]);

  const count = effectiveIds.length;
  const playersText = count === 1 ? "1 player" : `${count} players`;
  const buttonLabel = !amountOk
    ? "Enter an amount"
    : !noteOk
      ? "Add a reason"
      : count === 0
        ? "Pick players"
        : kind === "charge"
          ? `Split ${formatCurrency(total)} among ${playersText}`
          : `Refund ${formatCurrency(total)} to ${playersText}`;

  return (
    <ClipboardDialog
      title="Split a fee"
      onClose={close}
      maxWidth={620}
      footer={
        <DialogButtons
          busy={busy}
          disabled={!amountOk || !noteOk || count === 0}
          tone={kind === "charge" ? "blue" : "gold"}
          label={buttonLabel}
          onCancel={close}
          onConfirm={() =>
            void onSave({ playerIds: effectiveIds, totalAmount: kind === "charge" ? total : -total, note: note.trim() })
          }
        />
      }
    >
      <KindSwitch kind={kind} onChange={setKind} />
      <div className={styles.two}>
        <AmountField label="Total amount" value={amount} onChange={setAmount} />
        <ReasonField
          value={note}
          placeholder={kind === "charge" ? "e.g. Shuttle tube, court extension" : "e.g. Discount"}
          onChange={setNote}
        />
      </div>

      <div>
        <div className={styles.listHead}>
          <span className={styles.label}>
            {kind === "charge" ? "Split among" : "Refund to"} · {count}
          </span>
          <span>
            <button type="button" onClick={selectAll} className={styles.link}>
              Select all
            </button>
            <button type="button" onClick={() => setSelectedIds([])} disabled={count === 0} className={styles.link}>
              Clear
            </button>
          </span>
        </div>
        {players.length > 10 && (
          <div className={styles.write}>
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search players to split with"
              placeholder="Search players"
            />
          </div>
        )}
        <div className={styles.checks}>
          {options.length === 0 ? (
            <p className={styles.none}>No players match this search.</p>
          ) : (
            options.map((player) => (
              <label key={player.id} className={styles.check}>
                <input type="checkbox" className={frame.tick} checked={effectiveIds.includes(player.id)} onChange={() => toggle(player.id)} />
                <span>{player.name}</span>
                <small>{gamesText(player)}</small>
              </label>
            ))
          )}
        </div>
      </div>

      {amountOk && count > 0 && (
        <p className={styles.sum}>
          <span>{kind === "charge" ? "Each pays" : "Each gets back"}</span>
          <strong>{sameShare ? formatCurrency(shares[0]) : formatSharePreview(shares)}</strong>
          {!sameShare && <small>The extra pesos go to the first players picked.</small>}
        </p>
      )}
    </ClipboardDialog>
  );
}
