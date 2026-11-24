import type { ReactNode, Ref } from "react";

import styles from "@/features/intro/intro.module.css";

interface Props {
  ref?: Ref<HTMLDivElement>;
  isTurned: boolean;
  front: ReactNode;
  back: ReactNode;
}

// A board that turns around to show its back. The side facing away is inert:
// it can't be clicked, tabbed to or read by a screen reader.
export function TurningBoard({ ref, isTurned, front, back }: Props) {
  return (
    <div ref={ref} className={styles.turning}>
      <div className={`${styles.turner} ${isTurned ? styles.turned : ""}`}>
        <div className={styles.frontSide} inert={isTurned}>
          {front}
        </div>
        <div className={styles.backSide} inert={!isTurned}>
          {back}
        </div>
      </div>
    </div>
  );
}
