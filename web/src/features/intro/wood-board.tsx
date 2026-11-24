import type { ReactNode } from "react";

import styles from "@/features/intro/intro.module.css";

// The wooden frame with four screws, used by both sides of the board.
export function WoodBoard({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={styles.board} role="group" aria-label={label}>
      <span className={styles.screw} />
      <span className={styles.screw} />
      <span className={styles.screw} />
      <span className={styles.screw} />
      <div className={`${styles.face} ${styles.wood} ${className}`}>{children}</div>
    </div>
  );
}
