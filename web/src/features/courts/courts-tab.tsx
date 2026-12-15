import { useEffect } from "react";

import "@/components/skeu-fonts.css";
import skeu from "@/components/skeu.module.css";
import { CourtMats } from "@/features/courts/court-mat";
import styles from "@/features/courts/courts.module.css";
import { CourtsToolbar } from "@/features/courts/courts-toolbar";
import type { CourtsView } from "@/features/courts/use-courts-view";
import { LeaderboardPanel } from "@/features/matchmaking/leaderboard-panel";
import { MatchLogDialog } from "@/features/matchmaking/match-log";
import { buildCourtViews, getMatchActionState, getQueuedMatches } from "@/features/matchmaking/match-view";
import { UpNextOverlay, UpNextSection } from "@/features/matchmaking/up-next";
import { PlayerClipboard } from "@/features/players/player-clipboard";
import { PlayersTable } from "@/features/players/players-table";
import type { MatchWithPlayers, WinnerTeam } from "@/services/matches";
import type { Player } from "@/services/players";
import type { Queue } from "@/services/queues";

interface Props {
  queue: Queue;
  players: Player[];
  // Matches on a court now + matches in Up Next.
  matches: MatchWithPlayers[];
  // Newest Match Log entries.
  matchLog: MatchWithPlayers[];
  // Which overlay is open, and whether the clipboard shows.
  view: CourtsView;
  isSavingCourtCount: boolean;
  isStartingMatch: boolean;
  // Auto-start: free courts get a new match, and 1 match waits in Up Next.
  autoStart: boolean;
  onToggleAutoStart: () => void;
  onStartMatch: () => void;
  // Custom match / rematch (owner, 2026-10-22).
  onCustomMatch: () => void;
  onRematchCourt: (courtNo: number, winnerTeam: WinnerTeam) => void;
  onPlayAgain: (match: MatchWithPlayers) => void;
  // "Won" / "No result" (win stats, owner 2026-10-30).
  onFinishCourt: (courtNo: number, winnerTeam: WinnerTeam) => void;
  onSetMatchWinner: (match: MatchWithPlayers, winnerTeam: WinnerTeam) => void;
  onCancelQueuedMatch: (match: MatchWithPlayers) => void;
  onChangeCourtCount: (courtCount: number) => void;
  onShowAddPlayer: () => void;
  onRemovePlayer: (player: Player) => void;
  onTogglePause: (player: Player) => void;
  onMoveToBottom: (player: Player) => void;
}

// The Courts tab (owner's skeuomorphic design, 2026-11-24): plank floor, court
// mats that share the screen, and a clipboard with Up Next and the players.
// Match log, Most wins and the rest are in the navbar (features/courts/courts-nav.tsx).
export function CourtsTab({
  queue,
  players,
  matches,
  matchLog,
  view,
  isSavingCourtCount,
  isStartingMatch,
  autoStart,
  onToggleAutoStart,
  onStartMatch,
  onCustomMatch,
  onRematchCourt,
  onPlayAgain,
  onFinishCourt,
  onSetMatchWinner,
  onCancelQueuedMatch,
  onChangeCourtCount,
  onShowAddPlayer,
  onRemovePlayer,
  onTogglePause,
  onMoveToBottom,
}: Props) {
  const { overlay, setOverlay, isListHidden, isListOpen, closeList } = view;

  const courts = buildCourtViews(queue.court_count, matches);
  const queuedMatches = getQueuedMatches(matches);
  const freeCourts = courts.filter((court) => court.status === "available").length;
  const matchAction = getMatchActionState(players, queue.game_mode, freeCourts, queuedMatches.length);

  // Escape closes All courts or the slid-in clipboard (the other overlays do it themselves).
  const isCourtsOpen = overlay === "courts";
  useEffect(() => {
    if (!isCourtsOpen && !isListOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (isCourtsOpen) setOverlay(null);
      else closeList();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isCourtsOpen, isListOpen, setOverlay, closeList]);

  const closeOverlay = () => setOverlay(null);
  const playerHandlers = { players, onAdd: onShowAddPlayer, onRemove: onRemovePlayer, onTogglePause, onMoveToBottom };

  return (
    <>
      <div className={`${skeu.floor} ${styles.screen} ${isListHidden ? styles.listHidden : ""} ${isListOpen ? styles.listOpen : ""}`}>
        <CourtsToolbar
          queue={queue}
          matchAction={matchAction}
          isStartingMatch={isStartingMatch}
          isSavingCourtCount={isSavingCourtCount}
          autoStart={autoStart}
          onStartMatch={onStartMatch}
          onCustomMatch={onCustomMatch}
          onToggleAutoStart={onToggleAutoStart}
          onChangeCourtCount={onChangeCourtCount}
        />

        <CourtMats courts={courts} onFinish={onFinishCourt} onRematch={onRematchCourt} />

        <div className={styles.backdrop} onClick={closeList} aria-hidden="true" />
        <aside aria-label="Players" className={styles.list}>
          <div className={styles.paper}>
            <UpNextSection
              matches={queuedMatches}
              mode={queue.game_mode}
              onRemove={onCancelQueuedMatch}
              onViewAll={() => setOverlay("up-next")}
            />
            <PlayerClipboard {...playerHandlers} onExpand={() => setOverlay("players")} />
          </div>
        </aside>
      </div>

      {overlay === "up-next" && (
        <UpNextOverlay matches={queuedMatches} mode={queue.game_mode} onRemove={onCancelQueuedMatch} onClose={closeOverlay} />
      )}

      {overlay === "match-log" && (
        <MatchLogDialog
          matches={matchLog}
          mode={queue.game_mode}
          onPlayAgain={(match) => {
            closeOverlay();
            onPlayAgain(match);
          }}
          onSetWinner={onSetMatchWinner}
          onClose={closeOverlay}
        />
      )}

      {overlay === "leaderboard" && <LeaderboardPanel queueId={queue.id} players={players} onClose={closeOverlay} />}

      {/* The whole gym floor, no frame. */}
      {overlay === "courts" && (
        <div role="dialog" aria-modal="true" aria-label="All courts" className={`${skeu.floor} ${styles.allCourts}`}>
          <div className={styles.allCourtsHead}>
            <div className={skeu.plate}>
              <h1>All courts</h1>
            </div>
            <button type="button" onClick={closeOverlay} aria-label="Close all courts" className={skeu.key}>
              ✕ Close
            </button>
          </div>
          <CourtMats courts={courts} onFinish={onFinishCourt} onRematch={onRematchCourt} layout="scroll" />
        </div>
      )}

      {overlay === "players" && <PlayersTable {...playerHandlers} onClose={closeOverlay} />}
    </>
  );
}
