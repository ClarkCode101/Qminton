import { useState, type CSSProperties } from "react";

import { ClipboardDialog, DialogButtons } from "@/components/clipboard-dialog";
import frame from "@/components/clipboard-dialog.module.css";
import skeu from "@/components/skeu.module.css";
import {
  assignPick,
  canAssign,
  isComplete,
  isPickable,
  removePick,
  startingTeams,
  teamOf,
  teamSizeFor,
  type CustomTeams,
} from "@/features/matchmaking/custom-match";
import { buildBalanceText } from "@/features/matchmaking/engine";
import styles from "@/features/matchmaking/match-windows.module.css";
import { SKILL_COLOR, SKILL_LABELS } from "@/features/players/player-status";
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
// players ask to play together or against each other. Each player has a "1"
// and a "2" button (owner, 2026-10-28: clearer than dragging, and works on a
// tablet); tap it again, or ✕ on the name tag, to take them out. Closes with
// ✕, Cancel or Esc only (form dialog rule).
export function CustomMatchDialog({ players, mode, freeCourts, initialTeams, busy, onCreate, onClose }: Props) {
  const teamSize = teamSizeFor(mode);
  const byId = new Map(players.map((player) => [player.id, player]));
  const [start] = useState(() => startingTeams(initialTeams, players));
  const [teams, setTeams] = useState<CustomTeams>(start.teams);
  const [search, setSearch] = useState("");

  const pickable = players.filter(isPickable);
  const notListed = players.length - pickable.length;
  const query = search.trim().toLowerCase();
  const shown = query ? pickable.filter((player) => player.name.toLowerCase().includes(query)) : pickable;
  const complete = isComplete(teams, teamSize);
  const picked = (team: number[]) => team.map((id) => byId.get(id)).filter((player): player is Player => player !== undefined);
  const leftOutNames = start.leftOut.map((id) => byId.get(id)?.name).filter(Boolean);

  return (
    <ClipboardDialog
      title="Custom match"
      closeLabel="Close custom match"
      busy={busy}
      onClose={onClose}
      maxWidth={760}
      bare
      footer={
        <DialogButtons
          busy={busy}
          disabled={!complete}
          tone="blue"
          label={freeCourts > 0 ? "Start match" : "Add to Up Next"}
          onCancel={onClose}
          onConfirm={() => onCreate(teams)}
        />
      }
    >
      <div className={styles.build}>
        {/* The two teams being built, on a court. */}
        <div className={styles.court}>
          <div className={styles.sides}>
            {([1, 2] as const).map((team) => (
              <TeamSide
                key={team}
                team={team}
                players={picked(team === 1 ? teams.team1 : teams.team2)}
                teamSize={teamSize}
                onRemove={(id) => setTeams((current) => removePick(current, id))}
              />
            ))}
          </div>
        </div>
        <p className={styles.balance} aria-live="polite">
          {complete ? buildBalanceText(picked(teams.team1), picked(teams.team2)) : "Tap 1 or 2 to pick a team"}
        </p>
        {leftOutNames.length > 0 && <p className={styles.leftOut}>Left out (not free right now): {leftOutNames.join(", ")}</p>}
        <div className={styles.write}>
          <input type="text" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search players" placeholder="Find a player" />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Clear player search">
              ✕
            </button>
          )}
        </div>
      </div>

      <div className={frame.scroll}>
        {pickable.length === 0 ? (
          <p className={frame.none}>No free players right now.</p>
        ) : shown.length === 0 ? (
          <p className={frame.none}>No free player named "{search.trim()}".</p>
        ) : (
          <ul className={styles.free} aria-label="Free players">
            {shown.map((player) => {
              const team = teamOf(teams, player.id);
              return (
                <li key={player.id} className={team !== null ? styles.in : ""}>
                  <SkillDot skill={player.skill} />
                  <span className={styles.who}>
                    <b>{player.name}</b>
                    <small>
                      {SKILL_LABELS[player.skill]}
                      {player.rest_games_needed > 0 ? ` · Rest ${player.rest_games_needed}` : ""}
                    </small>
                  </span>
                  {([1, 2] as const).map((option) => {
                    const isIn = team === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={isIn}
                        aria-label={isIn ? `Take ${player.name} out of Team ${option}` : `Put ${player.name} in Team ${option}`}
                        disabled={!canAssign(teams, player.id, option, teamSize)}
                        onClick={() => setTeams((current) => assignPick(current, player.id, option, teamSize))}
                        className={`${skeu.key} ${frame.key} ${styles.number}`}
                      >
                        {option}
                      </button>
                    );
                  })}
                </li>
              );
            })}
          </ul>
        )}
        {notListed > 0 && (
          <p className={styles.away}>
            {notListed} {notListed === 1 ? "player is" : "players are"} on a court, in Up Next or on a break.
          </p>
        )}
      </div>
    </ClipboardDialog>
  );
}

// One half of the court: a name tag per player, dashed places still to fill.
function TeamSide({
  team,
  players,
  teamSize,
  onRemove,
}: {
  team: 1 | 2;
  players: Player[];
  teamSize: number;
  onRemove: (id: number) => void;
}) {
  const empty = Math.max(0, teamSize - players.length);
  return (
    <section aria-label={`Team ${team}`} className={styles.team}>
      <h3>Team {team}</h3>
      <ul>
        {players.map((player) => (
          <li key={player.id} title={player.name} className={styles.tag} style={{ "--skill": SKILL_COLOR[player.skill] } as CSSProperties}>
            <span>{player.name}</span>
            <button type="button" onClick={() => onRemove(player.id)} aria-label={`Remove ${player.name} from Team ${team}`}>
              ✕
            </button>
          </li>
        ))}
        {Array.from({ length: empty }, (_, index) => (
          <li key={`empty-${index}`} className={styles.slot}>
            Empty
          </li>
        ))}
      </ul>
    </section>
  );
}
