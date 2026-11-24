import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useParams } from "react-router";

import type { NavTab } from "@/app/nav-tabs";
import { Navbar } from "@/app/navbar";
import { ConfirmActionModal } from "@/components/confirm-action-modal";
import { FullScreenMessage } from "@/components/full-screen-message";
import { LoadError } from "@/components/load-error";
import { getBillingNav, type BillingOverlay } from "@/features/billing/billing-nav";
import { BillingTab } from "@/features/billing/billing-tab";
import { useBillingActions, useBillingPlayers, useLedger } from "@/features/billing/use-billing";
import { getCourtsNav } from "@/features/courts/courts-nav";
import { CourtsTab } from "@/features/courts/courts-tab";
import { useCourtsView } from "@/features/courts/use-courts-view";
import { readAutoStart, writeAutoStart } from "@/features/matchmaking/auto-start-setting";
import type { CustomTeams } from "@/features/matchmaking/custom-match";
import { CustomMatchDialog } from "@/features/matchmaking/custom-match-dialog";
import { formatTeamLabel, teamPlayers } from "@/features/matchmaking/match-view";
import { ResetMatchmakingDialog } from "@/features/matchmaking/reset-matchmaking-dialog";
import {
  useActiveMatches,
  useAutoFillCourts,
  useCancelQueuedMatch,
  useCustomMatch,
  useFinishGame,
  useMatchHistory,
  useRematchCourt,
  useResetMatchmaking,
  useSetMatchWinner,
  useStartNextMatch,
} from "@/features/matchmaking/use-matchmaking";
import { AddPlayerModal } from "@/features/players/add-player-modal";
import { usePlayerActions, usePlayers } from "@/features/players/use-players";
import { RenameQueueDialog } from "@/features/queues/rename-queue-dialog";
import { queueKeys, useQueue, useUpdateQueueSettings } from "@/features/queues/use-queues";
import { PlannedSession } from "@/features/signups/planned-session";
import { useQueueLiveUpdates } from "@/hooks/use-queue-live-updates";
import { useToast } from "@/hooks/use-toast";
import { toUserMessage } from "@/services/errors";
import type { MatchWithPlayers, WinnerTeam } from "@/services/matches";
import type { Player } from "@/services/players";
import type { Queue } from "@/services/queues";

