import type { Player, SkillLevel } from "@/services/players";

// A player's status, in the same order of checks as the old app (QueueCard.getRestStatus).
export type PlayerStatus =
  | { type: "queued" }
  | { type: "playing" }
  | { type: "paused" }
  | { type: "resting"; gamesLeft: number }
  | { type: "ready" };

export type PlayerStatusType = PlayerStatus["type"];
export type PlayerFilter = "all" | "ready" | "paused" | "resting" | "queued" | "playing";

export const SKILL_LABELS: Record<SkillLevel, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advance: "Advanced",
};

// Skill levels in order, with how many bars the skill icon fills.
// One color per skill, light to dark in the app's blue (owner, 2026-10-21): the
// dot in the skill picker and the initials circle in lists use the same color.
export const SKILL_DOT: Record<SkillLevel, string> = {
  beginner: "bg-sky-300",
  intermediate: "bg-sky-500",
  advance: "bg-blue-700",
};
// The same three as plain colors, for name tags and dots drawn in CSS.
export const SKILL_COLOR: Record<SkillLevel, string> = { beginner: "#7dd3fc", intermediate: "#0ea5e9", advance: "#1d4ed8" };
export const SKILL_AVATAR: Record<SkillLevel, string> = {
  beginner: "bg-sky-200 text-sky-900",
  intermediate: "bg-sky-500 text-white",
  advance: "bg-blue-700 text-white",
};

export const SKILLS: { value: SkillLevel; bars: 1 | 2 | 3 }[] = [
  { value: "beginner", bars: 1 },
  { value: "intermediate", bars: 2 },
  { value: "advance", bars: 3 },
];

export const FILTER_OPTIONS: { value: PlayerFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "ready", label: "Ready" },
  { value: "paused", label: "On Break" },
  { value: "resting", label: "Resting" },
  { value: "queued", label: "Up Next" },
  { value: "playing", label: "Playing" },
];

// Ready first, players on court last (old MAIN_LIST_STATUS_PRIORITY).
const STATUS_PRIORITY: Record<PlayerStatusType, number> = {
  ready: 0,
  queued: 1,
  paused: 2,
  resting: 3,
  playing: 4,
};

export function getPlayerStatus(player: Player): PlayerStatus {
  if (player.is_waiting_match) return { type: "queued" };
  if (player.is_playing) return { type: "playing" };
  if (player.is_paused) return { type: "paused" };
  if (player.rest_games_needed > 0) return { type: "resting", gamesLeft: player.rest_games_needed };
  return { type: "ready" };
}

export function getStatusLabel(status: PlayerStatus): string {
  switch (status.type) {
    case "queued":
      return "Up Next";
    case "playing":
      return "On Court";
    case "paused":
      return "On Break";
    case "resting":
      return `Rest ${status.gamesLeft}`;
    case "ready":
      return "Ready";
  }
}

// On court or locked into a queued match: can't be paused, moved or removed.
export function isPlayerLocked(player: Player): boolean {
  return player.is_playing || player.is_waiting_match;
}

export interface PlayerEntry {
  player: Player;
  status: PlayerStatus;
}

// The sidebar list: search by name, filter by status, then sort by status
// priority -> queue position -> id (same as the old sidebar).
export function getVisiblePlayers(players: Player[], searchQuery: string, filter: PlayerFilter): PlayerEntry[] {
  const query = searchQuery.trim().toLowerCase();

  return players
    .map((player) => ({ player, status: getPlayerStatus(player) }))
    .filter(({ player, status }) => {
      const matchesSearch = query.length === 0 || player.name.toLowerCase().includes(query);
      const matchesFilter = filter === "all" || status.type === filter;
      return matchesSearch && matchesFilter;
    })
    .sort(
      (left, right) =>
        STATUS_PRIORITY[left.status.type] - STATUS_PRIORITY[right.status.type] ||
        left.player.queue_position - right.player.queue_position ||
        left.player.id - right.player.id,
    );
}

// How many players are in each filter (for the filter tabs).
export function countPlayersByFilter(players: Player[]): Record<PlayerFilter, number> {
  const counts: Record<PlayerFilter, number> = { all: players.length, ready: 0, paused: 0, resting: 0, queued: 0, playing: 0 };
  for (const player of players) {
    counts[getPlayerStatus(player).type] += 1;
  }
  return counts;
}
