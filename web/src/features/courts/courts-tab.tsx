import { useEffect } from "react";

import { CloseButton } from "@/components/close-button";
import { OverlayPanel } from "@/components/overlay-panel";
import "@/components/skeu-fonts.css";
import skeu from "@/components/skeu.module.css";
import { CourtMats } from "@/features/courts/court-mat";
import styles from "@/features/courts/courts.module.css";
import { CourtsToolbar } from "@/features/courts/courts-toolbar";
import type { CourtsView } from "@/features/courts/use-courts-view";
import { LeaderboardPanel } from "@/features/matchmaking/leaderboard-panel";
import { MatchLogList } from "@/features/matchmaking/match-log";
import { buildCourtViews, getMatchActionState, getQueuedMatches } from "@/features/matchmaking/match-view";
import { UpNextOverlay, UpNextSection } from "@/features/matchmaking/up-next";
import { PlayerClipboard } from "@/features/players/player-clipboard";
import { PlayerListPanel } from "@/features/players/player-list-panel";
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

  // Escape closes the players table or the slid-in clipboard (the other overlays do it themselves).
  const isPlayersExpanded = overlay === "players";
  useEffect(() => {
    if (!isPlayersExpanded && !isListOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (isPlayersExpanded) setOverlay(null);
      else closeList();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isPlayersExpanded, isListOpen, setOverlay, closeList]);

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
        <OverlayPanel eyebrow="Match Log" title="Recent results" maxWidthClassName="max-w-3xl" onClose={closeOverlay}>
          <MatchLogList
            matches={matchLog}
            mode={queue.game_mode}
            onPlayAgain={(match) => {
              closeOverlay();
              onPlayAgain(match);
            }}
            onSetWinner={onSetMatchWinner}
          />
        </OverlayPanel>
      )}

      {overlay === "leaderboard" && <LeaderboardPanel queueId={queue.id} players={players} onClose={closeOverlay} />}

      {overlay === "courts" && (
        <OverlayPanel
          eyebrow="Live Courts"
          title={queue.name}
          description="Expanded view for all active courts."
          maxWidthClassName="max-w-6xl"
          onClose={closeOverlay}
        >
          <CourtMats courts={courts} onFinish={onFinishCourt} onRematch={onRematchCourt} layout="scroll" />
        </OverlayPanel>
      )}

      {isPlayersExpanded && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/35 p-3 backdrop-blur-sm sm:p-4" onClick={closeOverlay}>
          <div className="h-full w-full max-w-5xl" onClick={(event) => event.stopPropagation()}>
            <PlayerListPanel {...playerHandlers} headerActions={<CloseButton label="Close expanded players" onClick={closeOverlay} />} />
          </div>
        </div>
      )}
    </>
  );
}
