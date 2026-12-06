import React from "react";
import type { Transaction } from "../types";
import { kindOf, sortRows } from "../lib/aggregate";
import { displayName } from "../lib/categorize";
import { dayLabel, money, fullDate } from "../lib/format";
import { useApp } from "../state";
import { CategoryIcon } from "./AppIcon";
import { Empty } from "./ui";

/** iOS-style list. With `grouped`, rows are sectioned by day. */
export default function TransactionList({ rows, grouped = false, limit, empty = "No transactions match." }: {
  rows: Transaction[]; grouped?: boolean; limit?: number; empty?: string;
}) {
  const { openTransaction } = useApp();
  const sorted = sortRows(rows).reverse().slice(0, limit ?? rows.length);
  if (!sorted.length) return <Empty icon="list">{empty}</Empty>;

  const item = (row: Transaction) => {
    const kind = kindOf(row);
    return (
      <button key={row.id || `${row.date}-${row.description}-${row.amount}`} className="tx-row" onClick={() => openTransaction(row)}>
        <CategoryIcon category={kind === "transfer" ? "Transfer" : row.category} />
        <span className="tx-main">
          <b title={row.description}>{displayName(row.description)}</b>
          <small>
            {!grouped && <>{dayLabel(row.date)} · </>}
            {kind === "transfer" ? "Own-account transfer" : row.category || "Uncategorized"}
            {row.needsReview && <em className="chip warn">Review</em>}
            {row.demo && <em className="chip">Demo</em>}
          </small>
        </span>
        <strong className={kind === "transfer" ? "muted" : row.amount < 0 ? "negative" : "positive"}>{money.format(row.amount)}</strong>
      </button>
    );
  };

  if (!grouped) return <div className="tx-list">{sorted.map(item)}</div>;

  const days: [string, Transaction[]][] = [];
  for (const row of sorted) {
    const last = days.at(-1);
    if (last && last[0] === row.date) last[1].push(row);
    else days.push([row.date, [row]]);
  }
  return (
    <div className="tx-list grouped">
      {days.map(([day, items]) => (
        <section key={day}>
          <h3 className="tx-day">{fullDate(day)}</h3>
          {items.map(item)}
        </section>
      ))}
    </div>
  );
}
