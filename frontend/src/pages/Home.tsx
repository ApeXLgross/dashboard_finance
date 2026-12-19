import React, { useMemo, useState } from "react";
import { byPeriod, isExpense, totals } from "../lib/aggregate";
import { exportExcel } from "../lib/exporter";
import { projectMonthEnd } from "../lib/forecast";
import { money, monthName, monthShort, percent, todayIso } from "../lib/format";
import { useApp } from "../state";
import AppIcon from "../components/AppIcon";
import Icon from "../components/Icon";
import TransactionList from "../components/TransactionList";
import CategoryChart from "../components/charts/CategoryChart";
import { Panel, Segmented } from "../components/ui";
import PayeeBars from "../components/PayeeBars";
import { incomeBreakdown, namedPayees, payeeBreakdown } from "../lib/payees";

const SEVERITY_ICON = { alert: "alert", warning: "flame", info: "sparkle" } as const;

/**
 * Home, like a banking app: one summary card, quick actions, what needs attention,
 * top spending categories and the latest transactions. Everything else lives on its own tab.
 */
export default function Home() {
  const { rows, periodRows, period, setPeriod, recurring, insights, plan, navigate, showRows, openImport, loadDemo, notify } = useApp();
  const t = totals(periodRows);
  const projection = useMemo(() => projectMonthEnd(rows, recurring, plan.savingsTarget), [rows, recurring, plan.savingsTarget]);
  const attention = insights.filter((item) => item.severity !== "info");
  const monthly = useMemo(() => byPeriod(rows).reverse().slice(0, 12), [rows]);
  const payees = useMemo(() => namedPayees(rows), [rows]);
  const breakdown = useMemo(() => payeeBreakdown(periodRows, payees), [periodRows, payees]);
  const income = useMemo(() => incomeBreakdown(periodRows), [periodRows]);
  const hasRegular = breakdown.some((line) => line.regular);
  const [view, setView] = useState<"payee" | "category">("payee");

  if (!rows.length) {
    return (
      <div className="welcome panel glass">
        <AppIcon icon="wallet" gradient={["#7c8cff", "#4b3fe0"]} size={76} />
        <h2>Welcome to Ledgerly</h2>
        <p>Add a PDF bank or card statement to see where your money goes. Everything stays on this device — no account, no internet needed.</p>
        <div className="welcome-actions">
          <button className="button primary big" onClick={openImport}><Icon name="upload" size={18} />Add a statement</button>
          <button className="button ghost" onClick={loadDemo}><Icon name="sparkle" size={16} />Try with demo data</button>
        </div>
        <small className="muted">German, English, French, Spanish and Japanese statements are supported.</small>
      </div>
    );
  }

  const label = period === "all" ? "All months" : monthName(period);
  const spentShare = t.income > 0 ? t.expenses / t.income : 0;
  const thisMonth = todayIso().slice(0, 7);
  const inProgress = period === thisMonth;
  const actions = [
    { label: "Add statement", icon: "upload", onClick: openImport },
    { label: "Save", icon: "piggy", onClick: () => navigate("save") },
    { label: "Budgets", icon: "target", onClick: () => navigate("plan") },
    { label: "Excel", icon: "download", onClick: async () => notify(await exportExcel(rows, `ledgerly-${new Date().toISOString().slice(0, 10)}.xlsx`)) },
  ];

  return (
    <div className="home">
      <section className="hero-card">
        <span className="hero-label">{label}{inProgress ? " · so far" : ""}</span>
        <span className="hero-caption">{t.net >= 0 ? "Remaining" : "Overspent"}</span>
        <button className="hero-amount" onClick={() => navigate("activity")}>{t.net < 0 ? "−" : ""}{money.format(Math.abs(t.net))}</button>
        <div className="hero-bar" role="img" aria-label={`Spent ${percent(spentShare)} of income`}>
          <i style={{ width: `${Math.min(100, spentShare * 100)}%` }} className={spentShare > 1 ? "over" : spentShare > 0.9 ? "tight" : ""} />
        </div>
        <span className="hero-note">
          {t.income > 0
            ? t.net >= 0 ? `You spent ${percent(spentShare)} of your income` : `You spent ${money.format(-t.net)} more than you earned`
            : inProgress ? "No income this month yet — your salary will show up here" : "No income in this period"}
        </span>
        <div className="hero-row">
          <button onClick={() => navigate("activity", { type: "income" })}><span><Icon name="trendUp" size={14} />Income</span><b>{money.format(t.income)}</b></button>
          <button onClick={() => navigate("activity", { type: "expense" })}><span><Icon name="trendDown" size={14} />Expenses</span><b>{money.format(t.expenses)}</b></button>
          {projection && projection.daysLeft > 0 && period !== "all" && projection.month === period ? (
            <button onClick={() => navigate("plan")}><span><Icon name="shield" size={14} />Safe to spend</span><b>{money.format(projection.safePerDay)}<small>/day</small></b></button>
          ) : (
            <button onClick={() => navigate("activity")}><span><Icon name="list" size={14} />Transactions</span><b>{t.count}</b></button>
          )}
        </div>
      </section>

      <section className="quick-actions" aria-label="Quick actions">
        {actions.map((action) => (
          <button key={action.label} onClick={action.onClick}>
            <span><Icon name={action.icon} size={22} /></span>
            {action.label}
          </button>
        ))}
      </section>

      {monthly.length > 0 && (
        <Panel title="Month by month" subtitle="Tap a month to show it at the top">
          <div className="month-table" role="table">
            <div className="month-table-head" role="row"><span>Month</span><span>Income</span><span>Expenses</span><span>Remaining</span></div>
            {monthly.map(([month, value]) => (
              <button key={month} role="row" className={period === month ? "active" : ""} onClick={() => { setPeriod(month); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                <span>{monthShort(month)} {month.slice(0, 4)}{month === thisMonth ? <small> so far</small> : null}</span>
                <span className="positive">{money.format(value.income)}</span>
                <span className="negative">{money.format(value.expenses)}</span>
                <b className={value.net < 0 ? "negative" : ""}>{value.net < 0 ? "−" : ""}{money.format(Math.abs(value.net))}</b>
              </button>
            ))}
            {monthly.length > 1 && (() => {
              const all = totals(rows);
              return (
                <button role="row" className={`total ${period === "all" ? "active" : ""}`} onClick={() => { setPeriod("all"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                  <span>All months</span>
                  <span className="positive">{money.format(all.income)}</span>
                  <span className="negative">{money.format(all.expenses)}</span>
                  <b className={all.net < 0 ? "negative" : ""}>{all.net < 0 ? "−" : ""}{money.format(Math.abs(all.net))}</b>
                </button>
              );
            })()}
          </div>
        </Panel>
      )}

      {attention.length > 0 && (
        <Panel title="Needs a look" actions={attention.length > 2 ? <button className="link-button" onClick={() => navigate("analyze")}>See all {attention.length}</button> : undefined}>
          <div className="insight-list">
            {attention.slice(0, 2).map((insight) => (
              <button key={insight.id} className={`insight sev-${insight.severity}`} onClick={() => showRows(insight.title, insight.rows)}>
                <span className="insight-icon"><Icon name={SEVERITY_ICON[insight.severity]} size={17} /></span>
                <span><b>{insight.title}</b><small>{insight.detail}</small></span>
                <Icon name="chevronRight" size={16} />
              </button>
            ))}
          </div>
        </Panel>
      )}

      <div className="home-grid">
        <Panel title="Where it went"
          subtitle={hasRegular && view === "payee" ? "Payees you pay often or month after month have their own line" : undefined}
          actions={hasRegular
            ? <Segmented label="Group spending" value={view} onChange={(value) => setView(value as "payee" | "category")} options={[{ value: "payee", label: "By payee" }, { value: "category", label: "Categories" }]} />
            : <button className="link-button" onClick={() => navigate("analyze")}>See all</button>}>
          {hasRegular && view === "payee"
            ? <PayeeBars lines={breakdown} limit={7} onSelect={showRows} />
            : <CategoryChart rows={periodRows} mode="bars" limit={5}
                onSelect={(category) => showRows(category, periodRows.filter((row) => isExpense(row) && (row.category || "Uncategorized") === category))} />}
        </Panel>

        <Panel title="Where it came from" subtitle={income.length ? "Your income by source — tap one to see the payments" : undefined}>
          <PayeeBars lines={income} limit={5} onSelect={showRows} empty="No income in this period." />
        </Panel>

        <Panel title="Latest" actions={<button className="link-button" onClick={() => navigate("activity")}>See all</button>}>
          <TransactionList rows={periodRows} limit={6} />
        </Panel>
      </div>
    </div>
  );
}
