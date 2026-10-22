import { useEffect, useId, useState } from "react";

import { CloseButton } from "@/components/close-button";
import {
  isComplete,
  isPickable,
  removePick,
  startingTeams,
  teamOf,
  teamSizeFor,
  togglePick,
  type CustomTeams,
} from "@/features/matchmaking/custom-match";
import { buildBalanceText } from "@/features/matchmaking/engine";
import { SKILL_LABELS } from "@/features/players/player-status";
import { SkillDot } from "@/features/players/skill-picker";
import type { Player } from "@/services/players";
import type { GameMode } from "@/services/queues";

interface Props {
  players: Player[];
  mode: GameMode;
  // Free courts now: the match starts right away, or waits in Up Next.
  freeCourts: number;
  // "Play again" from the Match Log: the teams of that match.
  initialTeams?: CustomTeams;
  busy: boolean;
  onCreate: (teams: CustomTeams) => void;
  onClose: () => void;
}

// Custom match (owner, 2026-10-22): the organizer picks the teams, e.g. when
// players ask to play together or against each other. Tap players to fill
// Team 1, then Team 2; tap again (or ✕) to take them out. Closes with ✕,
// Cancel or Esc only (form dialog rule).
export function CustomMatchDialog({ players, mode, freeCourts, initialTeams, busy, onCreate, onClose }: Props) {
  const ids = useId();
  const teamSize = teamSizeFor(mode);
  const byId = new Map(players.map((player) => [player.id, player]));
  const [start] = useState(() => startingTeams(initialTeams, players));
  const [teams, setTeams] = useState<CustomTeams>(start.teams);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [busy, onClose]);

  const pickable = players.filter(isPickable);
  const notListed = players.length - pickable.length;
  const query = search.trim().toLowerCase();
  const shown = query ? pickable.filter((player) => player.name.toLowerCase().includes(query)) : pickable;
  const complete = isComplete(teams, teamSize);
  const full = teams.team1.length + teams.team2.length === teamSize * 2;
  const picked = (team: number[]) => team.map((id) => byId.get(id)).filter((player): player is Player => player !== undefined);
  const leftOutNames = start.leftOut.map((id) => byId.get(id)?.name).filter(Boolean);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${ids}-title`}
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-[28px] border border-sky-200 bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-4 sm:px-6">
          <div>
            <h2 id={`${ids}-title`} className="text-lg font-bold text-slate-900">
              Custom match
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">Tap players to fill Team 1, then Team 2.</p>
          </div>
          <CloseButton label="Close custom match" onClick={onClose} disabled={busy} size="sm" />
        </div>

        {/* The two teams being built. */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-5 pt-3 sm:gap-3 sm:px-6">
          {([1, 2] as const).map((team) => (
            <TeamBox
              key={team}
              team={team}
              players={picked(team === 1 ? teams.team1 : teams.team2)}
              teamSize={teamSize}
              onRemove={(id) => setTeams((current) => removePick(current, id))}
              className={team === 1 ? "col-start-1" : "col-start-3"}
            />
          ))}
          <span className="col-start-2 row-start-1 text-xs font-semibold text-slate-400">vs</span>
        </div>
        <p className="px-5 pt-2 text-center text-xs font-medium text-slate-500 sm:px-6" aria-live="polite">
          {complete ? buildBalanceText(picked(teams.team1), picked(teams.team2)) : " "}
        </p>
        {leftOutNames.length > 0 && (
          <p className="mx-5 mt-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 sm:mx-6">
            Left out (not free right now): {leftOutNames.join(", ")}
          </p>
        )}

        <div className="border-b border-sky-100 px-5 pb-3 pt-3 sm:px-6">
          <label htmlFor={`${ids}-search`} className="sr-only">
            Search players
          </label>
          <input
            id={`${ids}-search`}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search players"
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none placeholder:text-slate-500 focus:border-blue-300 focus:ring-2 focus:ring-sky-100"
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3 sm:px-6">
          {pickable.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No free players right now.</p>
          ) : shown.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No free player named "{search.trim()}".</p>
          ) : (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Free players">
              {shown.map((player) => {
                const team = teamOf(teams, player.id);
                const disabled = team === null && full;
                return (
                  <li key={player.id}>
                    <button
                      type="button"
                      aria-pressed={team !== null}
                      disabled={disabled}
                      onClick={() => setTeams((current) => togglePick(current, player.id, teamSize))}
                      className={`flex min-h-12 w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
                        team !== null ? "border-blue-300 bg-blue-50" : "border-slate-200 bg-white hover:border-sky-200 hover:bg-sky-50/50"
                      }`}
                    >
                      <SkillDot skill={player.skill} />
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-sm font-semibold leading-tight text-slate-800">{player.name}</span>
                        <span className="text-[11px] text-slate-500">
                          {SKILL_LABELS[player.skill]}
                          {player.rest_games_needed > 0 ? ` · Rest ${player.rest_games_needed}` : ""}
                        </span>
                      </span>
                      {team !== null && <span className="shrink-0 text-[11px] font-bold text-blue-700">Team {team}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {notListed > 0 && (
            <p className="mt-3 text-xs text-slate-500">
              {notListed} {notListed === 1 ? "player is" : "players are"} on a court, in Up Next or on a break.
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-sky-100 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onCreate(teams)}
            disabled={!complete || busy}
            className="inline-flex min-h-10 items-center justify-center rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {busy ? "Saving..." : freeCourts > 0 ? "Start match" : "Add to Up Next"}
          </button>
        </div>
      </div>
    </div>
  );
}

function TeamBox({
  team,
  players,
  teamSize,
  onRemove,
  className,
}: {
  team: 1 | 2;
  players: Player[];
  teamSize: number;
  onRemove: (id: number) => void;
  className: string;
}) {
  const empty = Math.max(0, teamSize - players.length);
  return (
    <section aria-label={`Team ${team}`} className={`row-start-1 min-w-0 rounded-2xl border border-sky-100 bg-sky-50/50 p-2 ${className}`}>
      <p className="px-1 text-[11px] font-bold uppercase tracking-[0.14em] text-sky-700">Team {team}</p>
      <ul className="mt-1.5 space-y-1.5">
        {players.map((player) => (
          <li key={player.id} className="flex min-h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white pl-2.5 pr-1">
            <SkillDot skill={player.skill} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{player.name}</span>
            <button
              type="button"
              onClick={() => onRemove(player.id)}
              aria-label={`Remove ${player.name} from Team ${team}`}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              ✕
            </button>
          </li>
        ))}
        {Array.from({ length: empty }, (_, index) => (
          <li key={`empty-${index}`} className="flex min-h-9 items-center rounded-lg border border-dashed border-slate-300 px-2.5 text-xs text-slate-400">
            Empty
          </li>
        ))}
      </ul>
    </section>
  );
}
