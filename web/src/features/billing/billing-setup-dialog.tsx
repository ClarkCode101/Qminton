import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";

import { ClipboardDialog } from "@/components/clipboard-dialog";
import frame from "@/components/clipboard-dialog.module.css";
import skeu from "@/components/skeu.module.css";
import styles from "@/features/billing/billing-dialogs.module.css";
import { billingSetupSchema, type BillingSetupInput, type BillingSetupOutput } from "@/features/queues/queue-form-schema";

interface Props {
  courtFee: number;
  gameRate: number;
  // Should throw if saving fails.
  onSave: (data: BillingSetupOutput) => Promise<void>;
  onClose: () => void;
}

// The old app showed 0 as an empty box with a "0" placeholder.
const toInputValue = (value: number) => (value === 0 ? "" : String(value));

const FIELDS = [
  { name: "courtFee", label: "Court fee", hint: "Once, when a player joins" },
  { name: "gameRate", label: "Shuttle rate", hint: "Per player, every game" },
] as const;

// Court fee + shuttle rate as two price tags. Whole pesos only.
// Changing the court fee does not re-bill players who already joined (same as before).
export function BillingSetupDialog({ courtFee, gameRate, onSave, onClose }: Props) {
  const ids = useId();
  const [notice, setNotice] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<BillingSetupInput, unknown, BillingSetupOutput>({
    resolver: zodResolver(billingSetupSchema),
    defaultValues: { courtFee: toInputValue(courtFee), gameRate: toInputValue(gameRate) },
  });

  const onSubmit = async (data: BillingSetupOutput) => {
    setNotice(null);
    try {
      await onSave(data);
      setNotice({ type: "success", message: "Billing setup saved." });
    } catch {
      setNotice({ type: "error", message: "Failed to save billing setup." });
    }
  };

  return (
    <ClipboardDialog
      title="Billing setup"
      onClose={onClose}
      maxWidth={440}
      footer={
        <button type="submit" form={`${ids}-form`} disabled={isSubmitting} className={`${skeu.key} ${skeu.blue} ${frame.key} ${frame.main}`}>
          {isSubmitting ? "Saving..." : "Save prices"}
        </button>
      }
    >
      <form id={`${ids}-form`} noValidate onSubmit={handleSubmit(onSubmit)} onChange={() => setNotice(null)} className={styles.tags}>
        {FIELDS.map((field) => {
          const error = errors[field.name]?.message;
          const id = `${ids}-${field.name}`;
          return (
            <div key={field.name}>
              <div className={styles.tag}>
                <div className={styles.tagCard}>
                  <label htmlFor={id}>
                    {field.label}
                    <small>{field.hint}</small>
                  </label>
                  <span className={styles.write}>
                    ₱
                    <input
                      id={id}
                      type="text"
                      inputMode="numeric"
                      placeholder="0"
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? `${id}-error` : undefined}
                      {...register(field.name)}
                    />
                  </span>
                </div>
              </div>
              {error && (
                <p id={`${id}-error`} className={styles.error}>
                  {error}
                </p>
              )}
            </div>
          );
        })}
      </form>
      {notice ? (
        <p role="status" className={notice.type === "success" ? styles.saved : styles.failed}>
          {notice.message}
        </p>
      ) : (
        <p className={styles.note}>New prices apply from now on. Past charges stay the same.</p>
      )}
    </ClipboardDialog>
  );
}
