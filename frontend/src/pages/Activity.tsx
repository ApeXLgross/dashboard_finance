import React, { useMemo, useState } from "react";
import { CATEGORIES } from "../types";
import { kindOf, totals } from "../lib/aggregate";
import { money, monthName } from "../lib/format";
import { exportExcel } from "../lib/exporter";
import { useApp } from "../state";
import Icon from "../components/Icon";
import TransactionList from "../components/TransactionList";
import { Panel } from "../components/ui";

export default function Activity() {
  const { periodRows, period, activityFilter, setActivityFilter, notify } = useApp();
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    return periodRows.filter((row) => {
      if (activityFilter.ids && !activityFilter.ids.includes(row.id!)) return false;
      if (activityFilter.category && (row.category || "Uncategorized") !== activityFilter.category) return false;
      if (activityFilter.type === "review" && !row.needsReview) return false;
      if (activityFilter.type && activityFilter.type !== "review" && kindOf(row) !== activityFilter.type) return false;
      if (text && !`${row.description} ${row.category} ${row.date} ${row.amount}`.toLowerCase().includes(text)) return false;
      return true;
    });
  }, [periodRows, activityFilter, query]);
  const t = totals(filtered);
  const filterActive = Boolean(activityFilter.category || activityFilter.type || activityFilter.ids || query);

  const download = async () => {
    const name = `ledgerly-${period === "all" ? "all-months" : period}${activityFilter.category ? `-${activityFilter.category.toLowerCase()}` : ""}.xlsx`;
    const result = await exportExcel(filtered, name);
    notify(result, result.startsWith("Excel") ? "success" : "info");
  };

  return (
    <>
      <div className="glass toolbar">
        <label className="search">
          <Icon name="search" size={17} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search description, amount, date…" />
        </label>
        <select aria-label="Category" value={activityFilter.category || ""} onChange={(event) => setActivityFilter({ ...activityFilter, ids: undefined, label: undefined, category: event.target.value || undefined })}>
          <option value="">All categories</option>
          {CATEGORIES.map((category) => <option key={category}>{category}</option>)}
        </select>
        <select aria-label="Type" value={activityFilter.type || ""} onChange={(event) => setActivityFilter({ ...activityFilter, ids: undefined, label: undefined, type: (event.target.value || undefined) as typeof activityFilter.type })}>
          <option value="">All types</option>
          <option value="expense">Expenses</option>
          <option value="income">Income</option>
          <option value="transfer">Own-account transfers</option>
          <option value="review">Needs review</option>
        </select>
        {filterActive && <button className="button ghost small" onClick={() => { setActivityFilter({}); setQuery(""); }}><Icon name="close" size={14} />Clear</button>}
        <button className="button primary small" onClick={download}><Icon name="download" size={15} />Excel</button>
      </div>

      <Panel
        title={activityFilter.label || (activityFilter.category ? `${activityFilter.category}` : "All transactions")}
        subtitle={`${filtered.length} transactions · ${period === "all" ? "all months" : monthName(period)} · in ${money.format(t.income)} · out ${money.format(t.expenses)}`}
      >
        <TransactionList rows={filtered} grouped />
      </Panel>
    </>
  );
}
