import { useState } from "react";

import { ClipboardDialog } from "@/components/clipboard-dialog";
import frame from "@/components/clipboard-dialog.module.css";
import skeu from "@/components/skeu.module.css";
import {
  countPlayersByFilter,
  FILTER_OPTIONS,
  getStatusLabel,
  getVisiblePlayers,
  isPlayerLocked,
  SKILL_LABELS,
  type PlayerEntry,
  type PlayerFilter,
} from "@/features/players/player-status";
import styles from "@/features/players/players.module.css";
import { SkillDot } from "@/features/players/skill-picker";
import type { Player } from "@/services/players";

interface Props {
  players: Player[];
  onAdd: () => void;
  onRemove: (player: Player) => void;
  onTogglePause: (player: Player) => void;
  onMoveToBottom: (player: Player) => void;
  onClose: () => void;
}

// "Expand players": everyone in a table on a big clipboard, with search and a
// divider tab per status. The list next to the courts is player-clipboard.tsx.
export function PlayersTable({ players, onAdd, onRemove, onTogglePause, onMoveToBottom, onClose }: Props) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<PlayerFilter>("all");

  const entries = getVisiblePlayers(players, searchQuery, filter);
  const counts = countPlayersByFilter(players);
  const smallKey = `${skeu.key} ${styles.small}`;

  const renderRow = ({ player, status }: PlayerEntry) => (
    <li key={player.id} className={styles.row}>
      <span>{player.queue_position + 1}</span>
      <div className={styles.name}>
        <b>{player.name}</b>
        <small>
          {SKILL_LABELS[player.skill]}, {player.games_played} {player.games_played === 1 ? "game" : "games"}
        </small>
      </div>
      <span className={`${styles.status} ${styles[status.type]}`}>{getStatusLabel(status)}</span>
      <span className={styles.skill}>
        <SkillDot skill={player.skill} />
        {SKILL_LABELS[player.skill]}
      </span>
      <span className={styles.games}>{player.games_played}</span>
      {isPlayerLocked(player) ? (
        <p className={styles.locked}>{player.is_playing ? "Currently on court." : "Locked into the next match."}</p>
      ) : (
        <div className={styles.actions}>
          <button type="button" onClick={() => onTogglePause(player)} className={smallKey}>
            {player.is_paused ? "Mark Ready" : "Take Break"}
          </button>
          {!player.is_paused && (
            <button type="button" onClick={() => onMoveToBottom(player)} title="Move to bottom of queue" className={smallKey}>
              Move Later
            </button>
          )}
          <button type="button" onClick={() => onRemove(player)} aria-label={`Remove ${player.name}`} className={`${smallKey} ${styles.danger}`}>
            Remove
          </button>
        </div>
      )}
    </li>
  );

  return (
    <ClipboardDialog
      title="Players"
      badge={`${players.length} ${players.length === 1 ? "player" : "players"}`}
      closeLabel="Close expanded players"
      onClose={onClose}
      maxWidth={1060}
      bare
      closeOnBackdrop
    >
      <div className={styles.tools}>
        <div className={styles.write}>
          <input type="text" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} aria-label="Search players" placeholder="Find a player" />
          {searchQuery && (
            <button type="button" onClick={() => setSearchQuery("")} aria-label="Clear player search">
              ✕
            </button>
          )}
        </div>
        <button type="button" onClick={onAdd} className={`${skeu.key} ${skeu.blue}`}>
          Add Player
        </button>
      </div>

      <div role="group" aria-label="Filter players by status" className={`${frame.dividers} ${styles.filters}`}>
        {FILTER_OPTIONS.map((option) => (
          <button key={option.value} type="button" onClick={() => setFilter(option.value)} aria-pressed={filter === option.value}>
            {option.label} <b>{counts[option.value]}</b>
          </button>
        ))}
      </div>

      <div className={styles.table}>
        {entries.length === 0 ? (
          <p className={frame.none}>
            {players.length === 0 ? "No players yet." : searchQuery.trim() ? `No players match "${searchQuery.trim()}".` : "Nobody here."}
          </p>
        ) : (
          <>
            <div aria-hidden="true" className={`${styles.row} ${styles.columns}`}>
              <span>#</span>
              <span>Player</span>
              <span>Status</span>
              <span>Skill</span>
              <span>Games</span>
              <span />
            </div>
            <ul>{entries.map(renderRow)}</ul>
          </>
        )}
      </div>
    </ClipboardDialog>
  );
}
