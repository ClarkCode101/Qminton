import { useState, type CSSProperties } from "react";

import skeu from "@/components/skeu.module.css";
import { RESULT_UNLOCK_MS, type CourtView } from "@/features/courts/court-view";
import styles from "@/features/courts/courts.module.css";
import { useElapsed } from "@/features/courts/use-elapsed-time";
import { SKILL_COLOR } from "@/features/players/player-status";
import type { WinnerTeam } from "@/services/matches";

type CourtAction = (courtNo: number, winnerTeam: WinnerTeam) => void;

// Longer names get a smaller size and may use two lines, so they can be read in full.
const LONG_NAME = 8;
const VERY_LONG_NAME = 16;

function getNameClass(name: string) {
  if (name.length <= LONG_NAME) return "";
  return name.length <= VERY_LONG_NAME ? styles.longName : `${styles.longName} ${styles.veryLongName}`;
}

function TrophyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 5.5H4.5c0 3 1.2 4.5 3.5 4.5M16 5.5h3.5c0 3-1.2 4.5-3.5 4.5M12 13v4M8.5 20h7" />
    </svg>
  );
}

function Team({ players, side }: { players: CourtView["team1"]; side: string }) {
  return (
    <div className={`${styles.team} ${side}`}>
      {players.map((player) => (
        <div
          key={player.id}
          title={player.name}
          className={`${styles.tag} ${getNameClass(player.name)}`}
          style={player.skill && ({ "--skill": SKILL_COLOR[player.skill] } as CSSProperties)}
        >
          <span>{player.name}</span>
        </div>
      ))}
    </div>
  );
}

// "12:05" on flip cards; "1:02:03" (one hour on) uses smaller cards.
function MatClock({ elapsed }: { elapsed: string }) {
  const text = elapsed ? elapsed.padStart(5, "0") : "--:--";
  return (
    <div className={`${styles.clock} ${text.length > 5 ? styles.longClock : ""}`} role="img" aria-label={`Playing for ${elapsed}`}>
      {[...text].map((character, index) => (character === ":" ? <i key={index}>:</i> : <b key={index}>{character}</b>))}
    </div>
  );
}

// One court: name tags on a green mat. "Won" under each team finishes the game
// and records who won (win stats, owner 2026-10-30); it unlocks after a minute.
function CourtMat({ court, onFinish, onRematch }: { court: CourtView; onFinish: CourtAction; onRematch: CourtAction }) {
  const isAvailable = court.status === "available";
  const { label: elapsed, ms: elapsedMs } = useElapsed(isAvailable ? null : court.startedAt);
  // A clock behind the server's gives a negative time: don't lock then.
  const resultsLocked = elapsedMs !== null && elapsedMs >= 0 && elapsedMs < RESULT_UNLOCK_MS;
  // Rematch first asks who won the round that just ended.
  const [asksRematchWinner, setAsksRematchWinner] = useState(false);
  const courtName = `Court ${court.courtNo}`;
  const teamNames = (team: 1 | 2) => (team === 1 ? court.team1 : court.team2).map((player) => player.name).join(" + ");

  if (isAvailable) {
    return (
      <section className={`${styles.court} ${styles.free}`} aria-label={courtName}>
        <div className={styles.inner}>
          <div className={styles.head}>
            <h2>{courtName}</h2>
          </div>
          <div className={styles.mat}>
            <span className={styles.available}>Available</span>
          </div>
        </div>
      </section>
    );
  }

  const rematch = (winnerTeam: WinnerTeam) => {
    setAsksRematchWinner(false);
    onRematch(court.courtNo, winnerTeam);
  };

  const renderWon = (team: 1 | 2) => (
    <button
      type="button"
      onClick={() => (asksRematchWinner ? rematch(team) : onFinish(court.courtNo, team))}
      disabled={!asksRematchWinner && resultsLocked}
      aria-label={`${teamNames(team)} won (Team ${team}): ${asksRematchWinner ? "rematch on" : "finish"} ${courtName}`}
      title={!asksRematchWinner && resultsLocked ? "Unlocks 1 minute into the game" : `${teamNames(team)} won`}
      className={`${skeu.key} ${skeu.gold} ${styles.won}`}
    >
      <TrophyIcon />
      Won
    </button>
  );

  return (
    <section className={styles.court} aria-label={courtName}>
      <div className={styles.inner}>
        <div className={styles.head}>
          {asksRematchWinner ? (
            <>
              <h2 className={styles.ask}>Who won this round?</h2>
              <button type="button" onClick={() => rematch(null)} aria-label={`Rematch on ${courtName}, no result`} className={styles.ghost}>
                No result
              </button>
              <button type="button" onClick={() => setAsksRematchWinner(false)} aria-label={`Cancel rematch on ${courtName}`} className={styles.ghost}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <h2>{courtName}</h2>
              <button
                type="button"
                onClick={() => onFinish(court.courtNo, null)}
                aria-label={`Finish ${courtName} without a result`}
                className={styles.ghost}
              >
                No result
              </button>
              {/* Owner, 2026-10-22: same four again ("round 2") = finish + the same teams. */}
              <button
                type="button"
                onClick={() => setAsksRematchWinner(true)}
                aria-label={`Rematch on ${courtName}: finish and play the same teams again`}
                className={styles.ghost}
              >
                Rematch
              </button>
            </>
          )}
        </div>

        <div className={styles.mat}>
          <Team players={court.team1} side={styles.team1} />
          <Team players={court.team2} side={styles.team2} />
        </div>

        <div className={styles.foot}>
          {renderWon(1)}
          <MatClock elapsed={elapsed} />
          {renderWon(2)}
        </div>
        {resultsLocked && !asksRematchWinner && <p className="sr-only">Winner buttons unlock at 1:00</p>}
      </div>
    </section>
  );
}

interface Props {
  courts: CourtView[];
  // "Won" (winner) or "No result" (null).
  onFinish: CourtAction;
  // Finish (with who won that round) and start the same teams again.
  onRematch: CourtAction;
  // "fill": all courts share the screen (Courts tab). "scroll": fixed height (View all courts).
  layout?: "fill" | "scroll";
}

const UPRIGHT_CLASS: Record<number, string> = { 2: styles.two, 3: styles.three, 4: styles.four };

export function CourtMats({ courts, onFinish, onRematch, layout = "fill" }: Props) {
  const columns = courts.length <= 1 ? 1 : courts.length === 2 || courts.length === 4 ? 2 : 3;
  const mats = courts.map((court) => <CourtMat key={court.courtNo} court={court} onFinish={onFinish} onRematch={onRematch} />);

  if (layout === "scroll") return <div className={styles.overlayCourts}>{mats}</div>;
  return (
    // 2 to 4 courts stand upright when there is room for them in one row (owner, 2026-12-15).
    <div className={`${styles.courtsArea} ${UPRIGHT_CLASS[courts.length] ?? ""}`}>
      <div className={styles.courts} style={{ "--cols": columns, "--rows": Math.ceil(courts.length / columns) } as CSSProperties}>
        {mats}
      </div>
    </div>
  );
}
