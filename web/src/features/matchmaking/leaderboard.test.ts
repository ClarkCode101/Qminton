import { describe, expect, it } from "vitest";

import { buildLeaderboard, formatWinRate } from "@/features/matchmaking/leaderboard";
import type { MatchWithPlayers } from "@/services/matches";

// Team 1 = the first two ids, team 2 = the last two (singles: one each).
function result(id: string, team1: number[], team2: number[], winner: 1 | 2 | null, status: MatchWithPlayers["status"] = "completed") {
  return {
    id,
    queue_id: "q1",
    match_no: 1,
    status,
    queue_order: null,
    court_no: 1,
    balance_text: "",
    explanation: "",
    queue_length: 0,
    cancel_reason: null,
    resume_existing: false,
    created_at: "2026-10-30T00:00:00Z",
    started_at: null,
    completed_at: null,
    winner_team: winner,
    match_players: [
      ...team1.map((playerId, index) => ({ team: 1, slot: index + 1, playerId })),
      ...team2.map((playerId, index) => ({ team: 2, slot: index + 1, playerId })),
    ].map(({ team, slot, playerId }) => ({
      match_id: id,
      queue_id: "q1",
      player_id: playerId,
      team,
      slot,
      player_name: `Old${playerId}`,
      player_skill: "beginner" as const,
    })),
  } satisfies MatchWithPlayers;
}

const names = new Map([
  [1, "Ana"],
  [2, "Ben"],
  [3, "Cy"],
  [4, "Dan"],
]);

describe("buildLeaderboard", () => {
  it("gives both partners the win and both opponents the loss", () => {
    const rows = buildLeaderboard([result("m1", [1, 2], [3, 4], 2)], names);
    expect(rows.map((row) => [row.name, row.wins, row.losses])).toEqual([
      ["Cy", 1, 0],
      ["Dan", 1, 0],
      ["Ana", 0, 1],
      ["Ben", 0, 1],
    ]);
  });

  it("ranks by wins, shares places on the same record, and skips matches without a result", () => {
    const rows = buildLeaderboard(
      [
        result("m1", [1, 2], [3, 4], 1),
        result("m2", [1, 3], [2, 4], 1),
        result("m3", [1, 4], [2, 3], null), // finished without result
        result("m4", [1, 2], [3, 4], null, "cancelled"),
      ],
      names,
    );
    expect(rows.map((row) => [row.rank, row.name, row.wins, row.losses])).toEqual([
      [1, "Ana", 2, 0],
      [2, "Ben", 1, 1],
      [2, "Cy", 1, 1],
      [4, "Dan", 0, 2],
    ]);
  });

  it("shows a win rate only from 3 results", () => {
    const two = buildLeaderboard([result("m1", [1], [2], 1), result("m2", [1], [2], 1)], names);
    expect(two[0].winRate).toBeNull();
    expect(formatWinRate(two[0].winRate)).toBe("—");

    const three = buildLeaderboard([result("m1", [1], [2], 1), result("m2", [1], [2], 1), result("m3", [1], [2], 2)], names);
    expect(formatWinRate(three[0].winRate)).toBe("67%");
  });

  it("puts the better win rate first on equal wins", () => {
    // Dan 3-4 has the most wins; then Ana 2-1 (67%) before Ben 2-2 (50%).
    const rows = buildLeaderboard(
      [
        result("a", [1], [4], 1),
        result("b", [1], [4], 1),
        result("c", [1], [4], 2),
        result("d", [2], [4], 1),
        result("e", [2], [4], 1),
        result("f", [2], [4], 2),
        result("g", [2], [4], 2),
      ],
      names,
    );
    expect(rows.map((row) => row.name)).toEqual(["Dan", "Ana", "Ben"]);
  });

  it("uses the current name, or the saved one for a player who left", () => {
    const rows = buildLeaderboard([result("m1", [1], [9], 1)], names);
    expect(rows.map((row) => row.name)).toEqual(["Ana", "Old9"]);
  });
});
