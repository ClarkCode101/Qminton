import { Link } from "react-router";

import nav from "@/app/navbar.module.css";
import { MoreMenu } from "@/components/more-menu";
import skeu from "@/components/skeu.module.css";
import { sortQueues } from "@/features/queues/queue-list";
import styles from "@/features/queues/queue-switcher-panel.module.css";
import { useQueueSummaries } from "@/features/queues/use-queues";
import { formatDateTime, formatRelativeDate, formatSessionDate } from "@/lib/format";
import type { QueueSummary } from "@/services/queues";

interface Props {
  // The queue being viewed (pinned to the top, in blue); null on the empty home workspace.
  currentQueueId: string | null;
  onOpenQueue: (queueId: string) => void;
  onNewQueue: () => void;
  // Rename (live) or edit name, date and time (planned).
  onEditQueue: (queue: QueueSummary) => void;
  onDeleteQueue: (queue: Pick<QueueSummary, "id" | "name">) => void;
}

// The "Queues" popup above the navbar. Redesigned 2026-10-21 (owner): no
// search or sort (latest first, the open queue on top; the landing page keeps
// both for long lists), Delete moved into a "⋯" menu like the landing cards
// (the old ✕ looked like "close"), and a link to all queues.
export function QueueSwitcherPanel({ currentQueueId, onOpenQueue, onNewQueue, onEditQueue, onDeleteQueue }: Props) {
  const { data: queues = [], isPending, isError, refetch } = useQueueSummaries();

  const sorted = sortQueues(queues, "latest");
  const visibleQueues = [
    ...sorted.filter((queue) => queue.id === currentQueueId),
    ...sorted.filter((queue) => queue.id !== currentQueueId),
  ];

  return (
    <div className={`queue-list-panel ${nav.popup} ${styles.panel}`}>
      <div className={styles.head}>
        <h2>Queues</h2>
        <button type="button" onClick={onNewQueue} className={`${skeu.key} ${skeu.blue}`}>
          + New Queue
        </button>
      </div>

      {isPending ? (
        <p className={styles.note}>Loading queues...</p>
      ) : isError ? (
        <p className={styles.note}>
          Could not load queues.{" "}
          <button type="button" onClick={() => void refetch()} className={styles.all}>
            Try again
          </button>
        </p>
      ) : queues.length === 0 ? (
        <p className={styles.note}>No queues yet.</p>
      ) : (
        <ul className={styles.cards}>
          {visibleQueues.map((queue) => {
            const isCurrentQueue = queue.id === currentQueueId;
            return (
              <li key={queue.id} className={isCurrentQueue ? styles.current : ""}>
                <button type="button" onClick={() => onOpenQueue(queue.id)} aria-current={isCurrentQueue ? "true" : undefined} className={styles.open}>
                  <b>{queue.name}</b>
                  <small>
                    {queue.status === "planned" ? (
                      <>
                        <i>Planned</i>
                        {queue.startsAt && ` · ${formatSessionDate(queue.startsAt)}`} · {queue.signupCount} going
                      </>
                    ) : (
                      <>
                        {queue.gameMode === "doubles" ? "Doubles" : "Singles"} · {queue.playerCount} players
                        {queue.updatedAt && (
                          <>
                            {" · "}
                            <time dateTime={queue.updatedAt} title={formatDateTime(queue.updatedAt)}>
                              {formatRelativeDate(queue.updatedAt)}
                            </time>
                          </>
                        )}
                      </>
                    )}
                  </small>
                </button>
                <MoreMenu
                  label={`More actions for ${queue.name}`}
                  placement="left"
                  items={[
                    { label: queue.status === "planned" ? "Edit name, date & time" : "Rename queue", onSelect: () => onEditQueue(queue) },
                    { label: "Delete queue", tone: "danger", onSelect: () => onDeleteQueue({ id: queue.id, name: queue.name }) },
                  ]}
                />
              </li>
            );
          })}
        </ul>
      )}

      <Link to="/landing" className={styles.all}>
        See all queues →
      </Link>
    </div>
  );
}
