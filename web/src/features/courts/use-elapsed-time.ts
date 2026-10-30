import { useEffect, useState } from "react";

import { formatElapsed } from "@/features/courts/court-view";

// Time since startedAt, re-rendering every second while a match is running:
// label "12:04", ms = milliseconds (null when not running).
export function useElapsed(startedAt: string | null): { label: string; ms: number | null } {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!startedAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  return { label: formatElapsed(startedAt, now), ms: startedAt ? now - Date.parse(startedAt) : null };
}

// "12:04" since startedAt.
export function useElapsedTime(startedAt: string | null): string {
  return useElapsed(startedAt).label;
}
