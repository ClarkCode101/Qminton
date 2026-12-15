import { ClipboardDialog } from "@/components/clipboard-dialog";
import frame from "@/components/clipboard-dialog.module.css";
import styles from "@/features/courts/courts.module.css";
import { formatTeamLabel, teamPlayers } from "@/features/matchmaking/match-view";
import windows from "@/features/matchmaking/match-windows.module.css";
import type { MatchWithPlayers } from "@/services/matches";
import type { GameMode } from "@/services/queues";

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
  return (
    <ClipboardDialog
      title="Up next"
      badge={matches.length === 1 ? "1 match waiting" : `${matches.length} matches waiting`}
      onClose={onClose}
      maxWidth={640}
      closeOnBackdrop
    >
      {matches.length === 0 ? (
        <p className={frame.none}>No matches waiting.</p>
      ) : (
        <div className={windows.slips}>
          {matches.map((match) => (
            <div key={match.id} className={windows.slip}>
              <b>{match.queue_order}</b>
              <p>
                {formatTeamLabel(teamPlayers(match, 1), mode)}
                <br />
                <em>vs</em> {formatTeamLabel(teamPlayers(match, 2), mode)}
              </p>
              <button type="button" onClick={() => onRemove(match)} aria-label={`Remove queued match ${match.queue_order}`}>
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </ClipboardDialog>
  );
}
