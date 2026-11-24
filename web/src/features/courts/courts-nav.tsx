import type { NavAction, NavMenuItem } from "@/app/navbar";
import type { CourtsView } from "@/features/courts/use-courts-view";

const ICONS = {
  players: (
    <path d="M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.6c1.7.9 2.7 2.7 3 5.4" />
  ),
  log: <path d="M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM12 7v5l3.5 2" />,
  wins: <path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 5.5H4.5c0 3 1.2 4.5 3.5 4.5M16 5.5h3.5c0 3-1.2 4.5-3.5 4.5M12 13v4M8.5 20h7" />,
};

interface Options {
  view: CourtsView;
  matchLogTotal: number;
  isResetting: boolean;
  onRenameQueue: () => void;
  onShowResetMatchmaking: () => void;
}

// What the Courts tab adds to the navbar: Players, Match log and Most wins as
// buttons, the rest inside More. Phones have no room for Match log and Most
// wins, so those two are in More there.
export function getCourtsNav({ view, matchLogTotal, isResetting, onRenameQueue, onShowResetMatchmaking }: Options): {
  actions: NavAction[];
  menuItems: NavMenuItem[];
} {
  const openLog = () => view.setOverlay("match-log");
  const openWins = () => view.setOverlay("leaderboard");

  return {
    actions: [
      { label: "Players", ariaLabel: "Players: show or hide the list", icon: ICONS.players, onSelect: view.toggleList },
      {
        label: "Match log",
        ariaLabel: matchLogTotal > 0 ? `Match Log (${matchLogTotal})` : "Match Log",
        icon: ICONS.log,
        onSelect: openLog,
        hideOnPhone: true,
      },
      { label: "Most wins", ariaLabel: "Leaderboard", icon: ICONS.wins, onSelect: openWins, hideOnPhone: true },
    ],
    menuItems: [
      { label: "Match log", onSelect: openLog, phoneOnly: true },
      { label: "Most wins", onSelect: openWins, phoneOnly: true },
      { label: "View all courts", onSelect: () => view.setOverlay("courts") },
      { label: "Rename queue", onSelect: onRenameQueue },
      // Clears every court and Up Next: kept away from a stray tap.
      {
        label: isResetting ? "Resetting..." : "Reset Matchmaking",
        tone: "danger",
        disabled: isResetting,
        onSelect: onShowResetMatchmaking,
      },
    ],
  };
}
