import skeu from "@/components/skeu.module.css";
import styles from "@/features/courts/courts.module.css";
import type { MatchActionState } from "@/features/matchmaking/match-view";
import { formatCurrency } from "@/lib/format";
import type { Queue } from "@/services/queues";

const MIN_COURTS = 1;
const MAX_COURTS = 6;

interface Props {
  queue: Queue;
  matchAction: MatchActionState;
  isStartingMatch: boolean;
  isSavingCourtCount: boolean;
  autoStart: boolean;
  onStartMatch: () => void;
  onCustomMatch: () => void;
  onToggleAutoStart: () => void;
  onChangeCourtCount: (courtCount: number) => void;
}

// Top of the Courts tab: gold plate (queue name, rates), court count,
// Auto-start, Custom and the main button.
export function CourtsToolbar({
  queue,
  matchAction,
  isStartingMatch,
  isSavingCourtCount,
  autoStart,
  onStartMatch,
  onCustomMatch,
  onToggleAutoStart,
  onChangeCourtCount,
}: Props) {
  return (
    <header className={styles.top}>
      <div className={`${skeu.plate} ${styles.plateBox}`}>
        <h1 title={queue.name}>{queue.name}</h1>
        <p>
          Shuttle {formatCurrency(queue.game_rate)} a game, court fee {formatCurrency(queue.court_fee)}
        </p>
      </div>
      <span className={styles.space} />

      <div className={styles.counter}>
        <button
          type="button"
          aria-label="Decrease court count"
          onClick={() => onChangeCourtCount(queue.court_count - 1)}
          disabled={isSavingCourtCount || queue.court_count <= MIN_COURTS}
        >
          −
        </button>
        <output aria-live="polite">
          {queue.court_count} {queue.court_count === 1 ? "court" : "courts"}
        </output>
        <button
          type="button"
          aria-label="Increase court count"
          onClick={() => onChangeCourtCount(queue.court_count + 1)}
          disabled={isSavingCourtCount || queue.court_count >= MAX_COURTS}
        >
          +
        </button>
      </div>

      {/* Owner's addition: after a game ends a new match starts on its own. */}
      <button
        type="button"
        role="switch"
        aria-checked={autoStart}
        onClick={onToggleAutoStart}
        title="When on, free courts get a new match and 1 match is kept ready in Up Next"
        className={skeu.lever}
      >
        <i aria-hidden="true" />
        <span>Auto-start</span>
      </button>

      {/* Owner, 2026-10-22: the organizer picks the teams (requests, rematches). */}
      <button
        type="button"
        onClick={onCustomMatch}
        disabled={isStartingMatch}
        title="Pick the teams yourself"
        className={`${skeu.key} ${styles.custom}`}
      >
        Custom
      </button>
      {/* Can't start yet: the label says why ("Need 2 more players"). */}
      <button
        type="button"
        onClick={onStartMatch}
        disabled={matchAction.disabled || isStartingMatch}
        className={`${skeu.key} ${skeu.blue} ${styles.main}`}
      >
        {isStartingMatch ? "Picking teams..." : matchAction.label}
      </button>

      {matchAction.blockedByRest && <p className={styles.hint}>{matchAction.hint}</p>}
    </header>
  );
}
