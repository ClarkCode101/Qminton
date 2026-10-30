import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useRef } from "react";

import { CUSTOM_MATCH_EXPLANATION, isPickable, type CustomTeams } from "@/features/matchmaking/custom-match";
import { buildBalanceText, pickMatch, type EnginePlayer } from "@/features/matchmaking/engine";
import { buildMatchToastMessage } from "@/features/matchmaking/match-view";
import { queueKeys } from "@/features/queues/use-queues";
import { useToast } from "@/hooks/use-toast";
import { toUserMessage } from "@/services/errors";
import {
  cancelQueuedMatch,
  createMatch,
  finishGame,
  getMatchmakingSnapshot,
  listActiveMatches,
  listMatchHistory,
  listMatchResults,
  rematchCourt,
  resetMatchmaking,
  setMatchWinner,
  type CreateMatchResult,
  type MatchWithPlayers,
  type WinnerTeam,
} from "@/services/matches";
import type { Player } from "@/services/players";

// Both keys start with ["queues", queueId], so any change to the queue
// (which invalidates queueKeys.detail) also refreshes them.
//
// Speed: each action shows its result as soon as the database has saved it,
// and the screen reloads in the background (it used to wait for the reload).
export const matchKeys = {
  active: (queueId: string) => ["queues", queueId, "matches"] as const,
  history: (queueId: string) => ["queues", queueId, "history"] as const,
  results: (queueId: string) => ["queues", queueId, "results"] as const,
};

const VERSION_CONFLICT = "This queue was changed on another device. Please try again.";

function toEnginePlayer(player: Player): EnginePlayer {
  return {
    id: player.id,
    name: player.name,
    skill: player.skill,
    queuePosition: player.queue_position,
    gamesPlayed: player.games_played,
    isPlaying: player.is_playing,
    isWaitingMatch: player.is_waiting_match,
    isPaused: player.is_paused,
    restGamesNeeded: player.rest_games_needed,
  };
}

// Reloads this queue's data (and the landing page list) without waiting for it.
function reloadQueue(queryClient: QueryClient, queueId: string) {
  void queryClient.invalidateQueries({ queryKey: queueKeys.detail(queueId) });
  void queryClient.invalidateQueries({ queryKey: queueKeys.list, exact: true });
}

export function useActiveMatches(queueId: string) {
  return useQuery({ queryKey: matchKeys.active(queueId), queryFn: () => listActiveMatches(queueId) });
}

// The newest 12 Match Log entries (old overlay limit) + the total for the button.
export function useMatchHistory(queueId: string) {
  return useQuery({ queryKey: matchKeys.history(queueId), queryFn: () => listMatchHistory(queueId, 12) });
}

// Finished matches with a winner, for the Leaderboard (only loaded while it is open).
export function useMatchResults(queueId: string, { enabled }: { enabled: boolean }) {
  return useQuery({ queryKey: matchKeys.results(queueId), queryFn: () => listMatchResults(queueId), enabled });
}

// Match Log: change or clear who won a finished match.
export function useSetMatchWinner(queueId: string) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: ({ matchId, winnerTeam }: { matchId: string; winnerTeam: WinnerTeam }) => setMatchWinner(queueId, matchId, winnerTeam),
    onSuccess: (_result, { winnerTeam }) => {
      showToast(winnerTeam ? `Result saved: Team ${winnerTeam} won` : "Result cleared", "success");
      reloadQueue(queryClient, queueId);
    },
    onError: (error) => {
      showToast(toUserMessage(error, "Failed to save the result"), "error");
    },
  });
}

// "Start Next Match" / "Queue Next Match":
//   1. read fresh data, 2. pick teams in the browser, 3. save with create_match.
// If another device changed the queue in between, the database refuses the
// stale pick; we then read again and pick again once before giving up.
export function useStartNextMatch(queueId: string) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: async () => {
      for (let attempt = 0; ; attempt += 1) {
        const snapshot = await getMatchmakingSnapshot(queueId);
        const pick = pickMatch({
          mode: snapshot.queue.game_mode,
          players: snapshot.players.map(toEnginePlayer),
          currentMatchNo: snapshot.queue.match_no,
          hasPendingMatches: snapshot.queuedCount > 0,
          memory: snapshot.memory,
          rng: Math.random,
        });
        if (!pick.ok) {
          // Same shape as database errors, so the toast shows the message.
          throw { code: "P0001", message: pick.message };
        }

        try {
          const result = await createMatch({
            queueId,
            expectedVersion: snapshot.queue.version,
            team1: pick.team1.map((player) => player.id),
            team2: pick.team2.map((player) => player.id),
            balanceText: pick.balanceText,
            explanation: pick.explanation,
          });
          return { result, pick, mode: snapshot.queue.game_mode };
        } catch (error) {
          const isConflict = typeof error === "object" && error !== null && "message" in error && error.message === VERSION_CONFLICT;
          if (!isConflict || attempt >= 1) throw error;
        }
      }
    },
    onSuccess: ({ result, pick, mode }) => {
      showToast(buildMatchToastMessage(mode, result, pick.team1, pick.team2, pick.balanceText), "success");
      reloadQueue(queryClient, queueId);
    },
    onError: (error) => {
      showToast(toUserMessage(error, "Failed to create match"), "error");
    },
  });
}

