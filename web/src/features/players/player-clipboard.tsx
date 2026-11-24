import { useState, type CSSProperties } from "react";

import skeu from "@/components/skeu.module.css";
import styles from "@/features/courts/courts.module.css";
import {
  getStatusLabel,
  getVisiblePlayers,
  isPlayerLocked,
  SKILL_COLOR,
  SKILL_LABELS,
  type PlayerEntry,
  type PlayerStatusType,
} from "@/features/players/player-status";
import type { Player } from "@/services/players";

interface Props {
  players: Player[];
  onAdd: () => void;
  onExpand: () => void;
  onRemove: (player: Player) => void;
  onTogglePause: (player: Player) => void;
  onMoveToBottom: (player: Player) => void;
}

// One group at a time (owner, 2026-11-24). Players in Up Next are in the Up Next
// section above, so they have no tab; searching finds everyone.
const TABS: { type: PlayerStatusType; label: string }[] = [
  { type: "ready", label: "Ready" },
  { type: "resting", label: "Resting" },
  { type: "paused", label: "Break" },
  { type: "playing", label: "Playing" },
];

function gamesLabel(count: number) {
  return `${count} game${count === 1 ? "" : "s"}`;
}

// The players half of the clipboard: tabs with counts, search, and one row per
// player (tap it for Take Break / Move Later / Remove).
export function PlayerClipboard({ players, onAdd, onExpand, onRemove, onTogglePause, onMoveToBottom }: Props) {
  const [tab, setTab] = useState<PlayerStatusType>("ready");
  const [searchQuery, setSearchQuery] = useState("");
  const [openPlayerId, setOpenPlayerId] = useState<number | null>(null);

  const isSearching = searchQuery.trim().length > 0;
  const everyone = getVisiblePlayers(players, "", "all");
  const entries = isSearching
    ? getVisiblePlayers(players, searchQuery, "all")
    : everyone.filter(({ status }) => status.type === tab);

  const openTab = (type: PlayerStatusType) => {
    setTab(type);
    setSearchQuery("");
    setOpenPlayerId(null);
  };

  const renderRow = ({ player, status }: PlayerEntry, index: number) => {
    const isOpen = openPlayerId === player.id;
    const run = (action: (player: Player) => void) => () => {
      setOpenPlayerId(null);
      action(player);
    };
    // The tab already says the status; while searching, each row says it.
    const showStatus = isSearching || status.type === "resting";

    return (
      <div key={player.id} className={styles.row}>
        <button
          type="button"
          onClick={() => setOpenPlayerId(isOpen ? null : player.id)}
          aria-expanded={isOpen}
          aria-label={`${isOpen ? "Hide" : "Show"} details for ${player.name}`}
          title={`${player.name}: ${SKILL_LABELS[player.skill]}, ${gamesLabel(player.games_played)} played, ${getStatusLabel(status)}`}
          className={styles.rowButton}
        >
          <span className={styles.number}>{index + 1}</span>
          <span className={styles.who}>{player.name}</span>
          <span className={styles.meta}>
            <span>{showStatus ? getStatusLabel(status) : gamesLabel(player.games_played)}</span>
            <span className="sr-only">{SKILL_LABELS[player.skill]}</span>
            <span className={styles.skillDot} style={{ "--skill": SKILL_COLOR[player.skill] } as CSSProperties} aria-hidden="true" />
          </span>
        </button>

        {isOpen &&
          (isPlayerLocked(player) ? (
            <p className={styles.lockedNote}>{player.is_playing ? "Currently on court." : "Locked into the next match."}</p>
          ) : (
            <div className={styles.actions}>
              <button type="button" onClick={run(onTogglePause)} className={`${skeu.key} ${styles.action}`}>
                {player.is_paused ? "Mark Ready" : "Take Break"}
              </button>
              {!player.is_paused && (
                <button type="button" onClick={run(onMoveToBottom)} title="Move to bottom of queue" className={`${skeu.key} ${styles.action}`}>
                  Move Later
                </button>
              )}
              <button
                type="button"
                onClick={() => onRemove(player)}
                aria-label={`Remove ${player.name}`}
                className={`${skeu.key} ${styles.action} ${styles.danger}`}
              >
                Remove
              </button>
            </div>
          ))}
      </div>
    );
  };

  return (
    <section className={styles.players} aria-label="Player list">
      <div className={styles.playersHead}>
        <h2>Players</h2>
        <button type="button" onClick={onExpand} aria-label="Expand players" title="Show all players in a table" className={styles.expand}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />
          </svg>
        </button>
        <button type="button" onClick={onAdd} className={`${skeu.key} ${styles.add}`}>
          Add Player
        </button>
      </div>

      <div className={styles.tabs} role="group" aria-label="Show players">
        {TABS.map(({ type, label }) => (
          <button key={type} type="button" onClick={() => openTab(type)} aria-pressed={!isSearching && tab === type}>
            <b>{everyone.filter(({ status }) => status.type === type).length}</b> {label}
          </button>
        ))}
      </div>

      <label className={styles.search}>
        <span className="sr-only">Search players</span>
        <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
          <path strokeLinecap="round" d="m21 21-4.35-4.35M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Z" />
        </svg>
        <input
          type="search"
          value={searchQuery}
          onChange={(event) => {
            setSearchQuery(event.target.value);
            setOpenPlayerId(null);
          }}
          placeholder="Search"
        />
      </label>

      <div className={styles.rows}>
        {entries.length > 0 ? (
          entries.map(renderRow)
        ) : (
          <p className={styles.none}>
            {players.length === 0 ? "No players yet." : isSearching ? `No players match "${searchQuery.trim()}".` : "Nobody here."}
          </p>
        )}
      </div>
    </section>
  );
}
