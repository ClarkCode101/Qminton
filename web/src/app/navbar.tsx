import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";

import { NAV_TABS, type NavTab } from "@/app/nav-tabs";
import styles from "@/app/navbar.module.css";
import "@/components/skeu-fonts.css";
import { useAuth } from "@/features/auth/auth-context";
import { useSignOut } from "@/features/auth/use-sign-out";
import { DisplayQrDialog } from "@/features/display/display-qr";
import { CreateQueueDialog, DeleteQueueDialog } from "@/features/queues/queue-dialogs";
import { QueueSwitcherPanel } from "@/features/queues/queue-switcher-panel";
import { EditQueueDialog } from "@/features/queues/rename-queue-dialog";
import { getQueueDisplayPath, getQueuePath } from "@/lib/routes";
import type { QueueSummary } from "@/services/queues";

// Extra button on the bar (the Courts tab adds Players, Match log, Most wins).
export interface NavAction {
  label: string;
  // Longer name for screen readers.
  ariaLabel: string;
  // Paths of a 24 x 24 outline icon.
  icon: ReactNode;
  onSelect: () => void;
  hideOnPhone?: boolean;
}

// Extra row inside More.
export interface NavMenuItem {
  label: string;
  onSelect: () => void;
  tone?: "default" | "danger";
  disabled?: boolean;
  phoneOnly?: boolean;
}

interface Props {
  // null on the empty home workspace and on the landing page (no queue open).
  queueId: string | null;
  // Leave both out on pages without tabs (landing): a "All Queues" label shows instead.
  activeTab?: NavTab;
  onTabChange?: (tab: NavTab) => void;
  actions?: NavAction[];
  menuItems?: NavMenuItem[];
}

function ShortcutIcon({ children }: { children: ReactNode }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 shrink-0 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      {children}
    </svg>
  );
}

const shortcutRowClass =
  "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 cursor-pointer";

const groupLabelClass = "px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500";

