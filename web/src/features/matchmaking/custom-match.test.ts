import { describe, expect, it } from "vitest";

import { EMPTY_TEAMS, isComplete, isPickable, startingTeams, teamOf, togglePick } from "@/features/matchmaking/custom-match";
import type { Player } from "@/services/players";

function makePlayer(id: number, overrides: Partial<Player> = {}): Player {
  return {
    id,
    queue_id: "q1",
    name: `P${id}`,
    skill: "beginner",
    games_played: 0,
    queue_position: id,
    is_playing: false,
    is_waiting_match: false,
    is_paused: false,
    rest_games_needed: 0,
    last_match_no: 0,
    leave_code_hash: null,
    court_fee_pending: false,
    created_at: "2026-10-22T00:00:00Z",
    removed_at: null,
    ...overrides,
  };
}

describe("custom match picking", () => {
  it("fills Team 1 first, then Team 2, and stops when both are full", () => {
    let teams = EMPTY_TEAMS;
    for (const id of [1, 2, 3, 4, 5]) teams = togglePick(teams, id, 2);
    expect(teams).toEqual({ team1: [1, 2], team2: [3, 4] });
    expect(isComplete(teams, 2)).toBe(true);
    expect(teamOf(teams, 3)).toBe(2);
    expect(teamOf(teams, 5)).toBeNull();
  });

  it("tapping a picked player takes them out, and the next tap fills that slot", () => {
    let teams = { team1: [1, 2], team2: [3, 4] };
    teams = togglePick(teams, 2, 2);
    expect(teams).toEqual({ team1: [1], team2: [3, 4] });
    expect(isComplete(teams, 2)).toBe(false);
    expect(togglePick(teams, 9, 2)).toEqual({ team1: [1, 9], team2: [3, 4] });
  });

  it("singles: one player per team", () => {
    let teams = EMPTY_TEAMS;
    for (const id of [1, 2, 3]) teams = togglePick(teams, id, 1);
    expect(teams).toEqual({ team1: [1], team2: [2] });
    expect(isComplete(teams, 1)).toBe(true);
  });

  it("only free players can be picked (resting ones too)", () => {
    expect(isPickable(makePlayer(1))).toBe(true);
    expect(isPickable(makePlayer(2, { rest_games_needed: 1 }))).toBe(true);
    expect(isPickable(makePlayer(3, { is_playing: true }))).toBe(false);
    expect(isPickable(makePlayer(4, { is_waiting_match: true }))).toBe(false);
    expect(isPickable(makePlayer(5, { is_paused: true }))).toBe(false);
  });

  it("a rematch keeps the same teams, leaving out anyone who isn't free now", () => {
    const players = [makePlayer(1), makePlayer(2), makePlayer(3, { is_playing: true }), makePlayer(4)];
    expect(startingTeams({ team1: [1, 2], team2: [3, 4] }, players)).toEqual({
      teams: { team1: [1, 2], team2: [4] },
      leftOut: [3],
    });
    // Player 9 was removed from the queue.
    expect(startingTeams({ team1: [1, 9], team2: [2, 4] }, players).leftOut).toEqual([9]);
    expect(startingTeams(undefined, players)).toEqual({ teams: EMPTY_TEAMS, leftOut: [] });
  });
});
