import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";

import { QmintonMark } from "@/components/qminton-logo";
import { BillReceipt, QrStand, SignUpClipboard, WallDisplay } from "@/features/intro/feature-objects";
import { NetDivider, Racket, Shuttlecock } from "@/features/intro/gear";
import "@/features/intro/intro-fonts.css";
import styles from "@/features/intro/intro.module.css";
import { LoginBoard } from "@/features/intro/login-board";
import { QueueBoard } from "@/features/intro/queue-board";
import { createSampleSession, finishSampleGame } from "@/features/intro/sample-session";
import { TurningBoard } from "@/features/intro/turning-board";
import { LOGIN_PATH } from "@/lib/auth-redirect";

// The sample game is already 12:48 in when the page opens.
const SAMPLE_GAME_AGE_MS = (12 * 60 + 48) * 1000;

function ServiceBox({ object, title, children }: { object: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className={styles.box}>
      <div className={styles.thing}>{object}</div>
      <div className={styles.say}>
        <h2 className={styles.title}>{title}</h2>
        <p>{children}</p>
      </div>
    </section>
  );
}

function isFullyVisible(element: HTMLElement): boolean {
  const box = element.getBoundingClientRect();
  return box.top >= 0 && box.bottom <= window.innerHeight;
}

// Public intro page: what a logged-out visitor sees at "/" and "/login".
// On "/login" the queue board is turned around to its back, the login form.
export function IntroPage() {
  const location = useLocation();
  const isLoginOpen = location.pathname === LOGIN_PATH;
  // Keep "?next=" when a Log in button is pressed while the form is already open.
  const loginLink = isLoginOpen ? LOGIN_PATH + location.search : LOGIN_PATH;

  const boardRef = useRef<HTMLDivElement>(null);
  const loginLinkRef = useRef<HTMLAnchorElement>(null);
  const wasLoginOpen = useRef(isLoginOpen);

  useEffect(() => {
    if (isLoginOpen) {
      // The bottom button, or a phone where the board is further down the page.
      const board = boardRef.current;
      if (board && !isFullyVisible(board)) {
        const isCalm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        board.scrollIntoView?.({ block: "center", behavior: isCalm ? "auto" : "smooth" });
      }
    } else if (wasLoginOpen.current) {
      // The form they were in is turned away now: put the focus somewhere useful.
      loginLinkRef.current?.focus({ preventScroll: true });
    }
    wasLoginOpen.current = isLoginOpen;
  }, [isLoginOpen, location.key]);

  const [session, setSession] = useState(createSampleSession);
  const [startedAt, setStartedAt] = useState(() => new Date(Date.now() - SAMPLE_GAME_AGE_MS).toISOString());

  const handleFinishGame = () => {
    setSession(finishSampleGame);
    setStartedAt(new Date().toISOString());
  };

  return (
    <div className={styles.mat}>
      <div className={styles.court}>
        <span className={`${styles.singles} ${styles.l}`} />
        <span className={`${styles.singles} ${styles.r}`} />

        <header className={`${styles.zone} ${styles.top}`}>
          <span className={styles.brand}>
            <span className={styles.pin}>
              <QmintonMark size={50} />
            </span>
            Qminton
          </span>
          <Link to={loginLink} className={`${styles.key} ${styles.small}`}>
            Log in
          </Link>
        </header>

        <main>
          <section className={`${styles.zone} ${styles.hero} ${styles.ruleTop}`}>
            <div>
              <h1 className={styles.headline}>Everyone gets a fair game.</h1>
              <p className={styles.lead}>
                Qminton runs the queue at your badminton session: who plays next, who they play with, and who still has
                to pay.
              </p>
              <Link ref={loginLinkRef} to={loginLink} className={styles.key}>
                Log in as organizer
              </Link>
            </div>
            <TurningBoard
              ref={boardRef}
              isTurned={isLoginOpen}
              front={<QueueBoard session={session} startedAt={startedAt} onFinishGame={handleFinishGame} />}
              back={<LoginBoard isOpen={isLoginOpen} openKey={location.key} />}
            />
          </section>

          <NetDivider />

          <div className={styles.boxes}>
            <ServiceBox object={<SignUpClipboard />} title="The sign-up list, without the group chat mess">
              Share one link. Players add their own name, and take it off if they can’t come.
            </ServiceBox>
            <ServiceBox object={<QrStand />} title="Players check themselves in">
              Put the QR by the door. One scan and a name, and they’re in line.
            </ServiceBox>
            <ServiceBox
              object={<WallDisplay session={session} startedAt={startedAt} />}
              title="The next match is on the wall"
            >
              Open the display on any TV. It follows the courts live, so nobody has to ask when they play.
            </ServiceBox>
            <ServiceBox object={<BillReceipt />} title="Every game is already on the bill">
              Court fees and shuttle fees add themselves as people play. You just collect.
            </ServiceBox>
          </div>

          <section className={`${styles.zone} ${styles.end}`}>
            <Shuttlecock />
            <Racket />
            <h2 className={styles.title}>Run your next session on Qminton.</h2>
            <p>Organizer accounts are by invitation. Players never need one: they scan and play.</p>
            <Link to={loginLink} className={styles.key}>
              Log in as organizer
            </Link>
          </section>
        </main>
      </div>
    </div>
  );
}
