import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { emptyPairMemory } from "@/features/matchmaking/engine";
import { QueuePage } from "@/pages/queue-page";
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
  type MatchWithPlayers,
} from "@/services/matches";
import { listPlayers, type Player } from "@/services/players";
import { getQueue, updateQueueSettings, type Queue } from "@/services/queues";
import { renderApp } from "@/test/render-app";

// Never talk to the real Supabase in tests.
vi.mock("@/services/queues", () => ({ getQueue: vi.fn(), listQueues: vi.fn(async () => []), updateQueueSettings: vi.fn() }));
vi.mock("@/services/auth", () => ({ signOut: vi.fn() }));
vi.mock("@/services/players", () => ({
  listPlayers: vi.fn(),
}));
vi.mock("@/services/billing", () => ({ listLedger: vi.fn(async () => []), listBillingPlayers: vi.fn(async () => []) }));
vi.mock("@/services/matches", () => ({
  listActiveMatches: vi.fn(),
  listMatchHistory: vi.fn(),
  getMatchmakingSnapshot: vi.fn(),
  createMatch: vi.fn(),
  cancelQueuedMatch: vi.fn(),
  finishGame: vi.fn(),
  rematchCourt: vi.fn(),
  resetMatchmaking: vi.fn(),
  setMatchWinner: vi.fn(),
  listMatchResults: vi.fn(),
}));

const queue: Queue = {
  id: "q1",
  owner_id: "u1",
  status: "live",
  starts_at: null,
  name: "Saturday Session",
  game_mode: "doubles",
  court_fee: 0,
  game_rate: 20,
  court_count: 2,
  match_no: 0,
  version: 7,
  created_at: "2026-10-22T00:00:00Z",
  updated_at: "2026-10-22T00:00:00Z",
};

function makePlayer(id: number, name: string): Player {
  return {
    id,
    queue_id: "q1",
    name,
    skill: "intermediate",
    games_played: 0,
    queue_position: id - 1,
    is_playing: false,
    is_waiting_match: false,
    is_paused: false,
    rest_games_needed: 0,
    last_match_no: 0,
    leave_code_hash: null,
    court_fee_pending: false,
    created_at: "2026-10-22T00:00:00Z",
    removed_at: null,
  };
}

const players = [makePlayer(1, "Ana"), makePlayer(2, "Ben"), makePlayer(3, "Cy"), makePlayer(4, "Di")];

const queuedMatch: MatchWithPlayers = {
  id: "m9",
  queue_id: "q1",
  match_no: null,
  status: "queued",
  queue_order: 1,
  court_no: null,
  balance_text: "Perfectly balanced!",
  explanation: "",
  queue_length: 1,
  cancel_reason: null,
  resume_existing: false,
  created_at: "2026-10-22T00:00:00Z",
  started_at: null,
  completed_at: null,
  winner_team: null,
  match_players: ["Eve", "Fay", "Gus", "Hal"].map((name, index) => ({
    match_id: "m9",
    queue_id: "q1",
    player_id: 10 + index,
    team: index < 2 ? 1 : 2,
    slot: (index % 2) + 1,
    player_name: name,
    player_skill: "beginner" as const,
  })),
};

const routes = [{ path: "/queue/:queueId", element: <QueuePage /> }];
const conflict = { code: "P0001", message: "This queue was changed on another device. Please try again." };

