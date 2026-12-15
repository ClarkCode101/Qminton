import { useEffect, type ReactNode } from "react";

import skeu from "@/components/skeu.module.css";
import { isValid, MAX_REFERENCE_LENGTH, partialPaymentSchema } from "@/features/billing/billing-form-schema";
import {
  getCollectedByMethod,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_OPTIONS,
  type BillingTotals,
  type RosterRow,
} from "@/features/billing/billing-roster";
import styles from "@/features/billing/billing.module.css";
import { formatCurrency } from "@/lib/format";
import type { PaymentMethod } from "@/services/billing";

// Shorter names that fit on the keys.
const METHOD_KEYS: Record<PaymentMethod, string> = { ...PAYMENT_METHOD_LABELS, bank: "Bank" };
const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
const MAX_DIGITS = 6;

interface Props {
  rows: RosterRow[];
  totals: BillingTotals;
  // One player's bill, several picked players, or neither (the summary).
  row: RosterRow | null;
  isPickingMany: boolean;
  pickedRows: RosterRow[];
  // Saving, or waiting for the new balance after saving: no second payment yet.
  isSaving: boolean;
  method: PaymentMethod;
  onMethod: (method: PaymentMethod) => void;
  reference: string;
  onReference: (reference: string) => void;
  // Digits typed for a partial payment; null = paying everything.
  typed: string | null;
  onTyped: (typed: string | null) => void;
  // amount is only given for a partial payment.
  onPay: (amount?: number) => void;
  onUndo: (row: RosterRow) => void;
  onAdjust: (row: RosterRow) => void;
  onNextUnpaid: () => void;
  onPutAway: () => void;
  onClose: () => void;
  onShareSummary: () => void;
  onExportCsv: () => void;
}

function Line({ label, amount, className = "", note }: { label: string; amount: number; className?: string; note?: string | null }) {
  return (
    <div className={`${styles.line} ${className}`}>
      <span>
        {label}
        {note && <small>{note}</small>}
      </span>
      <span>{formatCurrency(amount)}</span>
    </div>
  );
}

function gamesLabel(count: number) {
  return count === 1 ? "1 game" : `${count} games`;
}

// The number pad that takes the receipt's place for a partial payment. The
// computer's number keys, Backspace and Enter work too.
function NumberPad({ typed, onTyped, onEnter }: { typed: string; onTyped: (typed: string) => void; onEnter: () => void }) {
  const press = (digit: string) => onTyped((typed + digit).replace(/^0+/, "").slice(0, MAX_DIGITS));
  const back = () => onTyped(typed.slice(0, -1));

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof HTMLInputElement) return;
      if (/^\d$/.test(event.key)) press(event.key);
      else if (event.key === "Backspace") back();
      // On a focused key, Enter already presses that key.
      else if (event.key === "Enter" && !(event.target instanceof HTMLButtonElement)) onEnter();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  });

  return (
    <div className={styles.pad} role="group" aria-label="Number pad">
      {DIGITS.map((digit) => (
        <button key={digit} type="button" onClick={() => press(digit)} className={`${skeu.key} ${styles.regKey}`}>
          {digit}
        </button>
      ))}
      <button type="button" onClick={() => onTyped("")} className={`${skeu.key} ${styles.regKey} ${styles.wordKey}`}>
        Clear
      </button>
      <button type="button" onClick={() => press("0")} className={`${skeu.key} ${styles.regKey}`}>
        0
      </button>
      <button type="button" onClick={back} aria-label="Delete last digit" className={`${skeu.key} ${styles.regKey}`}>
        ⌫
      </button>
    </div>
  );
}

