import React, { useState } from "react";
import type { Transaction } from "../types";
import { isTransfer, sum } from "../lib/aggregate";
import { dayLabel, money, monthName } from "../lib/format";
import { useApp } from "../state";
import Icon from "../components/Icon";
import TransactionList from "../components/TransactionList";
import CategoryChart from "../components/charts/CategoryChart";
import ConnectionGraph from "../components/charts/ConnectionGraph";
import MonthBars from "../components/charts/MonthBars";
import Timeline from "../components/charts/Timeline";
import { Panel, Segmented, Stat } from "../components/ui";

type View = "flow" | "cashflow" | "categories" | "months" | "transfers";

const VIEWS: { value: View; label: string; icon: string }[] = [
  { value: "flow", label: "Flow", icon: "network" },
  { value: "cashflow", label: "Cash flow", icon: "line" },
  { value: "categories", label: "Categories", icon: "chart" },
  { value: "months", label: "Months", icon: "bars" },
  { value: "transfers", label: "Transfers", icon: "transfer" },
];

export default function Analyze() {
  const { rows, periodRows, period, setPeriod, navigate } = useApp();
  const [view, setView] = useState<View>("flow");
  const [categoryMode, setCategoryMode] = useState<"bars" | "donut">("donut");
  const [selection, setSelection] = useState<{ name: string; rows: Transaction[] } | null>(null);
  const [drill, setDrill] = useState("");
  const [direction, setDirection] = useState<"all" | "sent" | "received">("all");

  const change = (next: View) => { setView(next); setSelection(null); };
  const transfers = periodRows.filter(isTransfer);
  const sent = transfers.filter((row) => row.amount < 0);
  const received = transfers.filter((row) => row.amount > 0);
  const listRows = view === "transfers"
    ? direction === "sent" ? sent : direction === "received" ? received : transfers
    : selection?.rows ?? periodRows;

  return (
    <>
      <div className="analyze-switch">
        <Segmented label="Chart" value={view} options={VIEWS} onChange={change} />
      </div>

      <Panel
        title={VIEWS.find((item) => item.value === view)!.label}
        subtitle={{
          flow: "Where money comes from and goes to. Select a bubble to list its transactions.",
          cashflow: "Income and expenses over time. Select a month for daily detail.",
          categories: "Spending by category. Select a category to list it.",
          months: "Month-by-month comparison. Select a month to focus the period.",
          transfers: "Money moved between your own accounts — excluded from income and spending.",
        }[view]}
        actions={view === "categories" ? <Segmented<"bars" | "donut"> label="Chart style" value={categoryMode} onChange={setCategoryMode} options={[{ value: "donut", label: "Donut" }, { value: "bars", label: "Bars" }]} /> : undefined}
      >
        {view === "flow" && <ConnectionGraph rows={periodRows} onSelect={setSelection} />}
        {view === "cashflow" && (
          <Timeline rows={rows} drillMonth={drill || (period !== "all" ? period : "")}
            onDrill={(month) => { setDrill(month); setSelection({ name: monthName(month), rows: rows.filter((row) => row.date.startsWith(month)) }); }}
            onBack={() => { setDrill(""); setPeriod("all"); setSelection(null); }}
            onDay={(day) => setSelection({ name: dayLabel(day), rows: rows.filter((row) => row.date === day) })} />
        )}
        {view === "categories" && <CategoryChart rows={periodRows} mode={categoryMode} onSelect={(category) => setSelection({ name: category, rows: periodRows.filter((row) => (row.category || "Uncategorized") === category && !isTransfer(row)) })} />}
        {view === "months" && <MonthBars rows={rows} limit={12} onSelect={(month) => setPeriod(month)} />}
        {view === "transfers" && (
          transfers.length ? (
            <div className="stat-buttons">
              <button className={direction === "sent" ? "active" : ""} onClick={() => setDirection("sent")}><Stat label="Sent to own accounts" value={money.format(Math.abs(sum(sent.map((r) => r.amount))))} tone="negative" hint={`${sent.length} transfers`} /></button>
              <button className={direction === "received" ? "active" : ""} onClick={() => setDirection("received")}><Stat label="Received from own accounts" value={money.format(sum(received.map((r) => r.amount)))} tone="positive" hint={`${received.length} transfers`} /></button>
              <button className={direction === "all" ? "active" : ""} onClick={() => setDirection("all")}><Stat label="Net transfer" value={money.format(sum(transfers.map((r) => r.amount)))} hint="Show all" /></button>
            </div>
          ) : (
            <div className="notice">
              <Icon name="transfer" size={18} />
              <span>No own-account transfers yet. Add your other accounts (e.g. broker, savings, second bank) on the Data tab, or mark a transaction as “Own-account transfer”.</span>
              <button className="button ghost small" onClick={() => navigate("data")}>Open Data</button>
            </div>
          )
        )}
      </Panel>

      <Panel
        title={view === "transfers" ? "Transfers" : selection ? selection.name : "Transactions behind this chart"}
        subtitle={`${listRows.length} transactions`}
        actions={selection ? <button className="button ghost small" onClick={() => setSelection(null)}><Icon name="close" size={14} />Clear selection</button> : undefined}
      >
        <TransactionList rows={listRows} grouped limit={200} />
      </Panel>
    </>
  );
}