describe("starting and queueing matches", () => {
  // Block body: a function returned from beforeEach would run as cleanup.
  beforeEach(() => {
    vi.mocked(getQueue).mockReset().mockResolvedValue(queue);
    vi.mocked(listPlayers).mockReset().mockResolvedValue(players);
    vi.mocked(listActiveMatches).mockReset().mockResolvedValue([]);
    vi.mocked(getMatchmakingSnapshot)
      .mockReset()
      .mockResolvedValue({ queue, players, memory: emptyPairMemory(), queuedCount: 0, startedCount: 0 });
    vi.mocked(createMatch).mockReset();
    vi.mocked(cancelQueuedMatch).mockReset();
    vi.mocked(finishGame).mockReset();
    vi.mocked(resetMatchmaking).mockReset();
    vi.mocked(listMatchHistory).mockReset().mockResolvedValue({ entries: [], total: 0 });
  });

  it("shows the Match Log with status, court and cancel reason", async () => {
    const finished: MatchWithPlayers = {
      ...queuedMatch,
      id: "h1",
      status: "completed",
      queue_order: null,
      court_no: 1,
      match_no: 3,
      started_at: "2026-10-22T10:00:00Z",
      completed_at: "2026-10-22T10:20:00Z",
    };
    const cancelled: MatchWithPlayers = {
      ...queuedMatch,
      id: "h2",
      status: "cancelled",
      queue_order: null,
      queue_length: 2,
      cancel_reason: "Queued match cancelled by operator",
    };
    vi.mocked(listMatchHistory).mockResolvedValue({ entries: [finished, cancelled], total: 15 });
    renderApp(routes, "/queue/q1");

    fireEvent.click(await screen.findByRole("button", { name: "Match Log (15)" }));
    const log = screen.getByRole("list", { name: "Recent results" });
    expect(within(log).getByText("Court 1")).toBeInTheDocument();
    expect(within(log).getByText("Cancelled")).toBeInTheDocument();
    expect(within(log).getByText("Coming up #2")).toBeInTheDocument();
    expect(within(log).getByText("Queued match cancelled by operator")).toBeInTheDocument();
    expect(within(log).getAllByText("Eve + Fay")).toHaveLength(2);
    expect(within(log).getAllByText("Gus + Hal")).toHaveLength(2);
    // Only the finished match has a result, and nobody is marked as the winner.
    expect(within(log).getAllByText("No result")).toHaveLength(1);
    expect(within(log).queryByText("Won!")).not.toBeInTheDocument();
  });

  it("finishes the game on a court and shows the result", async () => {
    const running: MatchWithPlayers = {
      ...queuedMatch,
      id: "m1",
      status: "started",
      queue_order: null,
      court_no: 2,
      match_no: 4,
      // Playing for 5 minutes: the winner buttons are unlocked.
      started_at: new Date(Date.now() - 5 * 60_000).toISOString(),
    };
    vi.mocked(listActiveMatches).mockResolvedValue([running]);
    vi.mocked(finishGame).mockResolvedValue("Court is now available");
    renderApp(routes, "/queue/q1");

    // One tap: finish + who won (owner, 2026-10-30). "Won" sits under its team; its name says who.
    expect(await screen.findByRole("button", { name: "Gus + Hal won (Team 2): finish Court 2" })).toHaveTextContent("Won");
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Gus + Hal won (Team 2): finish Court 2" }));
    });

    expect(finishGame).toHaveBeenCalledWith("q1", 2, "m1", 2);
    expect(await screen.findByText("Gus + Hal won")).toBeInTheDocument();
    expect(screen.getByText("Court is now available")).toBeInTheDocument();
  });

  it("keeps the winner buttons locked for the first minute of a game", async () => {
    vi.mocked(listActiveMatches).mockResolvedValue([
      { ...queuedMatch, id: "m1", status: "started", queue_order: null, court_no: 2, match_no: 4, started_at: new Date().toISOString() },
    ]);
    renderApp(routes, "/queue/q1");

    expect(await screen.findByRole("button", { name: "Gus + Hal won (Team 2): finish Court 2" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Eve + Fay won (Team 1): finish Court 2" })).toBeDisabled();
    expect(screen.getByText("Winner buttons unlock at 1:00")).toBeInTheDocument();
    // "No result" still works right away.
    expect(screen.getByRole("button", { name: "Finish Court 2 without a result" })).toBeEnabled();
  });

  it("can finish a game without a result", async () => {
    vi.mocked(listActiveMatches).mockResolvedValue([
      { ...queuedMatch, id: "m1", status: "started", queue_order: null, court_no: 2, match_no: 4, started_at: new Date().toISOString() },
    ]);
    vi.mocked(finishGame).mockResolvedValue("Court is now available");
    renderApp(routes, "/queue/q1");

    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Finish Court 2 without a result" }));
    });
    expect(finishGame).toHaveBeenCalledWith("q1", 2, "m1", null);
  });

  it("changes the result of a finished match in the Match Log", async () => {
    vi.mocked(setMatchWinner).mockResolvedValue();
    vi.mocked(listMatchHistory).mockResolvedValue({
      entries: [{ ...queuedMatch, id: "h1", status: "completed", queue_order: null, court_no: 1, match_no: 3, winner_team: 1 }],
      total: 1,
    });
    renderApp(routes, "/queue/q1");

    fireEvent.click(await screen.findByRole("button", { name: "Match Log (1)" }));
    expect(screen.getByText("Won!").parentElement).toHaveTextContent("Eve + Fay Won!");
    fireEvent.click(screen.getByRole("button", { name: "Change result of Eve + Fay vs Gus + Hal" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Gus + Hal won" }));
    });
    expect(setMatchWinner).toHaveBeenCalledWith("q1", "h1", 2);
    expect(await screen.findByText("Result saved: Team 2 won")).toBeInTheDocument();
  });

  it("shows the leaderboard from the recorded results", async () => {
    vi.mocked(listMatchResults).mockResolvedValue([
      { ...queuedMatch, id: "r1", status: "completed", queue_order: null, court_no: 1, match_no: 1, winner_team: 2 },
    ]);
    renderApp(routes, "/queue/q1");

    fireEvent.click(await screen.findByRole("button", { name: "Leaderboard" }));
    const dialog = screen.getByRole("dialog", { name: "Most wins" });
    const rows = await within(dialog).findAllByRole("row");
    // Header + Gus and Hal (1-0) first, then Eve and Fay (0-1).
    expect(rows.slice(1).map((row) => row.textContent)).toEqual(["1Gus11-0—", "1Hal11-0—", "3Eve00-1—", "3Fay00-1—"]);
  });

  it("takes a match off its court at once, even when the reload is slow", async () => {
    const running: MatchWithPlayers = {
      ...queuedMatch,
      id: "m1",
      status: "started",
      queue_order: null,
      court_no: 2,
      match_no: 4,
      started_at: new Date().toISOString(),
    };
    // First load shows the match; the reload after Finish never arrives.
    vi.mocked(listActiveMatches).mockResolvedValueOnce([running]).mockReturnValue(new Promise(() => {}));
    vi.mocked(finishGame).mockRejectedValue({ code: "P0001", message: "Court is not occupied" });
    renderApp(routes, "/queue/q1");

    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: /without a result/ }));
    });

    expect(await screen.findByText("Court is not occupied")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /without a result/ })).not.toBeInTheDocument();
  });

  it("resets matchmaking, optionally including players on break", async () => {
    vi.mocked(resetMatchmaking).mockResolvedValue("Matchmaking reset; courts cleared, queue returned, and history preserved");
    renderApp(routes, "/queue/q1");

    // Reset lives in the ⋯ menu, away from the everyday buttons.
    fireEvent.click(await screen.findByRole("button", { name: "More: open shortcuts" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset Matchmaking" }));
    const dialog = screen.getByRole("alertdialog", { name: "Reset matchmaking?" });
    fireEvent.click(within(dialog).getByLabelText(/Include players on break/));
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Reset Matchmaking" }));
    });

    expect(resetMatchmaking).toHaveBeenCalledWith("q1", true);
    expect(await screen.findByText(/Matchmaking reset; courts cleared/)).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("picks 4 players and starts them on a court", async () => {
    vi.mocked(createMatch).mockResolvedValue({ status: "assigned", courtNo: 1, matchNo: 1, queueLength: 0 });
    renderApp(routes, "/queue/q1");

    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Start Next Match" }));
    });

    expect(createMatch).toHaveBeenCalledTimes(1);
    const call = vi.mocked(createMatch).mock.calls[0][0];
    expect(call.expectedVersion).toBe(7);
    expect([...call.team1, ...call.team2].sort()).toEqual([1, 2, 3, 4]);
    expect(await screen.findByText("Game Created!")).toBeInTheDocument();
    // "Court 1" is in the toast and on the court card.
    expect(screen.getAllByText("Court 1").length).toBeGreaterThanOrEqual(2);
  });

  it("re-reads and tries once more when another device changed the queue", async () => {
    vi.mocked(createMatch)
      .mockRejectedValueOnce(conflict)
      .mockResolvedValueOnce({ status: "queued", courtNo: null, matchNo: null, queueLength: 1 });
    renderApp(routes, "/queue/q1");

    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Start Next Match" }));
    });

    expect(getMatchmakingSnapshot).toHaveBeenCalledTimes(2);
    expect(createMatch).toHaveBeenCalledTimes(2);
    expect(await screen.findByText("Match queued (#1)")).toBeInTheDocument();
  });

  it("gives up after a second conflict with a readable message", async () => {
    vi.mocked(createMatch).mockRejectedValue(conflict);
    renderApp(routes, "/queue/q1");

    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Start Next Match" }));
    });

    expect(createMatch).toHaveBeenCalledTimes(2);
    expect(await screen.findByText(conflict.message)).toBeInTheDocument();
  });

  it("opens all waiting matches when more than one waits", async () => {
    vi.mocked(listActiveMatches).mockResolvedValue([queuedMatch, { ...queuedMatch, id: "m10", queue_order: 2 }]);
    renderApp(routes, "/queue/q1");

    const upNext = await screen.findByRole("region", { name: "Up Next" });
    expect(within(upNext).getByText("2 matches")).toBeInTheDocument();
    fireEvent.click(within(upNext).getByRole("button", { name: "View all" }));
    const dialog = screen.getByRole("dialog", { name: "Up next" });
    expect(within(dialog).getByRole("button", { name: "Remove queued match 2" })).toBeInTheDocument();
  });

  it("can cancel the rematch question", async () => {
    vi.mocked(listActiveMatches).mockResolvedValue([
      { ...queuedMatch, id: "m1", status: "started", queue_order: null, court_no: 1, match_no: 4, started_at: new Date().toISOString() },
    ]);
    renderApp(routes, "/queue/q1");

    fireEvent.click(await screen.findByRole("button", { name: /^Rematch on Court 1: finish/ }));
    expect(screen.getByText("Who won this round?")).toBeInTheDocument();
    // The first-minute lock is only for finishing, not for this question.
    expect(screen.getByRole("button", { name: "Eve + Fay won (Team 1): rematch on Court 1" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel rematch on Court 1" }));
    expect(screen.queryByText("Who won this round?")).not.toBeInTheDocument();
    expect(rematchCourt).not.toHaveBeenCalled();
  });

  it("shows Up Next and cancels a queued match after confirming", async () => {
    vi.mocked(listActiveMatches).mockResolvedValue([queuedMatch]);
    vi.mocked(cancelQueuedMatch).mockResolvedValue();
    renderApp(routes, "/queue/q1");

    const upNext = await screen.findByRole("region", { name: "Up Next" });
    expect(within(upNext).getByText("Eve + Fay")).toBeInTheDocument();

    // Only one match waits: nothing more to view.
    expect(within(upNext).queryByRole("button", { name: "View all" })).not.toBeInTheDocument();
    fireEvent.click(within(upNext).getByRole("button", { name: "Remove queued match 1" }));
    expect(screen.getByText("This queued match will be removed from the upcoming matches list.")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Cancel Match" }));
    });

    expect(cancelQueuedMatch).toHaveBeenCalledWith("q1", "m9");
    expect(await screen.findByText("Queued match cancelled")).toBeInTheDocument();
  });
});

