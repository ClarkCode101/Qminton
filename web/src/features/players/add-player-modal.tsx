import { useRef, useState, type ClipboardEvent } from "react";

import { ClipboardDialog, DialogButtons } from "@/components/clipboard-dialog";
import frame from "@/components/clipboard-dialog.module.css";
import skeu from "@/components/skeu.module.css";
import { CheckInPanel } from "@/features/check-in/check-in-panel";
import { MAX_PLAYER_NAME_LENGTH, parseBulkNames } from "@/features/players/bulk-names";
import styles from "@/features/players/players.module.css";
import { SkillKeys } from "@/features/players/skill-picker";
import type { NewPlayer, SkillLevel } from "@/services/players";

interface Props {
  // Names of players already in the queue, to flag repeats before saving.
  existingNames: string[];
  // Should throw if saving fails; the modal then stays open with the list.
  onAdd: (players: NewPlayer[]) => Promise<void>;
  // For the "QR check-in" tab (players add themselves).
  queueId: string;
  onClose: () => void;
  // "signups" = adding to a planned session's sign-up list: no QR tab (the
  // share card already has the link) and repeats read "Already on the list".
  target?: "queue" | "signups";
}

interface Entry {
  name: string;
  skill: SkillLevel;
}

// "Add Players": one way for 1 or 30 players (replaces the old Single / Bulk
// tabs). Type a name + Enter, or paste a list; everyone waits in a list where
// skills can be set, then one button adds them all. Names already in the queue
// or too long are flagged and left out. A second tab shows the QR players can
// scan to add themselves (owner's addition). A sign-in sheet on a clipboard.
export function AddPlayerModal({ existingNames, queueId, onAdd, onClose, target = "queue" }: Props) {
  const forSignups = target === "signups";
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [draft, setDraft] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  // Skill for the name being typed (and the next ones), picked under the name box.
  const [defaultSkill, setDefaultSkill] = useState<SkillLevel>("beginner");
  const [notice, setNotice] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  // Two ways to add: type names here, or let players check in with a QR code.
  const [tab, setTab] = useState<"type" | "qr">("type");

  const inQueue = new Set(existingNames.map((name) => name.toLowerCase()));
  const problem = (entry: Entry): string | null => {
    if (inQueue.has(entry.name.toLowerCase())) return forSignups ? "Already on the list" : "Already in the queue";
    if (entry.name.length > MAX_PLAYER_NAME_LENGTH) return `Too long (max ${MAX_PLAYER_NAME_LENGTH} characters)`;
    return null;
  };
  const addable = entries.filter((entry) => problem(entry) === null);
  // Name(s) still in the box, not yet in the list: they count when pressing Add.
  const listedNames = new Set(entries.map((entry) => entry.name.toLowerCase()));
  const typed: Entry[] = parseBulkNames(draft)
    .filter((name) => !listedNames.has(name.toLowerCase()))
    .map((name) => ({ name, skill: defaultSkill }));
  const typedAddable = typed.filter((entry) => problem(entry) === null);
  const addCount = addable.length + typedAddable.length;
  // Owner (2026-10-21): nothing is added while a name has a problem (already
  // in, or too long). Fix or remove those first, so nobody is skipped unseen.
  const problemEntries = entries.filter((entry) => problem(entry) !== null);
  const blocked = problemEntries.length > 0 || typed.some((entry) => problem(entry) !== null);
  const duplicateCount = problemEntries.filter((entry) => inQueue.has(entry.name.toLowerCase())).length;
  const removeProblems = () => setEntries((current) => current.filter((entry) => problem(entry) === null));
  const sameSkill = entries.length > 0 && entries.every((entry) => entry.skill === entries[0].skill) ? entries[0].skill : null;

  // Adds names to the list (one typed name or a pasted list); returns the new list.
  const addNames = (text: string): Entry[] => {
    const names = parseBulkNames(text);
    if (names.length === 0) return entries;
    const listed = new Set(entries.map((entry) => entry.name.toLowerCase()));
    const fresh = names.filter((name) => !listed.has(name.toLowerCase()));
    const repeated = names.length - fresh.length;
    setNotice(repeated > 0 ? `${repeated === 1 ? "1 name is" : `${repeated} names are`} already in the list.` : null);
    const next = [...entries, ...fresh.map((name) => ({ name, skill: defaultSkill }))];
    setEntries(next);
    setDraft("");
    return next;
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData("text");
    // A pasted list (several lines) goes straight into the list.
    if (text.includes("\n")) {
      event.preventDefault();
      addNames(text);
    }
  };

  const setAll = (skill: SkillLevel) => {
    setEntries((current) => current.map((entry) => ({ ...entry, skill })));
  };

  const submit = async () => {
    // A name still in the box counts too, with the skill picked under it. It is
    // saved directly (not shown in the list first), so nothing flickers.
    const players = [...addable, ...typedAddable];
    if (blocked) return;
    if (players.length === 0) {
      inputRef.current?.focus();
      return;
    }
    setIsSaving(true);
    try {
      await onAdd(players);
    } catch {
      // The caller already showed a toast; keep the list.
    } finally {
      setIsSaving(false);
    }
  };

  const submitLabel = `Add ${addCount > 0 ? `${addCount} ` : ""}player${addCount === 1 ? "" : "s"}`;

  const isQr = tab === "qr" && !forSignups;

  return (
    // No close on a tap outside: only ✕, Cancel or Esc, so typed names aren't lost.
    <ClipboardDialog
      title={forSignups ? "Add to the list" : "Add players"}
      closeLabel="Close add players"
      busy={isSaving}
      onClose={onClose}
      maxWidth={620}
      bare
      inFront
      footer={
        isQr ? (
          <button type="button" onClick={onClose} className={`${skeu.key} ${frame.key}`}>
            Done
          </button>
        ) : (
          <DialogButtons
            busy={isSaving}
            disabled={addCount === 0 || blocked}
            tone="blue"
            label={submitLabel}
            busyLabel="Adding..."
            onCancel={onClose}
            onConfirm={() => void submit()}
          />
        )
      }
    >
      {!forSignups && (
        <div role="tablist" aria-label="How to add players" className={frame.dividers}>
          {(
            [
              ["type", "Type names"],
              ["qr", "QR check-in"],
            ] as const
          ).map(([value, label]) => (
            <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)} disabled={isSaving}>
              {label}
            </button>
          ))}
        </div>
      )}

      {isQr ? (
        <div className={frame.scroll}>
          <CheckInPanel queueId={queueId} />
        </div>
      ) : (
        <>
          {/* [Name] [skill] [+] on one line; on phones the skill goes under the name. */}
          <form
            noValidate
            className={styles.addBar}
            onSubmit={(event) => {
              event.preventDefault();
              addNames(draft);
              inputRef.current?.focus();
            }}
          >
            <div className={styles.write}>
              <input
                ref={inputRef}
                type="text"
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setNotice(null);
                }}
                onPaste={handlePaste}
                aria-label="Player name"
                placeholder="Name"
                autoComplete="off"
                autoFocus
              />
            </div>
            <SkillKeys value={defaultSkill} onChange={setDefaultSkill} label="Skill level for the next player" />
            <button type="submit" disabled={!draft.trim()} aria-label="Add to list" title="Add to list (Enter)" className={`${skeu.key} ${frame.key} ${styles.plus}`}>
              +
            </button>
          </form>
          {notice ? (
            <p role="status" className={styles.notice}>
              {notice}
            </p>
          ) : (
            // The one hint kept (owner): many names can be added at once.
            <p className={styles.hint}>Adding many? Paste a list of names, one per line.</p>
          )}

          {entries.length > 0 && (
            <>
              <div className={styles.setAll}>
                <span>To add: {entries.length}</span>
                {entries.length >= 2 && (
                  <>
                    <span>Set all</span>
                    <SkillKeys value={sameSkill} onChange={setAll} label="Skill level for everyone" />
                  </>
                )}
              </div>
              <ol className={styles.signIn}>
                {entries.map((entry, index) => {
                  const issue = problem(entry);
                  return (
                    <li key={entry.name.toLowerCase()} className={issue ? styles.bad : ""}>
                      <i>{index + 1}</i>
                      <strong>{entry.name}</strong>
                      {issue ? (
                        <em>{issue}</em>
                      ) : (
                        <SkillKeys
                          value={entry.skill}
                          onChange={(skill) =>
                            setEntries((current) => current.map((item) => (item.name === entry.name ? { ...item, skill } : item)))
                          }
                          label={`Skill level for ${entry.name}`}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => setEntries((current) => current.filter((item) => item.name !== entry.name))}
                        aria-label={`Remove ${entry.name} from the list`}
                        className={styles.remove}
                      >
                        ✕
                      </button>
                    </li>
                  );
                })}
              </ol>
            </>
          )}

          {problemEntries.length > 0 && (
            <div role="alert" className={styles.warning}>
              <p>
                {duplicateCount === problemEntries.length
                  ? `${problemEntries.length} ${problemEntries.length === 1 ? "name is" : "names are"} already ${forSignups ? "on the list" : "in the queue"}.`
                  : `${problemEntries.length} ${problemEntries.length === 1 ? "name needs" : "names need"} fixing.`}
              </p>
              <button type="button" onClick={removeProblems} className={`${skeu.key} ${styles.small}`}>
                {problemEntries.length === 1 ? "Remove it" : "Remove them"}
              </button>
            </div>
          )}
        </>
      )}
    </ClipboardDialog>
  );
}
