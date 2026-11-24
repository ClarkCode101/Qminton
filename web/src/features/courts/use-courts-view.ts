import { useState } from "react";

export type CourtsOverlay = "up-next" | "courts" | "match-log" | "leaderboard" | "players" | null;

// Below this width the clipboard (players) slides in over the courts; the same
// number is in courts.module.css.
const DRAWER_QUERY = "(max-width: 1099px)";

// What is open on the Courts tab. Lives in the queue page because the navbar's
// buttons (Players, Match log, Most wins, More) open these too.
export function useCourtsView() {
  const [overlay, setOverlay] = useState<CourtsOverlay>(null);
  // Wide screens show the list until it is hidden; small ones until it is opened.
  const [isListHidden, setIsListHidden] = useState(false);
  const [isListOpen, setIsListOpen] = useState(false);

  const toggleList = () => {
    if (window.matchMedia?.(DRAWER_QUERY).matches) setIsListOpen((current) => !current);
    else setIsListHidden((current) => !current);
  };

  return { overlay, setOverlay, isListHidden, isListOpen, toggleList, closeList: () => setIsListOpen(false) };
}

export type CourtsView = ReturnType<typeof useCourtsView>;
