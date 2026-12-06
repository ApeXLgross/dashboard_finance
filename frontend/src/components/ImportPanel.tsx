import React, { useState } from "react";
import type { Transaction, TransactionType } from "../types";
import { CATEGORIES } from "../types";
import { keyOf } from "../lib/aggregate";
import { categorizeRows } from "../lib/ml/classifier";
import { transactionType } from "../lib/categorize";
import { getCurrency, isCurrency } from "../lib/format";
import { readStatement, StatementError } from "../lib/pdf";
import { useApp } from "../state";
import Icon from "./Icon";
import { Panel } from "./ui";

type QueueRow = Transaction & { id: string; duplicate?: boolean };

const INTRO = "PDFs are read on this device — nothing is uploaded. German, English, French, Spanish and Japanese statements are supported.";

export default function ImportPanel() {
  const { rows: ledger, categoryModel, memory, settings, setSettings, saveImported, notify } = useApp();
  const [queue, setQueue] = useState<QueueRow[]>([]);
  const [message, setMessage] = useState(INTRO);
  const [notes, setNotes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [locked, setLocked] = useState<{ file: File; rest: File[]; wrong: boolean } | null>(null);
  const [password, setPassword] = useState("");

  /** Reads files one after another; stops to ask when a PDF needs a password. */
  const importFiles = async (files: File[], passwordForFirst?: string) => {
    const pdfs = files.filter((file) => /\.pdf$/i.test(file.name) || file.type === "application/pdf");
    if (!pdfs.length) {
      if (files.length) notify("Choose PDF files.", "error");
      return;
    }
    setBusy(true);
    const found: QueueRow[] = [];
    const messages: string[] = [];
    const known = new Set(ledger.map(keyOf));
    let currency = getCurrency();
    try {
      for (let i = 0; i < pdfs.length; i += 1) {
        const file = pdfs[i];
        setMessage(`Reading ${file.name}${pdfs.length > 1 ? ` (${i + 1} of ${pdfs.length})` : ""}…`);
        try {
          const result = await readStatement(file, i === 0 ? passwordForFirst : undefined);
          const languageName = result.language === "ja" ? "Japanese" : "European";
          messages.push(`${file.name}: ${result.transactions.length} rows · ${languageName} format${result.currency ? ` · ${result.currency}` : ""}${result.card ? " · card statement" : ""}`);
          messages.push(...result.warnings.map((warning) => `${file.name}: ${warning}`));
          if (result.currency && isCurrency(result.currency) && result.currency !== currency) {
            if (!ledger.length && !found.length) {
              currency = result.currency;
              setSettings({ ...settings, currency });
              messages.push(`Your ledger currency was set to ${currency} to match this statement.`);
            } else {
              messages.push(`${file.name} is in ${result.currency}, but your ledger is in ${currency}. Amounts are not converted — import statements in one currency only.`);
            }
          }
          const categorized = categorizeRows(result.transactions, categoryModel, memory).map((row) => {
            const duplicate = known.has(keyOf(row));
            known.add(keyOf(row));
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
            setQueue((current) => [...current, ...found]);
            setNotes((current) => [...current, ...messages]);
            setLocked({ file, rest: pdfs.slice(i + 1), wrong: error.code === "wrong-password" });
            setMessage(`${file.name} is password protected. Enter the password to continue.`);
            return;
          }
          const text = `${file.name}: ${(error as Error).message}`;
          messages.push(text);
          notify(text, "error");
        }
      }
      setQueue((current) => [...current, ...found]);
      setNotes((current) => [...current, ...messages]);
      const review = found.filter((row) => row.needsReview).length;
      const duplicates = found.filter((row) => row.duplicate).length;
      setMessage(found.length
        ? `${found.length} rows found${review ? ` · ${review} to review (highlighted)` : ""}${duplicates ? ` · ${duplicates} already in your ledger (will be skipped)` : ""}. Check them, then save.`
        : "No transactions were recognized. Check the notes below.");
    } finally {
      setBusy(false);
    }
  };

  const unlock = () => {
    if (!locked) return;
    const { file, rest } = locked;
    setLocked(null);
    const value = password;
    setPassword("");
    importFiles([file, ...rest], value);
  };

  const update = (id: string, patch: Partial<Transaction>) =>
    setQueue((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  const save = () => {
    const valid = queue.filter((row) => row.date && row.description && Number.isFinite(row.amount));
    const added = saveImported(valid.map(({ needsReview, duplicate: _duplicate, ...row }) => ({ ...row, ...(needsReview ? { needsReview } : {}) })));
    setQueue([]);
    setNotes([]);
    setMessage(`${added} new transactions saved${valid.length - added ? ` · ${valid.length - added} duplicates skipped` : ""}.`);
    notify(`${added} transactions added to your ledger.`, "success");
  };

  const discard = () => {
    setQueue([]);
    setNotes([]);
    setMessage(INTRO);
  };

  return (
    <Panel eyebrow="IMPORT" title="Add bank or card statements" subtitle={message}>
      <label
        className={`dropzone ${dragging ? "dragging" : ""} ${busy ? "busy" : ""}`}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); if (!busy) importFiles([...event.dataTransfer.files]); }}
      >
        <input type="file" accept="application/pdf,.pdf" multiple disabled={busy} onChange={(event) => { importFiles([...(event.target.files || [])]); event.target.value = ""; }} />
        <Icon name="upload" size={30} />
        <strong>{busy ? "Reading PDF…" : "Choose or drop PDF statements"}</strong>
        <span>Several files at once · up to 30 MB each · works offline</span>
      </label>

      {locked && (
        <form className="add-row password-row" onSubmit={(event) => { event.preventDefault(); unlock(); }}>
          <input type="password" autoFocus value={password} onChange={(event) => setPassword(event.target.value)}
            placeholder={locked.wrong ? "Wrong password — try again" : `Password for ${locked.file.name}`} aria-label="PDF password" autoComplete="off" />
          <button className="button primary small" type="submit" disabled={!password}><Icon name="lock" size={14} />Open</button>
          <button className="button ghost small" type="button" onClick={() => { const rest = locked.rest; setLocked(null); if (rest.length) importFiles(rest); else setMessage(INTRO); }}>Skip</button>
        </form>
      )}

      {notes.length > 0 && (
        <ul className="import-notes">
          {notes.map((note, index) => <li key={index}>{note}</li>)}
        </ul>
      )}

      {queue.length > 0 && (
        <>
          <div className="review-table">
            <table>
              <thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Category</th><th>Type</th><th>Confidence</th><th /></tr></thead>
              <tbody>
                {queue.map((row) => (
                  <tr key={row.id} className={`${row.needsReview ? "needs-review" : ""} ${row.duplicate ? "duplicate" : ""}`} title={row.duplicate ? "Already in your ledger — will be skipped" : undefined}>
                    <td><input type="date" value={row.date} onChange={(e) => update(row.id, { date: e.target.value })} /></td>
                    <td><input value={row.description} onChange={(e) => update(row.id, { description: e.target.value })} /></td>
                    <td><input type="number" step="any" inputMode="decimal" value={row.amount} onChange={(e) => update(row.id, { amount: Number(e.target.value) })} /></td>
                    <td>
                      <select value={String(row.category || "Uncategorized")} onChange={(e) => update(row.id, { category: e.target.value, categorySource: "user", confidence: 1, needsReview: false })}>
                        {CATEGORIES.map((category) => <option key={category}>{category}</option>)}
                      </select>
                    </td>
                    <td>
                      <select value={row.type || "auto"} onChange={(e) => update(row.id, { type: e.target.value === "auto" ? undefined : (e.target.value as TransactionType) })}>
                        <option value="auto">Auto</option>
                        <option value="expense">Expense</option>
                        <option value="income">Income</option>
                        <option value="transfer">Transfer</option>
                      </select>
                    </td>
                    <td><span className={`confidence ${(row.confidence ?? 0) < 0.6 ? "low" : ""}`}>{row.duplicate ? "dup" : `${Math.round((row.confidence ?? 0) * 100)}%`}</span></td>
                    <td><button className="icon-button" aria-label="Remove row" onClick={() => setQueue((rows) => rows.filter((item) => item.id !== row.id))}><Icon name="close" size={16} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="sheet-actions">
            <button className="button ghost" onClick={discard}>Discard</button>
            <button className="button primary" onClick={save}><Icon name="check" size={16} />Save {queue.filter((row) => !row.duplicate).length} rows</button>
          </div>
        </>
      )}
    </Panel>
  );
}
