import { useLayoutEffect, useRef, type CSSProperties } from "react";

import { FlipClock } from "@/features/intro/flip-clock";
import styles from "@/features/intro/intro.module.css";
import { describeMatch, type SamplePlayer, type SampleSession } from "@/features/intro/sample-session";
import { WoodBoard } from "@/features/intro/wood-board";
import type { SkillLevel } from "@/services/players";

// Same colors as the app's skill dots (SKILL_DOT: sky-300 / sky-500 / blue-700).
const TAG_COLOR: Record<SkillLevel, string> = { beginner: "#7dd3fc", intermediate: "#0ea5e9", advance: "#1d4ed8" };

interface Props {
  session: SampleSession;
  startedAt: string;
  onFinishGame: () => void;
}

type Place = { x: number; y: number };

function centerOf(element: HTMLElement): Place {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

// Wooden queue board: name tags move between the court and the pegs.
export function QueueBoard({ session, startedAt, onFinishGame }: Props) {
  const tags = useRef(new Map<string, HTMLElement>());
  // Where every tag was just before the move (null = nothing to animate).
  const placesBefore = useRef<Map<string, Place> | null>(null);
  const isMoving = useRef(false);

  const handleFinish = () => {
    if (isMoving.current) return;
    placesBefore.current = new Map([...tags.current].map(([name, element]) => [name, centerOf(element)]));
    onFinishGame();
  };

  // The tags are already in their new spot: play them moving there from the old one.
  useLayoutEffect(() => {
    const before = placesBefore.current;
    placesBefore.current = null;
    if (!before || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const moves: Promise<unknown>[] = [];
    for (const [name, element] of tags.current) {
      const from = before.get(name);
      if (!from || typeof element.animate !== "function") continue;
      const to = centerOf(element);
      const dx = from.x - to.x;
      const dy = from.y - to.y;
      if (Math.abs(dx) + Math.abs(dy) < 1) continue;

      // Off the court first, then the line moves up, then the next four go on.
      const courtSpot = session.court.findIndex((player) => player.name === name);
      const isLeaving = session.line.slice(-4).some((player) => player.name === name);
      const delay = courtSpot >= 0 ? 260 + courtSpot * 90 : isLeaving ? 0 : 160;

      element.style.zIndex = "10";
      const move = element.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)` },
          { transform: `translate(${dx / 2}px, ${dy / 2 - 16}px) scale(1.12) rotate(${dx > 0 ? -5 : 5}deg)` },
          { transform: "none" },
        ],
        { duration: 560, delay, easing: "cubic-bezier(.4,0,.2,1)", fill: "backwards" },
      );
      moves.push(
        move.finished.then(
          () => (element.style.zIndex = ""),
          () => undefined,
        ),
      );
    }

    if (moves.length > 0) {
      isMoving.current = true;
      void Promise.all(moves).then(() => (isMoving.current = false));
    }
  }, [session]);

  const renderTag = (player: SamplePlayer) => (
    <div
      key={player.name}
      ref={(element) => {
        if (!element) return;
        tags.current.set(player.name, element);
        // Only forget it if it wasn't already replaced by its new spot.
        return () => {
          if (tags.current.get(player.name) === element) tags.current.delete(player.name);
        };
      }}
      className={styles.tag}
      style={{ "--skill": TAG_COLOR[player.skill] } as CSSProperties}
    >
      {player.name}
    </div>
  );

  return (
    <WoodBoard label="Sample queue board">
      <div className={styles.bar}>
        <span className={styles.plate}>Court 1</span>
        <FlipClock startedAt={startedAt} />
        <button type="button" className={`${styles.key} ${styles.small}`} onClick={handleFinish}>
          Finish game
        </button>
      </div>

      <div className={styles.steel}>
        <div className={styles.ln} />
        <div className={`${styles.side} ${styles.one}`}>{session.court.slice(0, 2).map(renderTag)}</div>
        <div className={`${styles.side} ${styles.two}`}>{session.court.slice(2).map(renderTag)}</div>
        <div className={styles.netline} />
      </div>

      <span className={styles.plate}>Waiting</span>
      <div className={styles.pegs}>
        {session.line.map((player, index) => (
          // The pegs stay in place (index key); only the tags move.
          <div key={index} className={styles.peg}>
            {renderTag(player)}
          </div>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        On Court 1: {describeMatch(session.court)}
      </p>
    </WoodBoard>
  );
}