// Floating bottom navbar (ported from the old Navbar): queue list, tabs, shortcuts.
// A black control panel since 2026-11-24 (owner's skeuomorphic design). Each icon
// has its name under it: clear on touch screens, where a hover label never shows.
// New in Qminton: "Log out" in More, because there is now a login.
// More menu redesigned 2026-10-21 (owner): "Public display" group (Open display,
// Show QR code: players follow the courts on their phone), then who is signed in
// + Log out. "Landing" left out: the Queues popup has "See all queues".
export function Navbar({ queueId, activeTab, onTabChange, actions = [], menuItems = [] }: Props) {
  const navigate = useNavigate();
  const { signOut, isSigningOut } = useSignOut();
  const email = useAuth().session?.user.email;
  const [showQueueList, setShowQueueList] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showNewQueue, setShowNewQueue] = useState(false);
  const [showDisplayQr, setShowDisplayQr] = useState(false);
  const [queuePendingDeletion, setQueuePendingDeletion] = useState<{ id: string; name: string } | null>(null);
  const [queueToEdit, setQueueToEdit] = useState<QueueSummary | null>(null);
  const navRef = useRef<HTMLDivElement | null>(null);

  const closePopups = () => {
    setShowQueueList(false);
    setShowShortcuts(false);
  };

  // Click outside or press Escape: close the popups.
  useEffect(() => {
    if (!showQueueList && !showShortcuts) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!navRef.current?.contains(event.target as Node)) closePopups();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closePopups();
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showQueueList, showShortcuts]);

  const openQueue = (nextQueueId: string) => {
    closePopups();
    navigate(getQueuePath(nextQueueId));
  };

  const handleQueueDeleted = (deletedQueueId: string) => {
    // Deleting the queue you're looking at sends you home, like the old app.
    if (deletedQueueId === queueId) {
      closePopups();
      navigate("/");
    }
  };

  return (
    <>
      {queuePendingDeletion && (
        <DeleteQueueDialog
          queue={queuePendingDeletion}
          onClose={() => setQueuePendingDeletion(null)}
          onDeleted={() => handleQueueDeleted(queuePendingDeletion.id)}
        />
      )}

      {showDisplayQr && queueId && <DisplayQrDialog queueId={queueId} onClose={() => setShowDisplayQr(false)} />}

      {queueToEdit && <EditQueueDialog queue={queueToEdit} onClose={() => setQueueToEdit(null)} />}

      {showNewQueue && (
        <CreateQueueDialog
          onClose={() => {
            setShowNewQueue(false);
            closePopups();
          }}
        />
      )}

      <nav className="app-bottom-nav fixed inset-x-0 z-40 px-4 sm:px-6" aria-label="Main">
        <div className="flex justify-center">
          <div
            ref={navRef}
            className={styles.console}
          >
            <button
              type="button"
              onClick={() => {
                setShowShortcuts(false);
                setShowQueueList((current) => !current);
              }}
              className={styles.icon}
              aria-label="Queues: show queue list"
              aria-expanded={showQueueList}
              aria-haspopup="menu"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 6.75h11.25M8.25 12h11.25M8.25 17.25h11.25M4.5 6.75h.008v.008H4.5V6.75ZM4.5 12h.008v.008H4.5V12ZM4.5 17.25h.008v.008H4.5v-.008Z" />
              </svg>
              <span aria-hidden="true">Queues</span>
            </button>

            {showQueueList && (
              <QueueSwitcherPanel
                currentQueueId={queueId}
                onOpenQueue={openQueue}
                onNewQueue={() => setShowNewQueue(true)}
                onEditQueue={setQueueToEdit}
                onDeleteQueue={setQueuePendingDeletion}
              />
            )}

            {activeTab && onTabChange ? (
              <div className={styles.tabs}>
                {NAV_TABS.map((tab) => (
                  <button key={tab.id} type="button" onClick={() => onTabChange(tab.id)} aria-current={activeTab === tab.id ? "page" : undefined}>
                    {tab.label}
                  </button>
                ))}
              </div>
            ) : (
              // Plain page title, styled so it doesn't look like a tab you can tap.
              <p className={styles.title}>All Queues</p>
            )}

            {actions.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={() => {
                  closePopups();
                  action.onSelect();
                }}
                aria-label={action.ariaLabel}
                className={`${styles.icon} ${action.hideOnPhone ? styles.hideOnPhone : ""}`}
              >
                <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {action.icon}
                </svg>
                <span aria-hidden="true">{action.label}</span>
              </button>
            ))}

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowQueueList(false);
                  setShowShortcuts((current) => !current);
                }}
                className={styles.icon}
                aria-label="More: open shortcuts"
                aria-expanded={showShortcuts}
                aria-haspopup="menu"
              >
                {/* "⋯" = more options, the same symbol as the other menus in the app. */}
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                  <circle cx="4.5" cy="10" r="1.6" />
                  <circle cx="10" cy="10" r="1.6" />
                  <circle cx="15.5" cy="10" r="1.6" />
                </svg>
                <span aria-hidden="true">More</span>
              </button>

              {showShortcuts && (
                <div className="queue-list-panel absolute bottom-[calc(100%+0.75rem)] right-0 z-50 max-h-[calc(100dvh-7.5rem)] w-60 overflow-y-auto rounded-3xl border border-sky-200 bg-white p-2 shadow-[0_20px_40px_rgba(14,116,144,0.16)]">
                  {/* No queue open (landing / empty home): only the account part. */}
                  {queueId && (
                    <div role="group" aria-labelledby="more-display-label" className="border-b border-sky-100 pb-2">
                      <p id="more-display-label" className={groupLabelClass}>
                        Public display
                      </p>
                      <Link
                        to={getQueueDisplayPath(queueId)}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => setShowShortcuts(false)}
                        className={shortcutRowClass}
                      >
                        <ShortcutIcon>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                        </ShortcutIcon>
                        <span className="flex-1">Open display</span>
                        <span className="text-[11px] font-medium text-slate-400">New tab</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setShowShortcuts(false);
                          setShowDisplayQr(true);
                        }}
                        className={shortcutRowClass}
                      >
                        <ShortcutIcon>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75h6v6h-6v-6Zm10.5 0h6v6h-6v-6Zm-10.5 10.5h6v6h-6v-6Z" />
                          <path strokeLinecap="round" strokeLinejoin="round" d="M14.25 14.25h2.25v2.25h-2.25zM18 18h2.25v2.25H18zM18 14.25h2.25M14.25 18v2.25" />
                        </ShortcutIcon>
                        Show QR code
                      </button>
                    </div>
                  )}

                  {menuItems.length > 0 && (
                    <div role="group" aria-labelledby="more-queue-label" className="border-b border-sky-100 py-2">
                      <p id="more-queue-label" className={groupLabelClass}>
                        This queue
                      </p>
                      {menuItems.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          disabled={item.disabled}
                          onClick={() => {
                            setShowShortcuts(false);
                            item.onSelect();
                          }}
                          className={`${shortcutRowClass} ${item.tone === "danger" ? "text-rose-600!" : ""} ${item.phoneOnly ? styles.phoneOnly : ""}`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className={queueId ? "pt-2" : undefined}>
                    {email && (
                      <p className="px-3 pb-1 pt-1 text-xs text-slate-500">
                        Signed in as
                        <span className="block truncate font-semibold text-slate-700" title={email}>
                          {email}
                        </span>
                      </p>
                    )}
                    <button type="button" onClick={() => void signOut()} disabled={isSigningOut} className={shortcutRowClass}>
                      <ShortcutIcon>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15M12 9l-3 3m0 0 3 3m-3-3h12.75" />
                      </ShortcutIcon>
                      {isSigningOut ? "Logging out…" : "Log out"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </nav>
    </>
  );
}