describe("auto-start", () => {
  const running: MatchWithPlayers = {
    ...queuedMatch,
    id: "m1",
    status: "started",
    queue_order: null,
    court_no: 2,
    match_no: 4,
    started_at: new Date().toISOString(),
  };
  const snapshot = (startedCount: number, queuedCount = 0) => ({
    queue,
    players,
    memory: emptyPairMemory(),
    queuedCount,
    startedCount,
  });

  beforeEach(() => {
    window.localStorage.clear();
    vi.mocked(getQueue).mockReset().mockResolvedValue(queue);
    vi.mocked(listPlayers).mockReset().mockResolvedValue(players);
    vi.mocked(listActiveMatches).mockReset().mockResolvedValue([]);
    vi.mocked(getMatchmakingSnapshot).mockReset();
    // Unless a test says otherwise, a new match goes to Up Next (all courts busy).
    vi.mocked(createMatch).mockReset().mockResolvedValue({ status: "queued", courtNo: null, matchNo: null, queueLength: 1 });
    vi.mocked(finishGame).mockReset().mockResolvedValue("Court is now available");
    vi.mocked(listMatchHistory).mockReset().mockResolvedValue({ entries: [], total: 0 });
  });

  it("is off by default and Finish Game then starts nothing", async () => {
    vi.mocked(listActiveMatches).mockResolvedValue([running]);
    renderApp(routes, "/queue/q1");

    expect(await screen.findByRole("switch", { name: "Auto-start" })).toHaveAttribute("aria-checked", "false");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /without a result/ }));
    });

    expect(finishGame).toHaveBeenCalledWith("q1", 2, "m1", null);
    expect(getMatchmakingSnapshot).not.toHaveBeenCalled();
    expect(createMatch).not.toHaveBeenCalled();
  });

  it("switching it on fills the free courts, readies 1 Up Next match, and is remembered", async () => {
    // 2 courts, none in use: 2 matches start, then a third goes to Up Next.
    vi.mocked(getMatchmakingSnapshot).mockResolvedValueOnce(snapshot(0)).mockResolvedValueOnce(snapshot(1)).mockResolvedValue(snapshot(2));
    vi.mocked(createMatch)
      .mockResolvedValueOnce({ status: "assigned", courtNo: 1, matchNo: 1, queueLength: 0 })
      .mockResolvedValueOnce({ status: "assigned", courtNo: 2, matchNo: 2, queueLength: 0 });
    renderApp(routes, "/queue/q1");

    await act(async () => {
      fireEvent.click(await screen.findByRole("switch", { name: "Auto-start" }));
    });

    expect(screen.getByRole("switch", { name: "Auto-start" })).toHaveAttribute("aria-checked", "true");
    expect(window.localStorage.getItem("qminton:auto-start:q1")).toBe("on");
    expect(createMatch).toHaveBeenCalledTimes(3);
    expect(await screen.findByText("Auto-start: started 2 matches (Court 1, Court 2) + 1 ready in Up Next")).toBeInTheDocument();
  });

  it("starts a new match after Finish Game when it is on, then readies the next one", async () => {
    window.localStorage.setItem("qminton:auto-start:q1", "on");
    vi.mocked(listActiveMatches).mockResolvedValue([running]);
    vi.mocked(getMatchmakingSnapshot).mockResolvedValueOnce(snapshot(1)).mockResolvedValue(snapshot(2));
    vi.mocked(createMatch).mockResolvedValueOnce({ status: "assigned", courtNo: 2, matchNo: 5, queueLength: 0 });
    renderApp(routes, "/queue/q1");

    expect(await screen.findByRole("switch", { name: "Auto-start" })).toHaveAttribute("aria-checked", "true");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /without a result/ }));
    });

    expect(finishGame).toHaveBeenCalledWith("q1", 2, "m1", null);
    expect(createMatch).toHaveBeenCalledTimes(2);
    expect(vi.mocked(createMatch).mock.calls[0][0].expectedVersion).toBe(7);
    expect(await screen.findByText("Auto-start: started 1 match (Court 2) + 1 ready in Up Next")).toBeInTheDocument();
  });

  it("tries again quietly when the queue changed while picking (owner's screenshot, 2026-10-30)", async () => {
    window.localStorage.setItem("qminton:auto-start:q1", "on");
    vi.mocked(listActiveMatches).mockResolvedValue([running]);
    vi.mocked(getMatchmakingSnapshot)
      .mockResolvedValueOnce(snapshot(1))
      .mockResolvedValueOnce(snapshot(1))
      .mockResolvedValueOnce(snapshot(1))
      .mockResolvedValue(snapshot(2));
    vi.mocked(createMatch)
      .mockRejectedValueOnce(conflict)
      .mockRejectedValueOnce(conflict)
      .mockResolvedValueOnce({ status: "assigned", courtNo: 2, matchNo: 5, queueLength: 0 });
    renderApp(routes, "/queue/q1");

    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: /without a result/ }));
    });

    expect(createMatch).toHaveBeenCalledTimes(4);
    expect(await screen.findByText("Auto-start: started 1 match (Court 2) + 1 ready in Up Next")).toBeInTheDocument();
    expect(screen.queryByText(/another device/)).not.toBeInTheDocument();
  });

  it("after 3 tries says what to do, not 'another device'", async () => {
    window.localStorage.setItem("qminton:auto-start:q1", "on");
    vi.mocked(listActiveMatches).mockResolvedValue([running]);
    vi.mocked(getMatchmakingSnapshot).mockResolvedValue(snapshot(1));
    vi.mocked(createMatch).mockRejectedValue(conflict);
    renderApp(routes, "/queue/q1");

    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: /without a result/ }));
    });

    expect(createMatch).toHaveBeenCalledTimes(3);
    expect(
      await screen.findByText("Auto-start: the courts changed while picking. Tap Start Next Match if a court is free."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/another device/)).not.toBeInTheDocument();
  });

  it("runs one Auto-start at a time; a second request runs right after the first", async () => {
    let releaseFirst: (value: ReturnType<typeof snapshot>) => void = () => {};
    vi.mocked(getMatchmakingSnapshot)
      .mockReturnValueOnce(new Promise((resolve) => (releaseFirst = resolve)))
      .mockResolvedValue(snapshot(2, 1));
    vi.mocked(updateQueueSettings).mockReset().mockResolvedValue(queue);
    renderApp(routes, "/queue/q1");

    // Switching it on starts a run (waiting on its first read)...
    await act(async () => {
      fireEvent.click(await screen.findByRole("switch", { name: "Auto-start" }));
    });
    // ...and adding a court asks for another while it is still busy.
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Increase court count" }));
    });
    expect(getMatchmakingSnapshot).toHaveBeenCalledTimes(1);

    await act(async () => {
      releaseFirst(snapshot(2, 1));
    });
    // The second run happened after the first finished.
    expect(getMatchmakingSnapshot).toHaveBeenCalledTimes(2);
  });

  it("fills a newly added court when it is on", async () => {
    window.localStorage.setItem("qminton:auto-start:q1", "on");
    vi.mocked(listActiveMatches).mockResolvedValue([running]);
    // After adding a 3rd court: 2 of 3 busy -> one new match, then all 3 busy -> 1 to Up Next.
    vi.mocked(getMatchmakingSnapshot)
      .mockResolvedValueOnce({ ...snapshot(2), queue: { ...queue, court_count: 3 } })
      .mockResolvedValue({ ...snapshot(3), queue: { ...queue, court_count: 3 } });
    vi.mocked(updateQueueSettings).mockReset().mockResolvedValue({ ...queue, court_count: 3 });
    vi.mocked(createMatch).mockResolvedValueOnce({ status: "assigned", courtNo: 3, matchNo: 5, queueLength: 0 });
    renderApp(routes, "/queue/q1");

    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Increase court count" }));
    });

    expect(updateQueueSettings).toHaveBeenCalledWith("q1", { courtCount: 3 });
    expect(createMatch).toHaveBeenCalledTimes(2);
    expect(await screen.findByText("Auto-start: started 1 match (Court 3) + 1 ready in Up Next")).toBeInTheDocument();
  });

  it("readies a new Up Next match when the waiting one took the finished court", async () => {
    window.localStorage.setItem("qminton:auto-start:q1", "on");
    vi.mocked(listActiveMatches).mockResolvedValue([running]);
    vi.mocked(finishGame).mockResolvedValue("Court finished; next queued match started");
    // Both courts busy again, Up Next now empty.
    vi.mocked(getMatchmakingSnapshot).mockResolvedValue(snapshot(2));
    renderApp(routes, "/queue/q1");

    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: /without a result/ }));
    });

    expect(createMatch).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Match queued (#1)")).toBeInTheDocument();
  });

  it("stays quiet when courts are full and no Up Next match can be made", async () => {
    window.localStorage.setItem("qminton:auto-start:q1", "on");
    vi.mocked(listActiveMatches).mockResolvedValue([running]);
    vi.mocked(getMatchmakingSnapshot).mockResolvedValue({ ...snapshot(2), players: players.slice(0, 3) });
    renderApp(routes, "/queue/q1");

    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: /without a result/ }));
    });

    expect(createMatch).not.toHaveBeenCalled();
    expect(screen.queryByText(/^Auto-start:/)).not.toBeInTheDocument();
  });

  it("leaves the court to Up Next when matches are waiting", async () => {
    window.localStorage.setItem("qminton:auto-start:q1", "on");
    vi.mocked(listActiveMatches).mockResolvedValue([running]);
    vi.mocked(getMatchmakingSnapshot).mockResolvedValue(snapshot(1, 1));
    renderApp(routes, "/queue/q1");

    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: /without a result/ }));
    });

    expect(getMatchmakingSnapshot).toHaveBeenCalledTimes(1);
    expect(createMatch).not.toHaveBeenCalled();
  });

  it("says why when a court is free but no match can be made", async () => {
    vi.mocked(getMatchmakingSnapshot).mockResolvedValue({ ...snapshot(0), players: players.slice(0, 3) });
    renderApp(routes, "/queue/q1");

    await act(async () => {
      fireEvent.click(await screen.findByRole("switch", { name: "Auto-start" }));
    });

    expect(createMatch).not.toHaveBeenCalled();
    expect(await screen.findByText(/^Auto-start: a court is free, but /)).toBeInTheDocument();
  });
});

