// What one court card needs. Courts are numbered 1..court_count; a court is
// "occupied" when a started match is on it (see the step-2 schema notes).
export interface CourtView {
  courtNo: number;
  status: "available" | "occupied";
  team1: { id: number; name: string }[];
  team2: { id: number; name: string }[];
  // Real timestamp (old bug #3: "03:15 PM" strings broke across midnight/timezones).
  startedAt: string | null;
}

export function getEmptyCourts(count: number): CourtView[] {
  return Array.from({ length: count }, (_, index) => ({
    courtNo: index + 1,
    status: "available",
    team1: [],
    team2: [],
    startedAt: null,
  }));
}

// Time since the match started: "m:ss" (e.g. "12:05"), and "h:mm:ss" from one
// hour on (e.g. "2:24:54"; "144:54" was easy to misread).
export function formatElapsed(startedAt: string | null, now: number): string {
  if (!startedAt) return "";
  const startedMs = Date.parse(startedAt);
  if (Number.isNaN(startedMs)) return "--:--";
  const totalSeconds = Math.max(0, Math.floor((now - startedMs) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  if (hours === 0) return `${minutes}:${seconds}`;
  return `${hours}:${minutes.toString().padStart(2, "0")}:${seconds}`;
}

// The win buttons unlock this long after a game starts, so a stray tap can't
// end a game that has only just begun ("No result" always works).
export const RESULT_UNLOCK_MS = 60_000;

// Court cards (and the Up Next cards under them) per row. With 1–2 courts the
// cards get 2 wide columns instead of 3 narrow ones (owner, 2026-10-30).
// Container queries: they follow the space the courts get, not the screen.
export function courtGridColumns(courtCount: number): string {
  return courtCount <= 2 ? "grid-cols-1 @lg:grid-cols-2" : "grid-cols-1 @lg:grid-cols-2 @3xl:grid-cols-3";
}
