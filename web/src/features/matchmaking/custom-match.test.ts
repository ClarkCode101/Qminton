import { describe, expect, it } from "vitest";

import { assignPick, canAssign, EMPTY_TEAMS, isComplete, isPickable, startingTeams, teamOf } from "@/features/matchmaking/custom-match";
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
  it("puts each player in the team whose button was tapped", () => {
    let teams = EMPTY_TEAMS;
    teams = assignPick(teams, 1, 2, 2);
    teams = assignPick(teams, 2, 1, 2);
    teams = assignPick(teams, 3, 2, 2);
    teams = assignPick(teams, 4, 1, 2);
    expect(teams).toEqual({ team1: [2, 4], team2: [1, 3] });
    expect(isComplete(teams, 2)).toBe(true);
    expect(teamOf(teams, 3)).toBe(2);
    expect(teamOf(teams, 5)).toBeNull();
  });

  it("a full team takes nobody else (its button is disabled)", () => {
    const teams = { team1: [1, 2], team2: [3] };
    expect(assignPick(teams, 5, 1, 2)).toEqual(teams);
    expect(canAssign(teams, 5, 1, 2)).toBe(false);
    expect(canAssign(teams, 5, 2, 2)).toBe(true);
    // A player already in the full team can still be tapped (to take them out).
    expect(canAssign(teams, 1, 1, 2)).toBe(true);
  });

  it("the same team again takes them out; the other team moves them", () => {
    const teams = { team1: [1, 2], team2: [3] };
    expect(assignPick(teams, 2, 1, 2)).toEqual({ team1: [1], team2: [3] });
    expect(assignPick(teams, 2, 2, 2)).toEqual({ team1: [1], team2: [3, 2] });
  });

  it("singles: one player per team", () => {
    let teams = EMPTY_TEAMS;
    teams = assignPick(teams, 1, 1, 1);
    teams = assignPick(teams, 2, 1, 1);
    expect(teams).toEqual({ team1: [1], team2: [] });
    teams = assignPick(teams, 2, 2, 1);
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
