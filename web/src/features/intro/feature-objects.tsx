import { QRCodeSVG } from "qrcode.react";

import { useElapsedTime } from "@/features/courts/use-elapsed-time";
import styles from "@/features/intro/intro.module.css";
import { describeMatch, pickNextFour, type SamplePlayer, type SampleSession } from "@/features/intro/sample-session";

// The four things in the service boxes. All sample data.

export function SignUpClipboard() {
  return (
    <div className={styles.clip}>
      <div className={styles.jaw} />
      <div className={styles.sheet}>
        <b>Friday, 6:00 PM</b>
        <ol>
          <li>Ana</li>
          <li>Ben</li>
          <li>
            <s>Carlo</s>
          </li>
          <li>Dina</li>
          <li>Enzo</li>
          <li>Faye</li>
          <li>Gus</li>
        </ol>
      </div>
    </div>
  );
}

// A sample code: it only opens this page, not a real queue.
export function QrStand() {
  return (
    <div className={styles.stand}>
      <div className={styles.card}>
        Scan to join
        <QRCodeSVG value={window.location.origin} title="Sample QR code" bgColor="transparent" fgColor="#1b1f24" />
      </div>
      <div className={styles.foot} />
    </div>
  );
}

function TvTeam({ players }: { players: SamplePlayer[] }) {
  return (
    <div>
      {players.map((player) => (
        <span key={player.name}>{player.name}</span>
      ))}
    </div>
  );
}

// The public display: same court as the queue board at the top of the page.
export function WallDisplay({ session, startedAt }: { session: SampleSession; startedAt: string }) {
  const elapsed = useElapsedTime(startedAt);
  return (
    <div className={styles.tv}>
      <div className={styles.screen}>
        <div className={styles.row}>
          <span>Court 1</span>
          <span>Playing for {elapsed}</span>
        </div>
        <div className={styles.mini}>
          <TvTeam players={session.court.slice(0, 2)} />
          <TvTeam players={session.court.slice(2)} />
        </div>
        <p className={styles.next}>
          <b>Up next:</b> {describeMatch(pickNextFour(session))}
        </p>
      </div>
      <em>Qminton</em>
    </div>
  );
}

const RECEIPT_LINES = [
  { label: "Court fee", amount: "₱50" },
  { label: "Game 1", amount: "₱35" },
  { label: "Game 4", amount: "₱35" },
  { label: "Game 9", amount: "₱35" },
  { label: "Total", amount: "₱155", isTotal: true },
  { label: "GCash", amount: "₱155" },
  { label: "Balance", amount: "₱0" },
];

export function BillReceipt() {
  return (
    <div className={styles.receipt}>
      <div className={styles.slip}>
        <h3>Ana</h3>
        <ul>
          {RECEIPT_LINES.map((line) => (
            <li key={line.label} className={line.isTotal ? styles.sum : undefined}>
              <span>{line.label}</span>
              <span>{line.amount}</span>
            </li>
          ))}
        </ul>
        <div className={styles.blank} />
      </div>
      <div className={styles.stamp}>Paid</div>
    </div>
  );
}
