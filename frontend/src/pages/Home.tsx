import React, { useMemo } from "react";
import { isExpense, totals } from "../lib/aggregate";
import { exportExcel } from "../lib/exporter";
import { projectMonthEnd } from "../lib/forecast";
import { money, monthName } from "../lib/format";
import { useApp } from "../state";
import AppIcon from "../components/AppIcon";
import Icon from "../components/Icon";
import TransactionList from "../components/TransactionList";
import CategoryChart from "../components/charts/CategoryChart";
import { Panel } from "../components/ui";

const SEVERITY_ICON = { alert: "alert", warning: "flame", info: "sparkle" } as const;

/**
 * Home, like a banking app: one summary card, quick actions, what needs attention,
 * top spending categories and the latest transactions. Everything else lives on its own tab.
 */
export default function Home() {
  const { rows, periodRows, period, recurring, insights, plan, navigate, showRows, openImport, loadDemo, notify } = useApp();
  const t = totals(periodRows);
  const projection = useMemo(() => projectMonthEnd(rows, recurring, plan.savingsTarget), [rows, recurring, plan.savingsTarget]);
  const attention = insights.filter((item) => item.severity !== "info");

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
  const actions = [
    { label: "Add statement", icon: "upload", onClick: openImport },
    { label: "Save", icon: "piggy", onClick: () => navigate("save") },
    { label: "Budgets", icon: "target", onClick: () => navigate("plan") },
    { label: "Excel", icon: "download", onClick: async () => notify(await exportExcel(rows, `ledgerly-${new Date().toISOString().slice(0, 10)}.xlsx`)) },
  ];

  return (
    <div className="home">
      <section className="hero-card">
        <span className="hero-label">Spent · {label}</span>
        <button className="hero-amount" onClick={() => navigate("activity", { type: "expense" })}>{money.format(t.expenses)}</button>
        <div className="hero-row">
          <button onClick={() => navigate("activity", { type: "income" })}><span>Income</span><b>{money.format(t.income)}</b></button>
          <button onClick={() => navigate("analyze")}><span>Left over</span><b>{money.format(t.net)}</b></button>
          {projection && projection.daysLeft > 0 && period !== "all" && projection.month === period ? (
            <button onClick={() => navigate("plan")}><span>Safe to spend</span><b>{money.format(projection.safePerDay)}<small>/day</small></b></button>
          ) : (
            <button onClick={() => navigate("activity")}><span>Transactions</span><b>{t.count}</b></button>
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
        <Panel title="Where it went" actions={<button className="link-button" onClick={() => navigate("analyze")}>See all</button>}>
          <CategoryChart rows={periodRows} mode="bars" limit={5}
            onSelect={(category) => showRows(category, periodRows.filter((row) => isExpense(row) && (row.category || "Uncategorized") === category))} />
        </Panel>

        <Panel title="Latest" actions={<button className="link-button" onClick={() => navigate("activity")}>See all</button>}>
          <TransactionList rows={periodRows} limit={6} />
        </Panel>
      </div>
    </div>
  );
}