// Custom match / rematch (owner, 2026-10-22): the organizer's own teams, saved
// with the same create_match (free court, else Up Next; game rate as usual).
// Reads fresh data first so a player who just got busy gets a clear message,
// and retries once if another device changed the queue in between.
export function useCustomMatch(queueId: string) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: async (teams: CustomTeams) => {
      for (let attempt = 0; ; attempt += 1) {
        const snapshot = await getMatchmakingSnapshot(queueId);
        const byId = new Map(snapshot.players.map((player) => [player.id, player]));
        const pick = (ids: number[]) =>
          ids.map((id) => {
            const player = byId.get(id);
            if (!player) throw { code: "P0001", message: "A picked player is no longer in the queue." };
            if (!isPickable(player)) {
              throw { code: "P0001", message: `${player.name} is no longer free (on a court, in Up Next or on a break).` };
            }
            return player;
          });
        const team1 = pick(teams.team1);
        const team2 = pick(teams.team2);
        const balanceText = buildBalanceText(team1, team2);

        try {
          const result = await createMatch({
            queueId,
            expectedVersion: snapshot.queue.version,
            team1: teams.team1,
            team2: teams.team2,
            balanceText,
            explanation: CUSTOM_MATCH_EXPLANATION,
          });
          return { result, team1, team2, balanceText, mode: snapshot.queue.game_mode };
        } catch (error) {
          const isConflict = typeof error === "object" && error !== null && "message" in error && error.message === VERSION_CONFLICT;
          if (!isConflict || attempt >= 1) throw error;
        }
      }
    },
    onSuccess: ({ result, team1, team2, balanceText, mode }) => {
      showToast(buildMatchToastMessage(mode, result, team1, team2, balanceText), "success");
      reloadQueue(queryClient, queueId);
    },
    onError: (error) => {
      showToast(toUserMessage(error, "Failed to create the match"), "error");
      reloadQueue(queryClient, queueId);
    },
  });
}

interface AutoMade {
  result: CreateMatchResult;
  team1: EnginePlayer[];
  team2: EnginePlayer[];
  balanceText: string;
}

// Auto-start (owner's addition, 2026-10-21): fill every free court with a new
// match, then keep ONE match ready in Up Next (owner chose "always 1"; more
// would lock players in early and the picker would have fewer to choose from).
// Same picker and rules as "Start Next Match". Each round reads a fresh
// snapshot, and create_match refuses a stale one (version check). It stops
// when Up Next already has a match (Finish Game starts it on the court), when
// it has just queued one, or when the picker can't make a match. The reason is
// returned only when a court sits free; not being able to queue ahead is normal.
async function fillFreeCourts(queueId: string) {
  const made: AutoMade[] = [];
  let mode: "singles" | "doubles" = "doubles";
  // At most 6 courts + 1 Up Next match.
  for (let round = 0; round < 7; round += 1) {
    for (let attempt = 0; ; attempt += 1) {
      const snapshot = await getMatchmakingSnapshot(queueId);
      mode = snapshot.queue.game_mode;
      const freeCourts = snapshot.queue.court_count - snapshot.startedCount;
      if (snapshot.queuedCount > 0) return { made, mode, stopReason: null };

      const pick = pickMatch({
        mode,
        players: snapshot.players.map(toEnginePlayer),
        currentMatchNo: snapshot.queue.match_no,
        hasPendingMatches: false,
        memory: snapshot.memory,
        rng: Math.random,
      });
      if (!pick.ok) return { made, mode, stopReason: freeCourts > 0 ? pick.message : null };

      try {
        const result = await createMatch({
          queueId,
          expectedVersion: snapshot.queue.version,
          team1: pick.team1.map((player) => player.id),
          team2: pick.team2.map((player) => player.id),
          balanceText: pick.balanceText,
          explanation: pick.explanation,
        });
        made.push({ result, team1: pick.team1, team2: pick.team2, balanceText: pick.balanceText });
        // All courts were busy, so this one went to Up Next: done.
        if (result.status === "queued") return { made, mode, stopReason: null };
        break;
      } catch (error) {
        const isConflict = typeof error === "object" && error !== null && "message" in error && error.message === VERSION_CONFLICT;
        if (!isConflict) throw error;
        // The queue changed while picking (usually this same screen: another
        // court finished, a QR check-in...). Read again and pick again, quietly.
        if (attempt >= AUTO_START_ATTEMPTS - 1) throw { code: "P0001", message: AUTO_START_GAVE_UP };
      }
    }
  }
  return { made, mode, stopReason: null };
}

const AUTO_START_ATTEMPTS = 3;
const AUTO_START_GAVE_UP = "Auto-start: the courts changed while picking. Tap Start Next Match if a court is free.";