describe("custom match and rematch (owner, 2026-10-22)", () => {
  // The four free players Ana, Ben, Cy, Di as a match (team 1 = Ana + Ben).
  const sameFour = (overrides: Partial<MatchWithPlayers>): MatchWithPlayers => ({
    ...queuedMatch,
    ...overrides,
    match_players: players.map((player, index) => ({
      match_id: overrides.id ?? "m1",
      queue_id: "q1",
      player_id: player.id,
      team: index < 2 ? 1 : 2,
      slot: (index % 2) + 1,
      player_name: player.name,
      player_skill: "intermediate" as const,
    })),
  });

  beforeEach(() => {
    vi.mocked(getQueue).mockReset().mockResolvedValue(queue);
    vi.mocked(listPlayers).mockReset().mockResolvedValue(players);
    vi.mocked(listActiveMatches).mockReset().mockResolvedValue([]);
    vi.mocked(getMatchmakingSnapshot)
      .mockReset()
      .mockResolvedValue({ queue, players, memory: emptyPairMemory(), queuedCount: 0, startedCount: 0 });
    vi.mocked(createMatch).mockReset().mockResolvedValue({ status: "assigned", courtNo: 1, matchNo: 5, queueLength: 0 });
    vi.mocked(finishGame).mockReset();
    vi.mocked(listMatchHistory).mockReset().mockResolvedValue({ entries: [], total: 0 });
  });

  it("the organizer picks the teams: Team 1 first, then Team 2", async () => {
    renderApp(routes, "/queue/q1");

    fireEvent.click(await screen.findByRole("button", { name: "Custom" }));
    const dialog = screen.getByRole("dialog", { name: "Custom match" });
    const start = within(dialog).getByRole("button", { name: "Start match" });
    expect(start).toBeDisabled();
    // Ana + Cy against Ben + Di.
    // The "1" / "2" button next to each player says which team.
    for (const [name, team] of [["Ana", 1], ["Ben", 2], ["Cy", 1], ["Di", 2]] as const) {
      fireEvent.click(within(dialog).getByRole("button", { name: `Put ${name} in Team ${team}` }));
    }
    expect(within(within(dialog).getByRole("region", { name: "Team 1" })).getByText("Cy")).toBeInTheDocument();
    // Team 1 is full: nobody else can be put in it; tapping "1" on Cy again takes Cy out.
    expect(within(dialog).queryByRole("button", { name: "Put Di in Team 1" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Take Cy out of Team 1" })).toHaveAttribute("aria-pressed", "true");
    expect(within(dialog).getByText("Perfectly balanced!")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(start);
    });

    expect(createMatch).toHaveBeenCalledWith({
      queueId: "q1",
      expectedVersion: 7,
      team1: [1, 3],
      team2: [2, 4],
      balanceText: "Perfectly balanced!",
      explanation: "Custom match picked by the organizer.",
    });
    expect(screen.queryByRole("dialog", { name: "Custom match" })).not.toBeInTheDocument();
  });

  it("says who is no longer free instead of saving", async () => {
    vi.mocked(getMatchmakingSnapshot).mockResolvedValue({
      queue,
      players: players.map((player) => (player.name === "Di" ? { ...player, is_playing: true } : player)),
      memory: emptyPairMemory(),
      queuedCount: 0,
      startedCount: 1,
    });
    renderApp(routes, "/queue/q1");

    fireEvent.click(await screen.findByRole("button", { name: "Custom" }));
    const dialog = screen.getByRole("dialog", { name: "Custom match" });
    for (const [name, team] of [["Ana", 1], ["Ben", 1], ["Cy", 2], ["Di", 2]] as const) {
      fireEvent.click(within(dialog).getByRole("button", { name: `Put ${name} in Team ${team}` }));
    }
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Start match" }));
    });

    expect(createMatch).not.toHaveBeenCalled();
    expect(await screen.findByText(/Di is no longer free/)).toBeInTheDocument();
    // The dialog stays open to pick someone else.
    expect(screen.getByRole("dialog", { name: "Custom match" })).toBeInTheDocument();
  });

  it("Rematch keeps the same teams on the same court right away (one step, Up Next waits)", async () => {
    vi.mocked(listActiveMatches).mockResolvedValue([
      sameFour({ id: "m1", status: "started", queue_order: null, court_no: 1, match_no: 4, started_at: new Date().toISOString() }),
    ]);
    vi.mocked(rematchCourt).mockResolvedValue({ courtNo: 1, matchNo: 5 });
    renderApp(routes, "/queue/q1");

    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: /^Rematch on Court 1/ }));
    });
    // First: who won the round that just ended.
    expect(screen.getByText("Who won this round?")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /\(Team 1\): rematch on Court 1/ }));
    });

    expect(rematchCourt).toHaveBeenCalledWith("q1", 1, "m1", 1);
    // Not "finish, then a new match" (that would give the court to Up Next first).
    expect(finishGame).not.toHaveBeenCalled();
    expect(createMatch).not.toHaveBeenCalled();
    expect(await screen.findByText(/Rematch on Court 1/, { selector: "*:not(button)" })).toBeInTheDocument();
  });

  it("Play again in the Match Log opens a custom match with the same teams", async () => {
    vi.mocked(listMatchHistory).mockResolvedValue({
      entries: [sameFour({ id: "h1", status: "completed", queue_order: null, court_no: 1, match_no: 3, completed_at: "2026-10-22T10:20:00Z" })],
      total: 1,
    });
    renderApp(routes, "/queue/q1");

    fireEvent.click(await screen.findByRole("button", { name: "Match Log (1)" }));
    fireEvent.click(screen.getByRole("button", { name: "Play again" }));
    const dialog = screen.getByRole("dialog", { name: "Custom match" });
    expect(within(within(dialog).getByRole("region", { name: "Team 2" })).getByText("Di")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Start match" }));
    });

    expect(vi.mocked(createMatch).mock.calls[0][0]).toMatchObject({ team1: [1, 2], team2: [3, 4] });
  });
});