import type { MatchWithPlayers } from "@/services/matches";

// Leaderboard (owner, 2026-10-30): wins and losses per player this session,
// from finished matches that have a winner. In doubles both partners get the win.

export interface LeaderboardRow {
  rank: number;
  playerId: number;
  name: string;
  wins: number;
  losses: number;
  // null until MIN_GAMES_FOR_RATE results: 1 of 1 = "100%" says little.
  winRate: number | null;
}

export const MIN_GAMES_FOR_RATE = 3;

// currentNames: today's names by player id (a renamed player shows the new
// name); players who left keep the name saved with their matches.
export function buildLeaderboard(matches: MatchWithPlayers[], currentNames: Map<number, string>): LeaderboardRow[] {
  const byPlayer = new Map<number, { name: string; wins: number; losses: number }>();

  for (const match of matches) {
    if (match.status !== "completed" || (match.winner_team !== 1 && match.winner_team !== 2)) continue;
    for (const player of match.match_players) {
      const entry = byPlayer.get(player.player_id) ?? {
        name: currentNames.get(player.player_id) ?? player.player_name,
        wins: 0,
        losses: 0,
      };
      if (player.team === match.winner_team) entry.wins += 1;
      else entry.losses += 1;
      byPlayer.set(player.player_id, entry);
    }
  }

  const rows = [...byPlayer.entries()].map(([playerId, { name, wins, losses }]) => ({
    playerId,
    name,
    wins,
    losses,
    winRate: wins + losses >= MIN_GAMES_FOR_RATE ? wins / (wins + losses) : null,
  }));

  // Most wins first; then the better win rate, then fewer losses, then A-Z.
  rows.sort(
    (left, right) =>
      right.wins - left.wins ||
      (right.winRate ?? -1) - (left.winRate ?? -1) ||
      left.losses - right.losses ||
      left.name.localeCompare(right.name),
  );

  // Same wins and losses = same place (1, 2, 2, 4).
  return rows.map((row, index) => {
    let rank = index + 1;
    for (let i = index - 1; i >= 0 && rows[i].wins === row.wins && rows[i].losses === row.losses; i -= 1) rank = i + 1;
    return { ...row, rank };
  });
}

export function formatWinRate(rate: number | null): string {
  return rate === null ? "—" : `${Math.round(rate * 100)}%`;
}
