import { useState } from "react";

import { useElapsed } from "@/features/courts/use-elapsed-time";
import styles from "@/features/intro/intro.module.css";

function Half({ className, value }: { className: string; value: string }) {
  return (
    <div className={`${styles.half} ${className}`}>
      <span>{value}</span>
    </div>
  );
}

// One flip card. When the digit changes, the old top half folds down over the
// new one and the new bottom half unfolds.
function FlipDigit({ value }: { value: string }) {
  const [shown, setShown] = useState<{ value: string; previous: string | null }>({ value, previous: null });
  if (shown.value !== value) {
    setShown({ value, previous: shown.value });
  }
  const { previous } = shown;

  return (
    <div className={styles.digit}>
      <Half className={styles.t} value={value} />
      <Half className={styles.b} value={previous ?? value} />
      {previous !== null && (
        // The key restarts the animation on every change.
        <div key={value} className="contents">
          <Half className={`${styles.t} ${styles.flapTop}`} value={previous} />
          <Half className={`${styles.b} ${styles.flapBottom}`} value={value} />
        </div>
      )}
    </div>
  );
}

// "12:48" as flip cards. Four cards only, so it stops at 59:59.
export function FlipClock({ startedAt }: { startedAt: string }) {
  const { label, ms } = useElapsed(startedAt);
  const text = (ms ?? 0) >= 3_600_000 ? "59:59" : label.padStart(5, "0");

  return (
    <div className={styles.clock} role="img" aria-label="Game timer">
      <FlipDigit value={text[0]} />
      <FlipDigit value={text[1]} />
      <i>:</i>
      <FlipDigit value={text[3]} />
      <FlipDigit value={text[4]} />
    </div>
  );
}
