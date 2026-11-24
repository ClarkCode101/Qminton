import { OverlayPanel } from "@/components/overlay-panel";
import styles from "@/features/courts/courts.module.css";
import { formatTeamLabel, teamPlayers } from "@/features/matchmaking/match-view";
import type { MatchWithPlayers } from "@/services/matches";
import type { GameMode } from "@/services/queues";

function MatchLine({ match, mode }: { match: MatchWithPlayers; mode: GameMode }) {
  return (
    <p className="mt-1.5 text-lg font-black leading-tight text-slate-900">
      <span>{formatTeamLabel(teamPlayers(match, 1), mode)}</span>
      <span className="mx-2 align-middle text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">vs</span>
      <span>{formatTeamLabel(teamPlayers(match, 2), mode)}</span>
    </p>
  );
}

// Up Next at the top of the clipboard: the next match (with ✕ to cancel it) and
// "View all" when more are waiting. Always shown, also when nothing waits.
export function UpNextSection({
  matches,
  mode,
  onRemove,
  onViewAll,
}: {
  matches: MatchWithPlayers[];
  mode: GameMode;
  onRemove: (match: MatchWithPlayers) => void;
  onViewAll: () => void;
}) {
  const next = matches[0];
  const hasMore = matches.length > 1;

  return (
    <section aria-label="Up Next" className={styles.upNext}>
      <div className={styles.sectionTitle}>
        <h2>Up next</h2>
        {hasMore && (
          <>
            <small>{matches.length} matches</small>
            <button type="button" onClick={onViewAll} className={styles.link}>
              View all
            </button>
          </>
        )}
      </div>

      {next ? (
        <div className={styles.match}>
          <div>
            <span>{formatTeamLabel(teamPlayers(next, 1), mode)}</span>
            <br />
            <em>vs</em> <span>{formatTeamLabel(teamPlayers(next, 2), mode)}</span>
          </div>
          <button type="button" onClick={() => onRemove(next)} aria-label={`Remove queued match ${next.queue_order}`} className={styles.remove}>
            ✕
          </button>
        </div>
      ) : (
        <p className={styles.none}>No matches waiting.</p>
      )}
    </section>
  );
}

// "View all" overlay, where queued matches can be removed.
export function UpNextOverlay({
  matches,
  mode,
  onRemove,
  onClose,
}: {
  matches: MatchWithPlayers[];
  mode: GameMode;
  onRemove: (match: MatchWithPlayers) => void;
  onClose: () => void;
}) {
  const description =
    matches.length === 1
      ? "1 match is waiting for the next open court."
      : `${matches.length} matches are waiting for the next open court.`;

  return (
    <OverlayPanel eyebrow="Up Next" title="Matches waiting" description={description} tone="indigo" onClose={onClose}>
      {matches.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-indigo-200 bg-indigo-50/40 px-4 py-10 text-center text-sm text-slate-500">
          No matches waiting.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {matches.map((match) => (
            <div key={match.id} className="rounded-[28px] border border-indigo-100 bg-indigo-50/35 p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-indigo-600">Match {match.queue_order}</p>
                <button
                  type="button"
                  onClick={() => onRemove(match)}
                  aria-label={`Remove queued match ${match.queue_order}`}
                  className="inline-flex shrink-0 items-center rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-500 transition-colors hover:border-rose-200 hover:text-rose-500 cursor-pointer"
                >
                  Remove
                </button>
              </div>
              <MatchLine match={match} mode={mode} />
            </div>
          ))}
        </div>
      )}
    </OverlayPanel>
  );
}