// run(): only one Auto-start at a time on this screen. Two running at once
// (e.g. two courts finished quickly) made each other's picks stale and showed
// "changed on another device". A run asked for while one is busy happens
// right after it, once, with fresh data.
export function useAutoFillCourts(queueId: string) {
  const mutation = useAutoFillMutation(queueId);
  const running = useRef(false);
  const runAgain = useRef(false);

  const run = async () => {
    if (running.current) {
      runAgain.current = true;
      return;
    }
    running.current = true;
    try {
      do {
        runAgain.current = false;
        // Errors are shown by the mutation's onError.
        await mutation.mutateAsync().catch(() => undefined);
      } while (runAgain.current);
    } finally {
      running.current = false;
    }
  };

  return { run, isPending: mutation.isPending };
}

function useAutoFillMutation(queueId: string) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: () => fillFreeCourts(queueId),
    onSuccess: ({ made, mode, stopReason }) => {
      if (made.length === 1) {
        const [match] = made;
        showToast(`Auto-start\n${buildMatchToastMessage(mode, match.result, match.team1, match.team2, match.balanceText)}`, "success");
      } else if (made.length > 1) {
        const started = made.filter((match) => match.result.status === "assigned");
        const courts = started.map((match) => `Court ${match.result.courtNo}`).join(", ");
        const queued = made.length > started.length ? " + 1 ready in Up Next" : "";
        showToast(`Auto-start: started ${started.length} ${started.length === 1 ? "match" : "matches"} (${courts})${queued}`, "success");
      } else if (stopReason) {
        // A court is free but no match could be made (e.g. not enough ready players).
        showToast(`Auto-start: a court is free, but ${stopReason.charAt(0).toLowerCase()}${stopReason.slice(1)}`, "info");
      }
      if (made.length > 0) reloadQueue(queryClient, queueId);
    },
    onError: (error) => {
      showToast(toUserMessage(error, "Auto-start could not start a match"), "error");
      reloadQueue(queryClient, queueId);
    },
  });
}

// "Rematch" on a court: the same teams play again on that court right away.
export function useRematchCourt(queueId: string) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: ({ courtNo, matchId, winnerTeam = null }: { courtNo: number; matchId: string; winnerTeam?: WinnerTeam }) =>
      rematchCourt(queueId, courtNo, matchId, winnerTeam),
    onSuccess: ({ courtNo, matchNo }) => {
      showToast(`Rematch on Court ${courtNo}\nSame teams again (match #${matchNo})`, "success");
      reloadQueue(queryClient, queueId);
    },
    onError: (error) => {
      showToast(toUserMessage(error, "Failed to start the rematch"), "error");
      reloadQueue(queryClient, queueId);
    },
  });
}

// "Finish Game" on a court. Shows the old API message as the toast.
export function useFinishGame(queueId: string) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  // Takes the finished match off its court on screen right away, so it can't
  // be finished twice while the reload is still on its way (slow connection).
  const dropFromCourts = (matchId: string) =>
    queryClient.setQueryData<MatchWithPlayers[]>(matchKeys.active(queueId), (matches) =>
      matches?.filter((match) => match.id !== matchId),
    );

  return useMutation({
    // winnerLabel: the winners' names for the toast ("Ana & Ben won").
    mutationFn: ({ courtNo, matchId, winnerTeam = null }: { courtNo: number; matchId: string; winnerTeam?: WinnerTeam; winnerLabel?: string }) =>
      finishGame(queueId, courtNo, matchId, winnerTeam),
    onSuccess: (message, { matchId, winnerLabel }) => {
      dropFromCourts(matchId);
      showToast(winnerLabel ? `${winnerLabel} won
${message}` : message, "success");
      reloadQueue(queryClient, queueId);
    },
    onError: (error, { matchId }) => {
      // "Court is not occupied" / "This court already changed": the match shown
      // is no longer on that court, so stop showing it there.
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P0001") dropFromCourts(matchId);
      showToast(toUserMessage(error, "Failed to finish game"), "error");
      // The court may have changed under us: show the latest state.
      reloadQueue(queryClient, queueId);
    },
  });
}

export function useResetMatchmaking(queueId: string) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: (includePlayersOnBreak: boolean) => resetMatchmaking(queueId, includePlayersOnBreak),
    onSuccess: (message) => {
      showToast(message, "success");
      reloadQueue(queryClient, queueId);
    },
    onError: (error) => {
      showToast(toUserMessage(error, "Failed to reset matchmaking"), "error");
    },
  });
}

export function useCancelQueuedMatch(queueId: string) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: (matchId: string) => cancelQueuedMatch(queueId, matchId),
    onSuccess: () => {
      showToast("Queued match cancelled", "success");
      reloadQueue(queryClient, queueId);
    },
    onError: (error) => {
      showToast(toUserMessage(error, "Failed to cancel queued match"), "error");
    },
  });
}