// Organizer view of one queue (ported from the old app/queue/page.tsx):
// Courts tab and Billing tab (the old Players tab table was removed, owner
// 2026-10-21). Changes made on another device show up live (Realtime), like
// the old 10-second refresh but right away.
export function QueuePage() {
  const { queueId = "" } = useParams();
  const [activeTab, setActiveTab] = useState<NavTab>("courts");
  const queueQuery = useQueue(queueId);
  const playersQuery = usePlayers(queueId);
  const actions = usePlayerActions(queueId);
  const updateSettings = useUpdateQueueSettings(queueId);
  const matchesQuery = useActiveMatches(queueId);
  const historyQuery = useMatchHistory(queueId);
  const startMatch = useStartNextMatch(queueId);
  const cancelQueued = useCancelQueuedMatch(queueId);
  const finishGame = useFinishGame(queueId);
  const autoFill = useAutoFillCourts(queueId);
  const customMatch = useCustomMatch(queueId);
  const rematch = useRematchCourt(queueId);
  const setWinner = useSetMatchWinner(queueId);
  // Open Custom match dialog; initialTeams = "Play again" from the Match Log.
  const [customDialog, setCustomDialog] = useState<{ initialTeams?: CustomTeams } | null>(null);
  // Auto-start switch: remembered on this device for this queue. The value just
  // set wins over the stored one (which is read again when switching queues).
  const [autoStartSet, setAutoStartSet] = useState<{ queueId: string; on: boolean } | null>(null);
  const autoStart = autoStartSet?.queueId === queueId ? autoStartSet.on : readAutoStart(queueId);
  const resetMatchmaking = useResetMatchmaking(queueId);
  const ledgerQuery = useLedger(queueId, { enabled: activeTab === "billing" });
  const billingPlayersQuery = useBillingPlayers(queueId, { enabled: activeTab === "billing" });
  const billingActions = useBillingActions(queueId);
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  // Everything under ["queues", id] (players, matches, log, billing) reloads,
  // unless this screen already shows that version (e.g. our own change, which
  // was reloaded right after saving).
  useQueueLiveUpdates(queueId, (latestVersion) => {
    const shown = queryClient.getQueryData<Queue | null>(queueKeys.detail(queueId));
    if (latestVersion !== undefined && shown && shown.version >= latestVersion) return;
    void queryClient.invalidateQueries({ queryKey: queueKeys.detail(queueId) });
    void queryClient.invalidateQueries({ queryKey: queueKeys.list, exact: true });
  });
  const courtsView = useCourtsView();
  const [billingOverlay, setBillingOverlay] = useState<BillingOverlay | null>(null);
  const [showResetDialog, setShowResetDialog] = useState(false);
  const [showRename, setShowRename] = useState(false);

  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [playerToRemove, setPlayerToRemove] = useState<Player | null>(null);
  const [matchToCancel, setMatchToCancel] = useState<MatchWithPlayers | null>(null);

  if (queueQuery.isPending || (queueQuery.data && (playersQuery.isPending || matchesQuery.isPending))) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-slate-500">Loading...</p>
      </div>
    );
  }

  // A network hiccup keeps you here with a retry (old bug #4 sent you to "/").
  if (queueQuery.isError || playersQuery.isError || matchesQuery.isError) {
    return (
      <LoadError
        message="Could not load this queue. Check your connection and try again."
        onRetry={() => {
          void queueQuery.refetch();
          void playersQuery.refetch();
          void matchesQuery.refetch();
        }}
      />
    );
  }

  const queue = queueQuery.data;

  // Deleted, never existed, or belongs to another organizer (RLS hides it).
  if (!queue) {
    return (
      <FullScreenMessage
        title="Queue not found"
        message="It may have been deleted, or it belongs to another organizer."
        linkTo="/landing"
        linkLabel="Go to Landing"
      />
    );
  }

  const players = playersQuery.data ?? [];
  const matches = matchesQuery.data ?? [];

  // Finish the match the organizer sees on that court (its id guards against double taps).
  // winnerTeam: "Team 1 won" / "Team 2 won" on the card (win stats), null = "No result".
  const finishCourt = (courtNo: number, winnerTeam: WinnerTeam) => {
    const match = matches.find((item) => item.status === "started" && item.court_no === courtNo);
    if (!match || finishGame.isPending) return;
    const winnerLabel = winnerTeam ? formatTeamLabel(teamPlayers(match, winnerTeam), queue.game_mode) : undefined;
    finishGame.mutate(
      { courtNo, matchId: match.id, winnerTeam, winnerLabel },
      {
        // Auto-start: fill any free court with a new match and keep 1 match
        // ready in Up Next (a waiting Up Next match takes the court first).
        onSuccess: () => {
          if (autoStart) void autoFill.run();
        },
      },
    );
  };

  const teamsOf = (match: MatchWithPlayers): CustomTeams => ({
    team1: teamPlayers(match, 1).map((player) => player.player_id),
    team2: teamPlayers(match, 2).map((player) => player.player_id),
  });

  // Rematch (owner, 2026-10-22: "round 2", "sila na agad"): the same teams play
  // again on the same court right away, no rest; Up Next waits (database
  // rematch_court). The court stays busy, so Auto-start has nothing to fill.
  // winnerTeam = who won the round that just ended.
  const rematchCourt = (courtNo: number, winnerTeam: WinnerTeam) => {
    const match = matches.find((item) => item.status === "started" && item.court_no === courtNo);
    if (!match || rematch.isPending || finishGame.isPending) return;
    rematch.mutate({ courtNo, matchId: match.id, winnerTeam });
  };

  const createCustomMatch = (teams: CustomTeams) => {
    customMatch.mutate(teams, {
      onSuccess: () => setCustomDialog(null),
    });
  };

  const toggleAutoStart = () => {
    const on = !autoStart;
    writeAutoStart(queueId, on);
    setAutoStartSet({ queueId, on });
    // Owner's choice: switching it on fills the free courts right away.
    if (on) void autoFill.run();
  };

  const confirmReset = async (includePlayersOnBreak: boolean) => {
    try {
      await resetMatchmaking.mutateAsync(includePlayersOnBreak);
      setShowResetDialog(false);
    } catch {
      // Toast already shown; keep the dialog open.
    }
  };

  const confirmCancelMatch = async () => {
    if (!matchToCancel) return;
    try {
      await cancelQueued.mutateAsync(matchToCancel.id);
      setMatchToCancel(null);
    } catch {
      // Toast already shown; keep the dialog so they can retry or cancel.
    }
  };

  // Old bug #7: a failed court count change used to be an unhandled error.
  const changeCourtCount = async (courtCount: number) => {
    try {
      await updateSettings.mutateAsync({ courtCount });
      showToast("Courts updated", "success");
      // A new court first takes a waiting Up Next match (database rule); with
      // Auto-start on, any court still free gets a new match too.
      if (autoStart && courtCount > queue.court_count) void autoFill.run();
    } catch (error) {
      showToast(toUserMessage(error, "Failed to update courts"), "error");
    }
  };

  const saveBillingSetup = async (data: { courtFee: number; gameRate: number }) => {
    try {
      await updateSettings.mutateAsync(data);
      showToast("Billing setup saved", "success");
    } catch (error) {
      showToast(toUserMessage(error, "Failed to save billing setup"), "error");
      throw error;
    }
  };

  const confirmRemove = async () => {
    if (!playerToRemove) return;
    try {
      await actions.remove.mutateAsync(playerToRemove);
      setPlayerToRemove(null);
    } catch {
      // Toast already shown; keep the dialog so they can retry or cancel.
    }
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      {showAddPlayer && (
        <AddPlayerModal
          existingNames={players.map((player) => player.name)}
          queueId={queue.id}
          queueName={queue.name}
          onAdd={async (newPlayers) => {
            // One call for 1 or many (names already in the queue are skipped).
            await actions.bulkAdd.mutateAsync(newPlayers);
            setShowAddPlayer(false);
          }}
          onClose={() => setShowAddPlayer(false)}
        />
      )}

      {playerToRemove && (
        <ConfirmActionModal
          title="Remove player?"
          message={`Remove ${playerToRemove.name} from the queue?`}
          confirmLabel="Remove Player"
          tone="danger"
          busy={actions.remove.isPending}
          onConfirm={confirmRemove}
          onClose={() => setPlayerToRemove(null)}
        />
      )}

      {matchToCancel && (
        <ConfirmActionModal
          title="Cancel queued match?"
          message="This queued match will be removed from the upcoming matches list."
          confirmLabel="Cancel Match"
          tone="danger"
          busy={cancelQueued.isPending}
          onConfirm={confirmCancelMatch}
          onClose={() => setMatchToCancel(null)}
        />
      )}

      {showRename && <RenameQueueDialog queue={queue} onClose={() => setShowRename(false)} />}

      {customDialog && (
        <CustomMatchDialog
          players={players}
          mode={queue.game_mode}
          freeCourts={queue.court_count - matches.filter((match) => match.status === "started").length}
          initialTeams={customDialog.initialTeams}
          busy={customMatch.isPending}
          onCreate={createCustomMatch}
          onClose={() => setCustomDialog(null)}
        />
      )}

      {showResetDialog && (
        <ResetMatchmakingDialog
          busy={resetMatchmaking.isPending}
          onConfirm={confirmReset}
          onClose={() => setShowResetDialog(false)}
        />
      )}

      <Navbar
        queueId={queue.id}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          courtsView.closeList();
          setBillingOverlay(null);
        }}
        {...(activeTab === "billing"
          ? getBillingNav({ onOpen: setBillingOverlay, onRenameQueue: () => setShowRename(true) })
          : queue.status === "live"
            ? getCourtsNav({
                view: courtsView,
                matchLogTotal: historyQuery.data?.total ?? 0,
                isResetting: resetMatchmaking.isPending,
                onRenameQueue: () => setShowRename(true),
                onShowResetMatchmaking: () => setShowResetDialog(true),
              })
            : {})}
      />

      {/* Planned session: sign-ups first; the courts appear after "Start session". */}
      {activeTab === "courts" && queue.status === "planned" && <PlannedSession queue={queue} />}

      {activeTab === "courts" && queue.status === "live" && (
        <CourtsTab
          queue={queue}
          players={players}
          matches={matches}
          matchLog={historyQuery.data?.entries ?? []}
          view={courtsView}
          isStartingMatch={startMatch.isPending || autoFill.isPending || customMatch.isPending}
          autoStart={autoStart}
          onToggleAutoStart={toggleAutoStart}
          onStartMatch={() => startMatch.mutate()}
          onCustomMatch={() => setCustomDialog({})}
          onRematchCourt={rematchCourt}
          onPlayAgain={(match) => setCustomDialog({ initialTeams: teamsOf(match) })}
          onFinishCourt={finishCourt}
          onSetMatchWinner={(match, winnerTeam) => setWinner.mutate({ matchId: match.id, winnerTeam })}
          onCancelQueuedMatch={setMatchToCancel}
          isSavingCourtCount={updateSettings.isPending}
          onChangeCourtCount={(courtCount) => void changeCourtCount(courtCount)}
          onShowAddPlayer={() => setShowAddPlayer(true)}
          onRemovePlayer={setPlayerToRemove}
          onTogglePause={(player) => actions.togglePause.mutate(player)}
          onMoveToBottom={(player) => actions.moveToBottom.mutate(player)}
        />
      )}

      {activeTab === "billing" &&
        (ledgerQuery.isError || billingPlayersQuery.isError ? (
          <LoadError
            message="Could not load billing. Check your connection and try again."
            onRetry={() => {
              void ledgerQuery.refetch();
              void billingPlayersQuery.refetch();
            }}
          />
        ) : ledgerQuery.isPending || billingPlayersQuery.isPending ? (
          <div className="flex flex-1 items-center justify-center">
            <p className="text-sm text-slate-500">Loading...</p>
          </div>
        ) : (
          <BillingTab
            queue={queue}
            players={billingPlayersQuery.data}
            ledger={ledgerQuery.data}
            actions={billingActions}
            onSaveBillingSetup={saveBillingSetup}
            overlay={billingOverlay}
            onOverlay={setBillingOverlay}
          />
        ))}
    </div>
  );
}
