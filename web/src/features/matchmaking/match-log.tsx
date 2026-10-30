import { useState } from "react";

import { formatTeamLabel, teamPlayers } from "@/features/matchmaking/match-view";
import type { MatchWithPlayers, WinnerTeam } from "@/services/matches";
import type { GameMode } from "@/services/queues";
import type { Enums } from "@/types/database";

type MatchStatus = Enums<"match_status">;

// Same labels and colors as the old MatchHistoryPanel.
const STATUS: Record<MatchStatus, { label: string; className: string }> = {
  completed: { label: "Finished", className: "bg-emerald-50 text-emerald-700 border-emerald-100" },
  started: { label: "On Court", className: "bg-blue-50 text-blue-700 border-blue-100" },
  queued: { label: "Up Next", className: "bg-indigo-50 text-indigo-700 border-indigo-100" },
  cancelled: { label: "Cancelled", className: "bg-rose-50 text-rose-700 border-rose-100" },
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

const smallButtonClass =
  "inline-flex min-h-8 shrink-0 items-center rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer";

// onPlayAgain: "Play again" on finished matches opens a custom match with the
// same teams (owner, 2026-10-22: groups ask for a round 2).
// onSetWinner: fix a wrong "Team N won" tap, or add / clear a result (win stats).
export function MatchLogList({
  matches,
  mode,
  onPlayAgain,
  onSetWinner,
}: {
  matches: MatchWithPlayers[];
  mode: GameMode;
  onPlayAgain?: (match: MatchWithPlayers) => void;
  onSetWinner?: (match: MatchWithPlayers, winnerTeam: WinnerTeam) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);

  if (matches.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-sky-200 bg-sky-50/40 px-4 py-10 text-center text-sm text-slate-500">
        No recent results yet.
      </div>
    );
  }

  return (
    <ol className="space-y-2" aria-label="Recent results">
      {matches.map((match) => {
        const status = STATUS[match.status];
        const isEditing = editingId === match.id;
        const teamLabel = (team: 1 | 2) => formatTeamLabel(teamPlayers(match, team), mode);
        const teamClass = (team: 1 | 2) =>
          match.winner_team === team ? "font-bold text-emerald-700" : match.winner_team ? "font-semibold text-slate-500" : "font-semibold text-slate-700";

        return (
          <li key={match.id} className="rounded-xl border border-sky-100 bg-slate-50/70 px-4 py-3">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-medium ${status.className}`}>
                {status.label}
              </span>
              <span className="text-xs text-slate-500">{placeLabel(match)}</span>
              <span className="text-xs text-slate-500">{formatWhen(match)}</span>
              {match.status === "completed" && (
                <span className="text-xs font-medium text-slate-500">
                  {match.winner_team ? `· Team ${match.winner_team} won` : "· No result"}
                </span>
              )}
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 text-sm">
                <span className={teamClass(1)}>{teamLabel(1)}</span>
                <span className="text-slate-400"> vs </span>
                <span className={teamClass(2)}>{teamLabel(2)}</span>
              </p>
              {match.status === "completed" && (onSetWinner || onPlayAgain) && (
                <div className="flex shrink-0 gap-1.5">
                  {onSetWinner && (
                    <button
                      type="button"
                      onClick={() => setEditingId(isEditing ? null : match.id)}
                      aria-expanded={isEditing}
                      aria-label={`Change result of ${teamLabel(1)} vs ${teamLabel(2)}`}
                      className={`${smallButtonClass} border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
                    >
                      Result
                    </button>
                  )}
                  {onPlayAgain && (
                    <button
                      type="button"
                      onClick={() => onPlayAgain(match)}
                      className={`${smallButtonClass} border-sky-200 bg-white text-sky-700 hover:bg-sky-50`}
                    >
                      Play again
                    </button>
                  )}
                </div>
              )}
            </div>
            {isEditing && onSetWinner && (
              <div role="group" aria-label="Who won?" className="mt-2 flex flex-wrap gap-1.5">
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
                      className={`${smallButtonClass} ${
                        isCurrent ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {team ? `${teamLabel(team)} won` : "No result"}
                    </button>
                  );
                })}
              </div>
            )}
            {match.cancel_reason && <p className="mt-1 text-xs text-rose-600">{match.cancel_reason}</p>}
          </li>
        );
      })}
    </ol>
  );
}
