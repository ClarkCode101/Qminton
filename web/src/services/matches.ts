import type { PairMemory } from "@/features/matchmaking/engine";
import { pairKey } from "@/features/matchmaking/engine";
import type { Player } from "@/services/players";
import type { Queue } from "@/services/queues";
import { supabase } from "@/services/supabase";
import type { Tables } from "@/types/database";

export type MatchPlayer = Tables<"match_players">;
export type MatchWithPlayers = Tables<"matches"> & { match_players: MatchPlayer[] };

export interface CreateMatchResult {
  status: "assigned" | "queued";
  courtNo: number | null;
  matchNo: number | null;
  queueLength: number;
}

// Everything the team picker needs, read fresh right before picking.
// The queue (with its version) is read FIRST: if anything changes after that,
// create_match sees a newer version and refuses, so we never save a pick that
// was based on old data.
export async function getMatchmakingSnapshot(queueId: string): Promise<{
  queue: Queue;
  players: Player[];
  memory: PairMemory;
  queuedCount: number;
  // Matches on a court right now (free courts = court_count - startedCount).
  startedCount: number;
}> {
  const { data: queue, error: queueError } = await supabase.from("queues").select("*").eq("id", queueId).single();
  if (queueError) throw queueError;

  const [playersResult, memoryResult, queuedResult, startedResult] = await Promise.all([
    supabase
      .from("players")
      .select("*")
      .eq("queue_id", queueId)
      .is("removed_at", null)
      .order("queue_position", { ascending: true })
      .order("id", { ascending: true }),
    supabase.from("pair_memory").select("*").eq("queue_id", queueId),
    supabase.from("matches").select("id", { count: "exact", head: true }).eq("queue_id", queueId).eq("status", "queued"),
    supabase.from("matches").select("id", { count: "exact", head: true }).eq("queue_id", queueId).eq("status", "started"),
  ]);
  if (playersResult.error) throw playersResult.error;
  if (memoryResult.error) throw memoryResult.error;
  if (queuedResult.error) throw queuedResult.error;
  if (startedResult.error) throw startedResult.error;

  const memory: PairMemory = {
    pair: new Map(),
    partner: new Map(),
    opponent: new Map(),
    opponentCount: new Map(),
    partnerCount: new Map(),
  };
  for (const row of memoryResult.data) {
    const key = pairKey(row.player_a, row.player_b);
    memory[row.kind].set(key, row.last_match_no);
    if (row.kind === "opponent" && row.times_together > 0) memory.opponentCount.set(key, row.times_together);
    if (row.kind === "partner" && row.times_together > 0) memory.partnerCount.set(key, row.times_together);
  }

  return {
    queue,
    players: playersResult.data,
    memory,
    queuedCount: queuedResult.count ?? 0,
    startedCount: startedResult.count ?? 0,
  };
}

// Saves a picked match: starts it on a free court, or adds it to Up Next.
export async function createMatch(input: {
  queueId: string;
  expectedVersion: number;
  team1: number[];
  team2: number[];
  balanceText: string;
  explanation: string;
}): Promise<CreateMatchResult> {
  const { data, error } = await supabase.rpc("create_match", {
    p_queue_id: input.queueId,
    p_expected_version: input.expectedVersion,
    p_team1: input.team1,
    p_team2: input.team2,
    p_balance_text: input.balanceText,
    p_explanation: input.explanation,
  });
  if (error) throw error;
  const result = data as { status: "assigned" | "queued"; court_no: number | null; match_no: number | null; queue_length: number };
  return { status: result.status, courtNo: result.court_no, matchNo: result.match_no, queueLength: result.queue_length };
}

// Who won a finished match: team 1 or 2, null = no result recorded.
export type WinnerTeam = 1 | 2 | null;

// Rematch (owner, 2026-10-22): the same teams again on the same court, right
// away (no rest, Up Next untouched). p_match_id guards against a double tap.
// winnerTeam = who won the round that just ended (optional).
export async function rematchCourt(
  queueId: string,
  courtNo: number,
  matchId: string,
  winnerTeam: WinnerTeam = null,
): Promise<{ courtNo: number; matchNo: number }> {
  const { data, error } = await supabase.rpc("rematch_court", {
    p_queue_id: queueId,
    p_court_no: courtNo,
    p_match_id: matchId,
    ...(winnerTeam ? { p_winner_team: winnerTeam } : {}),
  });
  if (error) throw error;
  const result = data as { court_no: number; match_no: number };
  return { courtNo: result.court_no, matchNo: result.match_no };
}

export async function cancelQueuedMatch(queueId: string, matchId: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_queued_match", { p_queue_id: queueId, p_match_id: matchId });
  if (error) throw error;
}

// "Finish Game". matchId = the match the organizer saw on that court, so a
// double tap can't finish the next match that just started there.
// winnerTeam: the "Team 1 won" / "Team 2 won" buttons (null = finish without result).
// Returns the old API's message, e.g. "Court is now available".
export async function finishGame(queueId: string, courtNo: number, matchId: string, winnerTeam: WinnerTeam = null): Promise<string> {
  const { data, error } = await supabase.rpc("finish_game", {
    p_queue_id: queueId,
    p_court_no: courtNo,
    p_match_id: matchId,
    ...(winnerTeam ? { p_winner_team: winnerTeam } : {}),
  });
  if (error) throw error;
  return (data as { message: string }).message;
}

// Match Log: fix or clear the winner of a finished match.
export async function setMatchWinner(queueId: string, matchId: string, winnerTeam: WinnerTeam): Promise<void> {
  const { error } = await supabase.rpc("set_match_winner", {
    p_queue_id: queueId,
    p_match_id: matchId,
    // The generated type has no null here, but the function takes null (= clear).
    p_winner_team: winnerTeam as number,
  });
  if (error) throw error;
}

// Leaderboard: every finished match that has a winner, with its players.
export async function listMatchResults(queueId: string): Promise<MatchWithPlayers[]> {
  const { data, error } = await supabase
    .from("matches")
    .select("*, match_players(*)")
    .eq("queue_id", queueId)
    .eq("status", "completed")
    .not("winner_team", "is", null);
  if (error) throw error;
  return data as MatchWithPlayers[];
}

// Clears courts, Up Next and the anti-repeat memory; match history is kept.
export async function resetMatchmaking(queueId: string, includePlayersOnBreak: boolean): Promise<string> {
  const { data, error } = await supabase.rpc("reset_matchmaking", {
    p_queue_id: queueId,
    p_include_players_on_break: includePlayersOnBreak,
  });
  if (error) throw error;
  return (data as { message: string }).message;
}

// Match Log: every match of the queue (running, waiting, finished, cancelled),
// newest first like the old app (match number, then time; queued ones without
// a number last). Returns the newest `limit` entries and the total count.
export async function listMatchHistory(
  queueId: string,
  limit = 12,
): Promise<{ entries: MatchWithPlayers[]; total: number }> {
  const { data, error, count } = await supabase
    .from("matches")
    .select("*, match_players(*)", { count: "exact" })
    .eq("queue_id", queueId)
    .order("match_no", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return { entries: data as MatchWithPlayers[], total: count ?? data.length };
}

// Matches on a court right now and matches waiting in Up Next, with their players.
export async function listActiveMatches(queueId: string): Promise<MatchWithPlayers[]> {
  const { data, error } = await supabase
    .from("matches")
    .select("*, match_players(*)")
    .eq("queue_id", queueId)
    .in("status", ["started", "queued"])
    .order("queue_order", { ascending: true, nullsFirst: true })
    .order("court_no", { ascending: true });
  if (error) throw error;
  return data as MatchWithPlayers[];
}
