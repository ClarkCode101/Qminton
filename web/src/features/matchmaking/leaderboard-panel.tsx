import { useEffect, useId } from "react";

import skeu from "@/components/skeu.module.css";
import { buildLeaderboard, formatWinRate, MIN_GAMES_FOR_RATE } from "@/features/matchmaking/leaderboard";
import styles from "@/features/matchmaking/match-windows.module.css";
import { useMatchResults } from "@/features/matchmaking/use-matchmaking";
import type { Player } from "@/services/players";

// Places 1 to 3: gold, silver, bronze.
const MEDALS = ["", styles.silver, styles.bronze];

// Leaderboard (owner, 2026-10-30): who won the most this session, on a wooden
// honor board. Results come from the "Won" buttons on the courts.
export function LeaderboardPanel({ queueId, players, onClose }: { queueId: string; players: Player[]; onClose: () => void }) {
  const titleId = useId();
  const resultsQuery = useMatchResults(queueId, { enabled: true });
  const names = new Map(players.map((player) => [player.id, player.name]));
  const rows = resultsQuery.data ? buildLeaderboard(resultsQuery.data, names) : [];

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const renderContent = () => {
    if (resultsQuery.isError) {
      return (
        <div role="alert" className={styles.honorEmpty}>
          <p>Could not load the results. Check your connection and try again.</p>
          <button type="button" onClick={() => void resultsQuery.refetch()} className={skeu.key}>
            Try again
          </button>
        </div>
      );
    }
    if (resultsQuery.isPending) return <p className={styles.honorEmpty}>Loading...</p>;
    if (rows.length === 0) {
      return <p className={styles.honorEmpty}>No results yet. Tap &quot;Won&quot; under the winning team when a game ends.</p>;
    }
    return (
      <>
        <div role="table" aria-label="Most wins" className={styles.table}>
          <div role="row" className={`${styles.rank} ${styles.columns}`}>
            <span role="columnheader" aria-label="Place" />
            <span role="columnheader">Player</span>
            <span role="columnheader">Wins</span>
            <span role="columnheader">W-L</span>
            <span role="columnheader">Win %</span>
          </div>
          <div role="rowgroup" className={styles.ranks}>
            {rows.map((row) => (
              <div key={row.playerId} role="row" className={`${styles.rank} ${row.rank <= 3 ? styles.brass : ""}`}>
                <span role="cell">{row.rank <= 3 ? <span className={`${styles.medal} ${MEDALS[row.rank - 1]}`}>{row.rank}</span> : row.rank}</span>
                <span role="cell">{row.name}</span>
                <span role="cell">{row.wins}</span>
                <span role="cell">
                  {row.wins}-{row.losses}
                </span>
                <span role="cell">{formatWinRate(row.winRate)}</span>
              </div>
            ))}
          </div>
        </div>
        <p className={styles.honorNote}>Only games with a result count. Win % shows from {MIN_GAMES_FOR_RATE} results.</p>
      </>
    );
  };

  return (
    <div className={styles.shade} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={styles.honor} onClick={(event) => event.stopPropagation()}>
        <div className={styles.panel}>
          <div className={styles.honorHead}>
            <h2 id={titleId}>Most wins</h2>
            <button type="button" onClick={onClose} aria-label="Close Most wins">
              ✕
            </button>
          </div>
          {renderContent()}
        </div>
      </div>
    </div>
  );
}
