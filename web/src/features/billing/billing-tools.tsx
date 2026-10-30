import { useDeferredValue, useEffect, useRef, useState } from "react";

import { BillingModal } from "@/features/billing/billing-modal";
import { adjustmentAmountSchema, fieldError, isValid, noteSchema, previewAmount } from "@/features/billing/billing-form-schema";
import { formatSharePreview, splitAmountEvenly, type RosterRow } from "@/features/billing/billing-roster";
import { DialogButtons } from "@/features/billing/payment-dialogs";
import { formatCurrency } from "@/lib/format";
import type { Player } from "@/services/players";

// "Charge or refund" (one player) and "Split a fee" (many players).
// The amount is always typed as a positive number; Charge / Refund picks the sign.

type Kind = "charge" | "refund";

const labelClass = "text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500";
const fieldClass =
  "mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-500 focus:border-sky-400";

const byName = (left: Player, right: Player) => left.name.localeCompare(right.name);

function gamesText(player: Player): string {
  return player.games_played === 1 ? "1 game" : `${player.games_played} games`;
}

function KindSwitch({ kind, onChange }: { kind: Kind; onChange: (kind: Kind) => void }) {
  return (
    <div role="group" aria-label="Charge or refund" className="grid grid-cols-2 gap-1 rounded-full bg-slate-100 p-1">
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
          className={`h-9 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
            kind === value ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-800"
          }`}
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
      <span className={labelClass}>{label}</span>
      <span className="relative block">
        <span className="pointer-events-none absolute left-4 top-1/2 mt-1 -translate-y-1/2 text-sm text-slate-500">₱</span>
        <input
          type="text"
          inputMode="numeric"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-label={label}
          aria-invalid={error ? true : undefined}
          className={`${fieldClass} pl-8`}
        />
      </span>
      {error && <span className="mt-1 block text-xs text-rose-600">{error}</span>}
    </label>
  );
}

