import type { Player } from "@/services/players";
import type { GameMode } from "@/services/queues";

// Custom match (owner, 2026-10-22): the organizer picks who plays with whom,
// e.g. players asking to be teammates or opponents, or the same four again
// ("rematch"). Saved with the same create_match as the automatic picker; the
// database re-checks that every player is still free.

export interface CustomTeams {
  team1: number[];
  team2: number[];
}

export const EMPTY_TEAMS: CustomTeams = { team1: [], team2: [] };

export const CUSTOM_MATCH_EXPLANATION = "Custom match picked by the organizer.";

export function teamSizeFor(mode: GameMode): number {
  return mode === "singles" ? 1 : 2;
}

// Players who can be put in a match now: not on a court, not in Up Next, not
// on a break. Resting players can be picked: the organizer decides.
export function isPickable(player: Player): boolean {
  return !player.is_playing && !player.is_waiting_match && !player.is_paused;
}

export function teamOf(teams: CustomTeams, playerId: number): 1 | 2 | null {
  if (teams.team1.includes(playerId)) return 1;
  if (teams.team2.includes(playerId)) return 2;
  return null;
}

// Tapping a player: puts them in the first open slot (Team 1 first), or takes
// them out if they were already picked. Nothing happens when both teams are full.
export function togglePick(teams: CustomTeams, playerId: number, teamSize: number): CustomTeams {
  if (teamOf(teams, playerId) !== null) return removePick(teams, playerId);
  if (teams.team1.length < teamSize) return { ...teams, team1: [...teams.team1, playerId] };
  if (teams.team2.length < teamSize) return { ...teams, team2: [...teams.team2, playerId] };
  return teams;
}

export function removePick(teams: CustomTeams, playerId: number): CustomTeams {
  return { team1: teams.team1.filter((id) => id !== playerId), team2: teams.team2.filter((id) => id !== playerId) };
}

export function isComplete(teams: CustomTeams, teamSize: number): boolean {
  return teams.team1.length === teamSize && teams.team2.length === teamSize;
}

// A rematch / "Play again" starts from an earlier match's teams; anyone who
// isn't free now (playing, in Up Next, on a break or removed) is left out.
export function startingTeams(
  initial: CustomTeams | undefined,
  players: Player[],
): { teams: CustomTeams; leftOut: number[] } {
  if (!initial) return { teams: EMPTY_TEAMS, leftOut: [] };
  const free = new Set(players.filter(isPickable).map((player) => player.id));
  const keep = (ids: number[]) => ids.filter((id) => free.has(id));
  return {
    teams: { team1: keep(initial.team1), team2: keep(initial.team2) },
    leftOut: [...initial.team1, ...initial.team2].filter((id) => !free.has(id)),
  };
}
