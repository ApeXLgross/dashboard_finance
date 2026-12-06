import React, { useMemo, useState } from "react";
import type { Transaction, TransactionType } from "../types";
import { CATEGORIES } from "../types";
import { kindOf } from "../lib/aggregate";
import { displayName, merchantKey } from "../lib/categorize";
import { currencySymbol, money, fullDate } from "../lib/format";
import { useApp } from "../state";
import { CategoryIcon } from "./AppIcon";
import Icon from "./Icon";
import { Sheet } from "./ui";

const SOURCE_LABEL = { rule: "Recognised from the description", learned: "Learned from your earlier choices", memory: "Your rule for this merchant", user: "You" } as const;

export default function TransactionModal({ row, onClose }: { row: Transaction; onClose: () => void }) {
  const { rows, updateTransaction, deleteTransaction, notify } = useApp();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draft, setDraft] = useState({
    date: row.date,
    description: row.description,
    amount: String(row.amount),
    category: String(row.category || "Uncategorized"),
    type: (row.autoType ? "auto" : kindOf(row)) as TransactionType | "auto",
  });
  const [applyToSimilar, setApplyToSimilar] = useState(true);
  const similar = useMemo(() => {
    const key = merchantKey(row.description);
    return key ? rows.filter((item) => item.id !== row.id && merchantKey(item.description) === key) : [];
  }, [rows, row]);
  const categoryChanged = draft.category !== (row.category || "Uncategorized");
  const kind = kindOf(row);

  const save = () => {
    const amount = Number(draft.amount);
    if (!draft.date || !draft.description.trim() || !Number.isFinite(amount)) {
      notify("Date, description, and a valid amount are required.", "error");
      return;
    }
    updateTransaction(row.id!, {
      date: draft.date,
      description: draft.description.trim(),
      amount,
      category: draft.category,
      type: draft.type === "auto" ? undefined : draft.type,
    }, categoryChanged && applyToSimilar);
    notify(categoryChanged && applyToSimilar && similar.length ? `Saved. ${similar.length} similar transactions updated and the rule was learned.` : "Transaction saved.", "success");
    onClose();
  };

  return (
    <Sheet title={editing ? "Edit transaction" : "Transaction"} onClose={onClose}>
      <div className="tx-detail-head">
        <CategoryIcon category={kind === "transfer" ? "Transfer" : row.category} size={56} />
        <div>
          <h3>{displayName(row.description)}</h3>
          <small className="muted full-description">{row.description}</small>
          <strong className={kind === "transfer" ? "muted" : row.amount < 0 ? "negative" : "positive"}>{money.format(row.amount)}</strong>
        </div>
      </div>

      {!editing ? (
        <>
          <dl className="detail-grid">
            <div><dt>Date</dt><dd>{fullDate(row.date)}</dd></div>
            <div><dt>Type</dt><dd>{kind === "transfer" ? "Own-account transfer" : kind === "income" ? "Income" : "Expense"}{row.autoType ? " · auto" : ""}</dd></div>
            <div><dt>Category</dt><dd>{row.category || "Uncategorized"}</dd></div>
            <div><dt>Category from</dt><dd>{row.categorySource ? SOURCE_LABEL[row.categorySource] : "—"}{row.confidence != null && row.categorySource === "learned" ? ` (${Math.round(row.confidence * 100)}% sure)` : ""}</dd></div>
            {row.balance != null && <div><dt>Balance after</dt><dd>{money.format(row.balance)}</dd></div>}
            <div><dt>Source</dt><dd>{row.sourceFile || "Manual entry"}</dd></div>
          </dl>
          {row.needsReview && (
            <p className="notice warn">
              <Icon name="alert" size={16} />
              <span>Please check this one: the amount, its +/− sign or the category could not be confirmed from the statement.</span>
              <button className="button ghost small" onClick={() => { updateTransaction(row.id!, row.autoType ? {} : { type: row.type }); notify("Marked as checked.", "success"); }}><Icon name="check" size={14} />Looks right</button>
            </p>
          )}
          <div className="sheet-actions">
            {confirmDelete ? (
              <>
                <span className="muted">Delete permanently?</span>
                <button className="button ghost" onClick={() => setConfirmDelete(false)}>Cancel</button>
                <button className="button danger" onClick={() => { deleteTransaction(row.id!); notify("Transaction deleted."); onClose(); }}>Delete</button>
              </>
            ) : (
              <>
                <button className="button ghost danger-text" onClick={() => setConfirmDelete(true)}><Icon name="trash" size={16} />Delete</button>
                <button className="button primary" onClick={() => setEditing(true)}><Icon name="edit" size={16} />Edit</button>
              </>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="form-grid">
            <label>Date<input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></label>
            <label>Amount ({currencySymbol()})<input type="number" step="any" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} /></label>
            <label className="span-2">Description<input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label>
            <label>Category
              <select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
                {[...new Set([...CATEGORIES, draft.category])].map((category) => <option key={category}>{category}</option>)}
              </select>
            </label>
            <label>Type
              <select value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as TransactionType | "auto" })}>
                <option value="auto">Automatic</option>
                <option value="expense">Expense</option>
                <option value="income">Income</option>
                <option value="transfer">Own-account transfer</option>
              </select>
            </label>
          </div>
          {categoryChanged && (
            <label className="check-row">
              <input type="checkbox" checked={applyToSimilar} onChange={(e) => setApplyToSimilar(e.target.checked)} />
              <span>Remember for this merchant{similar.length ? ` and update ${similar.length} similar transaction${similar.length === 1 ? "" : "s"}` : ""}</span>
            </label>
          )}
          <div className="sheet-actions">
            <button className="button ghost" onClick={() => setEditing(false)}>Cancel</button>
            <button className="button primary" onClick={save}><Icon name="check" size={16} />Save</button>
          </div>
        </>
      )}
    </Sheet>
  );
}