function ReasonField({ value, placeholder, onChange }: { value: string; placeholder: string; onChange: (value: string) => void }) {
  const error = fieldError(noteSchema, value);
  return (
    <label className="block">
      <span className={labelClass}>Reason</span>
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label="Reason"
        aria-invalid={error ? true : undefined}
        className={fieldClass}
        placeholder={placeholder}
      />
      {error && <span className="mt-1 block text-xs text-rose-600">{error}</span>}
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
    <BillingModal title="Charge or refund" onClose={close} maxWidthClassName="max-w-md">
      <div className="space-y-4">
        <div ref={pickerRef} className="relative">
          <span className={labelClass}>Player</span>
          <button
            type="button"
            onClick={() => setIsPickerOpen((open) => !open)}
            aria-haspopup="listbox"
            aria-expanded={isPickerOpen}
            aria-label={`Player: ${selected?.player.name ?? "none"}`}
            className="mt-2 flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-left text-sm outline-none transition hover:border-slate-300 focus:border-sky-400 cursor-pointer"
          >
            <span className="min-w-0 flex-1">
              {selected ? (
                <>
                  <span className="block truncate font-medium text-slate-900">{selected.player.name}</span>
                  <span className="block text-xs text-slate-500">{balanceText(selected)}</span>
                </>
              ) : (
                <span className="block py-2 text-slate-500">Choose a player</span>
              )}
            </span>
            <svg
              className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${isPickerOpen ? "rotate-180" : ""}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
            </svg>
          </button>

          {isPickerOpen && (
            <div className="absolute inset-x-0 top-[calc(100%+0.5rem)] z-20 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_18px_40px_rgba(15,23,42,0.12)]">
              <div className="border-b border-slate-100 p-2">
                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Search players"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none transition placeholder:text-slate-500 focus:border-sky-400"
                  placeholder="Search players"
                  autoFocus
                />
              </div>
              <div role="listbox" aria-label="Players" className="max-h-60 overflow-y-auto p-1">
                {options.length === 0 ? (
                  <p className="px-3 py-6 text-center text-sm text-slate-500">No players match this search.</p>
                ) : (
                  options.map((row) => {
                    const isSelected = row.player.id === selected?.player.id;
                    return (
                      <button
                        key={row.player.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setSelectedId(row.player.id);
                          setIsPickerOpen(false);
                          setSearch("");
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition cursor-pointer ${
                          isSelected ? "bg-sky-50" : "hover:bg-slate-50"
                        }`}
                      >
                        <span className="min-w-0 truncate text-sm font-medium text-slate-800">
                          {row.player.name}
                          {row.player.removed_at && <span className="ml-1.5 text-xs font-normal text-slate-500">(removed)</span>}
                        </span>
                        <span className="shrink-0 text-xs text-slate-500">{balanceText(row)}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        <KindSwitch kind={kind} onChange={setKind} />
        <AmountField label="Amount" value={amount} onChange={setAmount} />
        <ReasonField value={note} placeholder={REASON_PLACEHOLDER[kind]} onChange={setNote} />

        {selected && amountOk && (
          <p className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
            {selected.player.name}&apos;s balance: {formatCurrency(selected.outstandingBalance)} →{" "}
            <span className="font-semibold text-slate-900">{formatCurrency(selected.outstandingBalance + signedAmount)}</span>
          </p>
        )}

        <DialogButtons
          busy={busy}
          disabled={!selected || !amountOk || !noteOk}
          tone={kind === "charge" ? "sky" : "amber"}
          label={buttonLabel}
          onCancel={close}
          onConfirm={() => {
            if (selected) void onSave({ playerId: selected.player.id, amount: signedAmount, note: note.trim() });
          }}
        />
      </div>
    </BillingModal>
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
    <BillingModal title="Split a fee" onClose={close} maxWidthClassName="max-w-xl">
      <div className="space-y-4">
        <KindSwitch kind={kind} onChange={setKind} />
        <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <AmountField label="Total amount" value={amount} onChange={setAmount} />
          <ReasonField
            value={note}
            placeholder={kind === "charge" ? "e.g. Shuttle tube, court extension" : "e.g. Discount"}
            onChange={setNote}
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <span className={labelClass}>
              {kind === "charge" ? "Split among" : "Refund to"} · {count}
            </span>
            <span className="flex gap-3 text-sm font-medium">
              <button type="button" onClick={selectAll} className="text-sky-700 hover:underline cursor-pointer">
                Select all
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                disabled={count === 0}
                className="text-slate-600 hover:underline disabled:opacity-40 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
              >
                Clear
              </button>
            </span>
          </div>
          {players.length > 10 && (
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search players to split with"
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none transition placeholder:text-slate-500 focus:border-sky-400"
              placeholder="Search players"
            />
          )}
          <div className="mt-2 grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
            {options.length === 0 ? (
              <p className="col-span-full px-3 py-6 text-center text-sm text-slate-500">No players match this search.</p>
            ) : (
              options.map((player) => {
                const isSelected = effectiveIds.includes(player.id);
                return (
                  <label
                    key={player.id}
                    className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 transition ${
                      isSelected ? "border-sky-300 bg-sky-50" : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggle(player.id)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">{player.name}</span>
                    <span className="shrink-0 text-xs text-slate-500">{gamesText(player)}</span>
                  </label>
                );
              })
            )}
          </div>
        </div>

        {amountOk && count > 0 && (
          <p className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
            {sameShare ? (
              <>
                {kind === "charge" ? "Each pays " : "Each gets back "}
                <span className="font-semibold text-slate-900">{formatCurrency(shares[0])}</span>
              </>
            ) : (
              <>
                <span className="font-semibold text-slate-900">{formatSharePreview(shares)}</span>
                <span className="block text-xs text-slate-500">The extra pesos go to the first players picked.</span>
              </>
            )}
          </p>
        )}

        <DialogButtons
          busy={busy}
          disabled={!amountOk || !noteOk || count === 0}
          tone={kind === "charge" ? "sky" : "amber"}
          label={buttonLabel}
          onCancel={close}
          onConfirm={() =>
            void onSave({ playerIds: effectiveIds, totalAmount: kind === "charge" ? total : -total, note: note.trim() })
          }
        />
      </div>
    </BillingModal>
  );
}
