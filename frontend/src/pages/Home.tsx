import React, { useMemo, useState } from "react";
import { totals, monthsIn } from "../lib/aggregate";
import { projectMonthEnd } from "../lib/forecast";
import { dayLabel, money, monthName } from "../lib/format";
import { monthlyEquivalent } from "../lib/insights";
import { monthInReview } from "../lib/plan";
import { sum } from "../lib/aggregate";
import { useApp } from "../state";
import AppIcon, { CategoryIcon } from "../components/AppIcon";
import Icon from "../components/Icon";
import TransactionList from "../components/TransactionList";
import CategoryChart from "../components/charts/CategoryChart";
import Timeline from "../components/charts/Timeline";
import { Empty, Panel } from "../components/ui";

const SEVERITY_ICON = { alert: "alert", warning: "flame", info: "sparkle" } as const;

export default function Home() {
  const { rows, periodRows, period, setPeriod, recurring, insights, plan, navigate, showRows, loadDemo } = useApp();
  const [drill, setDrill] = useState("");
  const t = totals(periodRows);
  const projection = useMemo(() => projectMonthEnd(rows, recurring, plan.savingsTarget), [rows, recurring, plan.savingsTarget]);
  const latest = monthsIn(rows).at(-1);
  const review = useMemo(() => (latest ? monthInReview(rows, latest) : null), [rows, latest]);
  const subscriptions = recurring.filter((item) => item.kind === "expense");

  if (!rows.length) {
    return (
      <div className="welcome glass">
        <AppIcon icon="wallet" gradient={["#7c8cff", "#4b3fe0"]} size={88} />
        <h2>Welcome to Ledgerly</h2>
        <p>Import a PDF bank statement to see your money at a glance. Everything stays on this device — no internet or account needed.</p>
        <div className="welcome-actions">
          <button className="button primary" onClick={() => navigate("data")}><Icon name="upload" size={16} />Import a statement</button>
          <button className="button ghost" onClick={loadDemo}><Icon name="sparkle" size={16} />Explore with fictional demo data</button>
        </div>
      </div>
    );
  }

  const widgets = [
    { label: "Income", value: money.format(t.income), icon: "trendUp", gradient: ["#4fe0b0", "#0d9a6f"], tone: "positive", onClick: () => navigate("activity", { type: "income" }) },
    { label: "Expenses", value: money.format(t.expenses), icon: "trendDown", gradient: ["#ff8a8b", "#e03c5d"], tone: "negative", onClick: () => navigate("activity", { type: "expense" }) },
    { label: "Net flow", value: money.format(t.net), icon: "coins", gradient: ["#9c86ff", "#5b3fd8"], tone: t.net < 0 ? "negative" : "positive", onClick: () => navigate("analyze") },
    projection && projection.daysLeft > 0
      ? { label: "Safe to spend / day", value: money.format(projection.safePerDay), icon: "shield", gradient: ["#5ad8ff", "#1f8be0"], tone: "", onClick: () => navigate("plan"), hint: `${projection.daysLeft} days left in ${monthName(projection.month)}` }
      : { label: "Transactions", value: String(t.count), icon: "list", gradient: ["#5ad8ff", "#1f8be0"], tone: "", onClick: () => navigate("activity") },
  ];

  return (
    <>
      <section className="widget-row">
        {widgets.map((widget) => (
          <button key={widget.label} className="glass widget" onClick={widget.onClick}>
            <AppIcon icon={widget.icon} gradient={widget.gradient} size={40} />
            <span>{widget.label}</span>
            <strong className={widget.tone}>{widget.value}</strong>
            <small>{"hint" in widget && widget.hint ? widget.hint : period === "all" ? "All months" : monthName(period)}</small>
          </button>
        ))}
      </section>

      <section className="grid-home">
        <Panel className="span-2" title="Cash flow" subtitle="Hover for details · click a month for daily activity">
          <Timeline rows={period === "all" ? rows : rows.filter((row) => row.date.slice(0, 7) <= period)} drillMonth={drill}
            onDrill={(month) => { setDrill(month); setPeriod(month); }}
            onBack={() => { setDrill(""); setPeriod("all"); }}
            onDay={(day) => showRows(dayLabel(day), rows.filter((row) => row.date === day))} />
        </Panel>

        <Panel title="Insights" subtitle="Found by your on-device model" actions={<span className="chip accent"><Icon name="lock" size={12} />Private</span>}>
          {insights.length ? (
            <div className="insight-list">
              {insights.slice(0, 5).map((insight) => (
                <button key={insight.id} className={`insight sev-${insight.severity}`} onClick={() => showRows(insight.title, insight.rows)}>
                  <span className="insight-icon"><Icon name={SEVERITY_ICON[insight.severity]} size={17} /></span>
                  <span><b>{insight.title}</b><small>{insight.detail}</small></span>
                </button>
              ))}
            </div>
          ) : <Empty icon="check">Nothing unusual in the latest month.</Empty>}
        </Panel>

        <Panel title="Spending mix" subtitle="Tap a category to see its transactions">
          <CategoryChart rows={periodRows} limit={7} onSelect={(category) => navigate("activity", { category })} />
        </Panel>

        <Panel title="Subscriptions & bills" subtitle={subscriptions.length ? `≈ ${money.format(Math.abs(sum(subscriptions.map(monthlyEquivalent))))} per month` : "Detected automatically"}>
          {subscriptions.length ? (
            <div className="mini-list">
              {subscriptions.slice(0, 5).map((item) => (
                <button key={item.key} onClick={() => showRows(item.name, item.rows)}>
                  <CategoryIcon category={item.category} size={32} />
                  <span><b>{item.name}</b><small>{item.cadence} · next {dayLabel(item.nextDate)}{item.priceChange ? " · price changed" : ""}</small></span>
                  <strong>{money.format(Math.abs(item.lastAmount))}</strong>
                </button>
              ))}
            </div>
          ) : <Empty icon="repeat">Recurring payments appear after two statements.</Empty>}
        </Panel>

        {review && (
          <Panel title={`${monthName(review.month)} in review`} subtitle={review.previous ? `Compared with ${monthName(review.previous)}` : "First imported month"}>
            <div className="review-stats">
              <div><span>Spent</span><strong>{money.format(review.expenses)}</strong>{review.previous && <small className={review.expenseChange > 0 ? "negative" : "positive"}>{review.expenseChange > 0 ? "▲" : "▼"} {money.format(Math.abs(review.expenseChange))}</small>}</div>
              <div><span>Earned</span><strong>{money.format(review.income)}</strong>{review.previous && <small className={review.incomeChange < 0 ? "negative" : "positive"}>{review.incomeChange >= 0 ? "▲" : "▼"} {money.format(Math.abs(review.incomeChange))}</small>}</div>
            </div>
            {review.previous && (
              <div className="mini-list compact">
                {review.topChanges.map((change) => (
                  <div key={change.category}>
                    <CategoryIcon category={change.category} size={28} />
                    <span><b>{change.category}</b><small>{money.format(change.before)} → {money.format(change.current)}</small></span>
                    <strong className={change.change > 0 ? "negative" : "positive"}>{change.change > 0 ? "+" : "−"}{money.format(Math.abs(change.change))}</strong>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        )}
      </section>

      <Panel title="Recent activity" actions={<button className="button ghost small" onClick={() => navigate("activity")}>See all<Icon name="chevronRight" size={14} /></button>}>
        <TransactionList rows={periodRows} limit={8} />
      </Panel>
    </>
  );
}