// The cash register: the screen shows one number, the keys take the payment and
// the receipt shows what it is made of. Nobody picked = the collected summary.
export function CashRegister({
  rows,
  totals,
  row,
  isPickingMany,
  pickedRows,
  isSaving,
  method,
  onMethod,
  reference,
  onReference,
  typed,
  onTyped,
  onPay,
  onUndo,
  onAdjust,
  onNextUnpaid,
  onPutAway,
  onClose,
  onShareSummary,
  onExportCsv,
}: Props) {
  const isMany = isPickingMany && pickedRows.length > 0;
  const isIdle = !row && !isMany;
  const balance = isMany ? pickedRows.reduce((total, picked) => total + picked.outstandingBalance, 0) : (row?.outstandingBalance ?? 0);
  const canPay = balance > 0;
  const isPartial = typed !== null && row !== null && canPay;
  const amount = isPartial ? Number(typed || 0) : balance;
  const amountOk = !isPartial || isValid(partialPaymentSchema(balance), typed);

  const pay = () => {
    if (!isSaving && amountOk && canPay) onPay(isPartial ? amount : undefined);
  };

  let label = "To pay";
  let shown = amount;
  if (isIdle) {
    label = isPickingMany ? "Tap who is paying" : "Still to collect";
    shown = isPickingMany ? 0 : totals.outstandingTotal;
  } else if (isPartial) {
    label = !amountOk && typed ? `Up to ${formatCurrency(balance)}` : `${formatCurrency(Math.max(balance - amount, 0))} left after`;
  } else if (balance < 0) {
    label = "Credit";
    shown = -balance;
  }

  const referenceField = canPay && method !== "cash" && (
    <input
      type="text"
      value={reference}
      onChange={(event) => onReference(event.target.value)}
      maxLength={MAX_REFERENCE_LENGTH}
      aria-label="Reference"
      placeholder="Reference no. (optional)"
      className={styles.reference}
    />
  );

  let paper: ReactNode;
  if (isPartial) {
    paper = <NumberPad typed={typed} onTyped={onTyped} onEnter={pay} />;
  } else if (isMany) {
    paper = (
      <div key="many" className={styles.receipt}>
        <div className={styles.slip}>
          <div className={styles.titles}>
            <div>
              <h3>{pickedRows.length === 1 ? "1 player" : `${pickedRows.length} players`}</h3>
            </div>
          </div>
          {referenceField}
          {pickedRows.map((picked) => (
            <Line key={picked.player.id} label={picked.player.name} amount={picked.outstandingBalance} />
          ))}
        </div>
      </div>
    );
  } else if (row) {
    const isPaid = row.outstandingBalance === 0 && row.paymentTotal > 0;
    paper = (
      <div key={row.player.id} className={styles.receipt}>
        <div className={styles.slip}>
          <div className={styles.titles}>
            <div>
              <h3>{row.player.name}</h3>
              <p>
                {row.status.label}, {row.skillLabel}
              </p>
            </div>
            <button type="button" onClick={onPutAway} aria-label="Put this bill away" className={styles.putAway}>
              ✕
            </button>
          </div>
          {referenceField}
          {row.billedTotal === 0 && row.payments.length === 0 && <p>No charges yet.</p>}
          {row.courtFeeTotal !== 0 && <Line label="Court fee" amount={row.courtFeeTotal} />}
          {row.shuttleTotal !== 0 && <Line label={`Shuttle, ${gamesLabel(row.player.games_played)}`} amount={row.shuttleTotal} />}
          {row.extras !== 0 && <Line label={row.extras > 0 ? "Extras" : "Refunds"} amount={row.extras} />}
          {/* Where the new line will be printed. */}
          <button type="button" onClick={() => onAdjust(row)} aria-label={`Charge or refund ${row.player.name}`} className={styles.addLine}>
            + Charge or refund
          </button>
          {row.payments.map((payment) => (
            <Line
              key={payment.id}
              label={payment.payment_method ? `Paid, ${PAYMENT_METHOD_LABELS[payment.payment_method]}` : "Paid"}
              note={payment.payment_reference ? `Ref: ${payment.payment_reference}` : null}
              amount={-payment.amount}
              className={styles.paidLine}
            />
          ))}
          {isPaid && <div className={styles.bigStamp}>Paid</div>}
          <div className={styles.push} />
          {row.latestReversiblePaymentAmount > 0 && (
            <div className={styles.papers}>
              <button type="button" onClick={() => onUndo(row)} disabled={isSaving} aria-label={`Undo ${row.player.name}'s last payment`}>
                Undo {formatCurrency(row.latestReversiblePaymentAmount)} payment
              </button>
            </div>
          )}
        </div>
      </div>
    );
  } else {
    const byMethod = getCollectedByMethod(rows);
    paper = (
      <div key="summary" className={styles.receipt}>
        <div className={styles.slip}>
          <div className={styles.titles}>
            <div>
              <h3>Collected so far</h3>
              <p>
                {totals.fullyPaidCount} of {rows.length} players paid
              </p>
            </div>
          </div>
          {byMethod.length === 0 && <p>No payments yet.</p>}
          {byMethod.map(({ method: paidWith, amount: collected }) => (
            <Line key={paidWith ?? "none"} label={paidWith ? PAYMENT_METHOD_LABELS[paidWith] : "Not set"} amount={collected} />
          ))}
          <Line label="Collected" amount={totals.collectedTotal} className={styles.sumLine} />
          <Line label="Total billed" amount={totals.billedTotal} />
          <div className={styles.push} />
          <div className={styles.papers}>
            <button type="button" onClick={onShareSummary}>
              Share
            </button>
            <button type="button" onClick={onExportCsv}>
              CSV
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <aside className={styles.register} aria-label="Cash register">
      <div className={styles.till}>
        <button type="button" onClick={onClose} aria-label="Close cash register" className={styles.shut}>
          ✕
        </button>

        <div className={styles.machine}>
          <div className={styles.lcd} aria-live="polite">
            <span>{label}</span>
            <strong>{formatCurrency(shown)}</strong>
          </div>

          {canPay && (
            <div className={styles.drawer}>
              <div className={styles.methods} role="radiogroup" aria-label="Payment method">
                {PAYMENT_METHOD_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={method === option.value}
                    aria-label={option.label}
                    onClick={() => onMethod(option.value)}
                    className={`${skeu.key} ${styles.regKey} ${styles.methodKey}`}
                  >
                    {METHOD_KEYS[option.value]}
                  </button>
                ))}
              </div>
              <div className={styles.go}>
                {row && (
                  <button
                    type="button"
                    onClick={() => onTyped(typed === null ? "" : null)}
                    disabled={isSaving}
                    aria-pressed={isPartial}
                    className={`${skeu.key} ${styles.regKey}`}
                  >
                    Partial
                  </button>
                )}
                <button
                  type="button"
                  onClick={pay}
                  disabled={isSaving || !amountOk}
                  className={`${skeu.key} ${skeu.gold} ${styles.regKey} ${styles.payKey}`}
                >
                  {isSaving
                    ? "Saving..."
                    : isPartial
                      ? `Save ${formatCurrency(amount)}`
                      : isMany
                        ? `Mark ${pickedRows.length} paid`
                        : "Mark paid"}
                </button>
              </div>
            </div>
          )}
          {row && !canPay && totals.unpaidCount > 0 && (
            <div className={`${styles.go} ${styles.goAlone}`}>
              <button type="button" onClick={onNextUnpaid} className={`${skeu.key} ${styles.regKey} ${styles.wide}`}>
                Next unpaid player
              </button>
            </div>
          )}
        </div>

        {paper}
      </div>
    </aside>
  );
}
