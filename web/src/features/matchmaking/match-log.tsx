import { useState } from "react";

import { ClipboardDialog } from "@/components/clipboard-dialog";
import frame from "@/components/clipboard-dialog.module.css";
import skeu from "@/components/skeu.module.css";
import { formatTeamLabel, teamPlayers } from "@/features/matchmaking/match-view";
import styles from "@/features/matchmaking/match-windows.module.css";
import type { MatchWithPlayers, WinnerTeam } from "@/services/matches";
import type { GameMode } from "@/services/queues";
import type { Enums } from "@/types/database";

type MatchStatus = Enums<"match_status">;

// Finished matches show who won instead.
const STATE: Record<Exclude<MatchStatus, "completed">, { label: string; className: string }> = {
  started: { label: "On Court", className: styles.started },
  queued: { label: "Up Next", className: styles.queued },
  cancelled: { label: "Cancelled", className: "" },
};

// Finished time, else start time, else when it was created (old formatWhen).
function formatWhen(match: MatchWithPlayers): string {
  const timestamp = match.completed_at ?? match.started_at ?? match.created_at;
  return new Date(timestamp).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" });
}

// Old app: court name, or "Coming up #N" for a match that never got a court.
function placeLabel(match: MatchWithPlayers): string {
  return match.court_no !== null ? `Court ${match.court_no}` : `Coming up #${match.queue_length || 1}`;
}

const smallKey = `${skeu.key} ${frame.key} ${styles.small}`;

// The Match Log as a score sheet: one line per team, "Won!" beside the winners.
// onPlayAgain: "Play again" on finished matches opens a custom match with the
// same teams (owner, 2026-10-22: groups ask for a round 2).
// onSetWinner: fix a wrong "Won" tap, or add / clear a result (win stats).
export function MatchLogDialog({
  matches,
  mode,
  onPlayAgain,
  onSetWinner,
  onClose,
}: {
  matches: MatchWithPlayers[];
  mode: GameMode;
  onPlayAgain: (match: MatchWithPlayers) => void;
  onSetWinner: (match: MatchWithPlayers, winnerTeam: WinnerTeam) => void;
  onClose: () => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);

  const renderMatch = (match: MatchWithPlayers) => {
    const isFinished = match.status === "completed";
    const isEditing = editingId === match.id;
    const teamLabel = (team: 1 | 2) => formatTeamLabel(teamPlayers(match, team), mode);
    const renderTeam = (team: 1 | 2) => (
      <span className={match.winner_team === team ? styles.winner : ""}>
        {teamLabel(team)}
        {match.winner_team === team && <i> Won!</i>}
      </span>
    );

    return (
      <li key={match.id} className={match.status === "cancelled" ? styles.cancelled : ""}>
        <div className={styles.place}>
          <b>{placeLabel(match)}</b>
          {formatWhen(match)}
        </div>
        <div className={styles.teams}>
          {renderTeam(1)}
          {renderTeam(2)}
        </div>
        <div className={styles.actions}>
          {match.status !== "completed" && (
            <span className={`${styles.state} ${STATE[match.status].className}`}>{STATE[match.status].label}</span>
          )}
          {isFinished && (
            <>
              {!match.winner_team && "No result"}
              <button
                type="button"
                onClick={() => setEditingId(isEditing ? null : match.id)}
                aria-expanded={isEditing}
                aria-label={`Change result of ${teamLabel(1)} vs ${teamLabel(2)}`}
                className={smallKey}
              >
                Result
              </button>
              <button type="button" onClick={() => onPlayAgain(match)} className={smallKey}>
                Play again
              </button>
            </>
          )}
        </div>
        {isEditing && (
          <div role="group" aria-label="Who won?" className={styles.results}>
            {([1, 2, null] as const).map((team) => {
              const isCurrent = match.winner_team === team;
              return (
                <button
                  key={team ?? "none"}
                  type="button"
                  aria-pressed={isCurrent}
                  onClick={() => {
                    setEditingId(null);
                    if (!isCurrent) onSetWinner(match, team);
                  }}
                  className={smallKey}
                >
                  {team ? `${teamLabel(team)} won` : "No result"}
                </button>
              );
            })}
          </div>
        )}
        {match.cancel_reason && <p className={styles.reason}>{match.cancel_reason}</p>}
      </li>
    );
  };

  return (
    <ClipboardDialog
      title="Match log"
      badge={matches.length > 1 ? `Last ${matches.length} matches` : undefined}
      onClose={onClose}
      maxWidth={800}
      bare
      closeOnBackdrop
    >
      {matches.length === 0 ? (
        <p className={frame.none}>No recent results yet.</p>
      ) : (
        <ol aria-label="Recent results" className={styles.log}>
          {matches.map(renderMatch)}
        </ol>
      )}
    </ClipboardDialog>
  );
}
