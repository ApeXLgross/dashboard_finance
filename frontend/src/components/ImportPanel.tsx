import React, { useEffect, useState } from "react";
import type { Transaction } from "../types";
import { keyOf } from "../lib/aggregate";
import { categorizeRows } from "../lib/ml/classifier";
import { transactionType } from "../lib/categorize";
import { getCurrency, isCurrency } from "../lib/format";
import { readStatement, StatementError } from "../lib/pdf";
import { describePages } from "../lib/pdf/parse";
import { useApp } from "../state";
import Icon from "./Icon";
import { Panel } from "./ui";

type FoundRow = Transaction & { id: string; duplicate?: boolean };

const INTRO = "Statements are read on this device — nothing is uploaded. German, English, French, Spanish and Japanese PDFs work.";

/**
 * Statement import, as simple as loading the demo: choose PDFs and the transactions are added
 * straight away. Rows with a real problem are marked "Check" and can be fixed in Activity.
 * `embedded` renders it without its own card (inside the "Add statements" sheet).
 */
export default function ImportPanel({ embedded = false, onQueueChange, onSaved }: {
  embedded?: boolean;
  /** Reports when reading or a password prompt is in progress, so the sheet is not closed by accident. */
  onQueueChange?: (count: number) => void;
  onSaved?: () => void;
} = {}) {
  const { rows: ledger, categoryModel, memory, settings, setSettings, saveImported, notify } = useApp();
  const [message, setMessage] = useState(INTRO);
  const [notes, setNotes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  /** A PDF that needs a password; rows already read from earlier files wait in `pending`. */
  const [locked, setLocked] = useState<{ file: File; rest: File[]; wrong: boolean; pending: FoundRow[]; notes: string[] } | null>(null);
  const [password, setPassword] = useState("");
  useEffect(() => { onQueueChange?.(busy || locked ? 1 : 0); }, [busy, locked, onQueueChange]);

  /** Adds what was found to the ledger and reports it in one short message. */
  const finish = (found: FoundRow[], messages: string[]) => {
    setNotes(messages);
    if (!found.length) {
      setMessage("No transactions were recognized in this PDF. Is it a bank or card statement downloaded from online banking (not a scan or photo)?");
      return;
    }
    const fresh = found.filter((row) => !row.duplicate && row.date && row.description && Number.isFinite(row.amount));
    if (!fresh.length) {
      setMessage(`All ${found.length} transactions in this statement are already in your ledger.`);
      return;
    }
    const added = saveImported(fresh.map(({ duplicate: _duplicate, ...row }) => row));
    const check = fresh.filter((row) => row.needsReview).length;
    const skipped = found.length - added;
    const currencyWarning = messages.find((note) => note.includes("not converted"));
    const locations = messages.filter((note) => note.includes(": transactions found on page"));
    const where = locations.length === 1 ? locations[0].split(": transactions ")[1] : "";
    notify([
      `${added} transactions added`,
      where,
      check ? `${check} marked “Check” in Activity` : "",
      skipped ? `${skipped} already imported` : "",
      currencyWarning ? "different currency — see More → Settings" : "",
    ].filter(Boolean).join(" · "), currencyWarning ? "error" : "success");
    setMessage(INTRO);
    setNotes([]);
    onSaved?.();
  };

  /** Reads files one after another; stops to ask when a PDF needs a password. */
  const importFiles = async (files: File[], passwordForFirst?: string, carried: FoundRow[] = [], carriedNotes: string[] = []) => {
    const pdfs = files.filter((file) => /\.pdf$/i.test(file.name) || file.type === "application/pdf");
    if (!pdfs.length) {
      if (files.length) notify("Choose PDF files.", "error");
      else if (carried.length) finish(carried, carriedNotes);
      return;
    }
    setBusy(true);
    const found: FoundRow[] = [...carried];
    const messages: string[] = [...carriedNotes];
    // Already in the ledger, or already read from another file of this import.
    const known = new Set(ledger.map(keyOf));
    const fromFile = new Map<string, string | undefined>();
    found.forEach((row) => fromFile.set(keyOf(row), row.sourceFile));
    let currency = getCurrency();
    try {
      for (let i = 0; i < pdfs.length; i += 1) {
        const file = pdfs[i];
        setMessage(`Reading ${file.name}${pdfs.length > 1 ? ` (${i + 1} of ${pdfs.length})` : ""}…`);
        try {
          const result = await readStatement(file, i === 0 ? passwordForFirst : undefined);
          if (result.foundOnPages.length) {
            // Tell the user where in the PDF the transactions were, so skipped summary pages are not a surprise.
            const plural = result.foundOnPages.length > 1 ? "s" : "";
            messages.push(`${file.name}: transactions found on page${plural} ${describePages(result.foundOnPages)} of ${result.pages}`);
          }
          messages.push(...result.warnings.map((warning) => `${file.name}: ${warning}`));
          if (result.currency && isCurrency(result.currency) && result.currency !== currency) {
            if (!ledger.length && !found.length) {
              currency = result.currency;
              setSettings({ ...settings, currency });
            } else {
              messages.push(`${file.name} is in ${result.currency}, but your ledger is in ${currency}. Amounts are not converted — import statements in one currency only.`);
            }
          }
          const categorized = categorizeRows(result.transactions, categoryModel, memory).map((row) => {
            const key = keyOf(row);
            const duplicate = known.has(key) || (fromFile.has(key) && fromFile.get(key) !== row.sourceFile);
            if (!fromFile.has(key)) fromFile.set(key, row.sourceFile);
            return {
              ...row,
              id: crypto.randomUUID(),
              ...(duplicate ? { duplicate: true } : {}),
              ...(transactionType(row, settings) === "transfer" ? { type: "transfer" as const } : {}),
            };
          });
          found.push(...categorized);
        } catch (error) {
          if (error instanceof StatementError && (error.code === "password" || error.code === "wrong-password")) {
            setLocked({ file, rest: pdfs.slice(i + 1), wrong: error.code === "wrong-password", pending: found, notes: messages });
            setMessage(`${file.name} is protected with a password. Enter it to continue.`);
            return;
          }
          messages.push(`${file.name}: ${(error as Error).message}`);
        }
      }
      finish(found, messages);
    } finally {
      setBusy(false);
    }
  };

  const unlock = () => {
    if (!locked) return;
    const { file, rest, pending, notes: pendingNotes } = locked;
    setLocked(null);
    const value = password;
    setPassword("");
    importFiles([file, ...rest], value, pending, pendingNotes);
  };

  const skip = () => {
    if (!locked) return;
    const { rest, pending, notes: pendingNotes } = locked;
    setLocked(null);
    setPassword("");
    importFiles(rest, undefined, pending, pendingNotes);
  };

  const body = (
    <>
      {embedded && <p className="import-message">{message}</p>}
      <label
        className={`dropzone ${dragging ? "dragging" : ""} ${busy ? "busy" : ""}`}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); if (!busy) importFiles([...event.dataTransfer.files]); }}
      >
        <input type="file" accept="application/pdf,.pdf" multiple disabled={busy || !!locked} onChange={(event) => { importFiles([...(event.target.files || [])]); event.target.value = ""; }} />
        {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="upload" size={30} />}
        <strong>{busy ? "Reading your statement…" : "Choose PDF statements"}</strong>
        <span>From Files, iCloud Drive or Downloads · several at once · works offline</span>
      </label>

      {locked && (
        <form className="add-row password-row" onSubmit={(event) => { event.preventDefault(); unlock(); }}>
          <input type="password" autoFocus value={password} onChange={(event) => setPassword(event.target.value)}
            placeholder={locked.wrong ? "Wrong password — try again" : `Password for ${locked.file.name}`} aria-label="PDF password" autoComplete="off" />
          <button className="button primary small" type="submit" disabled={!password}><Icon name="lock" size={14} />Open</button>
          <button className="button ghost small" type="button" onClick={skip}>Skip</button>
        </form>
      )}

      {notes.length > 0 && (
        <ul className="import-notes">
          {notes.map((note, index) => <li key={index}>{note}</li>)}
        </ul>
      )}
    </>
  );
  if (embedded) return <div className="import-sheet">{body}</div>;
  return <Panel eyebrow="IMPORT" title="Add bank or card statements" subtitle={message}>{body}</Panel>;
}
