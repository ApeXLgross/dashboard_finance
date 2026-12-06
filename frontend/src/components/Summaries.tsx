import React, { useMemo } from "react";
import { monthsIn, sum } from "../lib/aggregate";
import { dayLabel, money, monthName } from "../lib/format";
import { monthlyEquivalent } from "../lib/insights";
import { monthInReview } from "../lib/plan";
import { MIN_MONTHS, regularPayees } from "../lib/payees";
import { useApp } from "../state";
import { CategoryIcon } from "./AppIcon";
import Icon from "./Icon";
import { Empty, Panel } from "./ui";

const SEVERITY_ICON = { alert: "alert", warning: "flame", info: "sparkle" } as const;

/** Unusual payments, possible double charges and categories running hot. */
export function InsightsPanel({ limit = 5, title = "Things to check" }: { limit?: number; title?: string }) {
  const { insights, showRows } = useApp();
  return (
    <Panel title={title} subtitle="Found on this device by comparing with your usual spending">
      {insights.length ? (
        <div className="insight-list">
          {insights.slice(0, limit).map((insight) => (
            <button key={insight.id} className={`insight sev-${insight.severity}`} onClick={() => showRows(insight.title, insight.rows)}>
              <span className="insight-icon"><Icon name={SEVERITY_ICON[insight.severity]} size={17} /></span>
              <span><b>{insight.title}</b><small>{insight.detail}</small></span>
              <Icon name="chevronRight" size={16} />
            </button>
          ))}
        </div>
      ) : <Empty icon="check">Nothing unusual in the latest month.</Empty>}
    </Panel>
  );
}

/** Recurring payments detected from the ledger. */
export function SubscriptionsPanel({ limit = 8 }: { limit?: number }) {
  const { recurring, showRows } = useApp();
  const subscriptions = recurring.filter((item) => item.kind === "expense");
  return (
    <Panel title="Subscriptions & bills" subtitle={subscriptions.length ? `About ${money.format(Math.abs(sum(subscriptions.map(monthlyEquivalent))))} per month` : "Found automatically"}>
      {subscriptions.length ? (
        <div className="mini-list">
          {subscriptions.slice(0, limit).map((item) => (
            <button key={item.key} onClick={() => showRows(item.name, item.rows)}>
              <CategoryIcon category={item.category} size={32} />
              <span><b>{item.name}</b><small>{item.cadence} · next {dayLabel(item.nextDate)}{item.priceChange ? " · price changed" : ""}</small></span>
              <strong>{money.format(Math.abs(item.lastAmount))}</strong>
            </button>
          ))}
        </div>
      ) : <Empty icon="repeat">Recurring payments appear after two statements.</Empty>}
    </Panel>
  );
}

/** Every payee paid in at least three different months, under its own name. */
export function RegularPaymentsPanel({ limit = 12 }: { limit?: number }) {
  const { rows, showRows } = useApp();
  const payees = useMemo(() => regularPayees(rows), [rows]);
  return (
    <Panel title="Regular payments" subtitle={payees.length ? `Paid in ${MIN_MONTHS} or more months · about ${money.format(sum(payees.map((payee) => payee.perMonth)))} per month together` : `Payees paid in ${MIN_MONTHS} or more months`}>
      {payees.length ? (
        <div className="mini-list">
          {payees.slice(0, limit).map((payee) => (
            <button key={payee.key} onClick={() => showRows(payee.name, payee.rows)}>
              <CategoryIcon category={payee.category} size={32} />
              <span><b>{payee.name}</b><small>{payee.transfer ? "Transfer" : payee.category} · {payee.months.length} months · last {dayLabel(payee.lastDate)}</small></span>
              <strong>{money.format(payee.perMonth)}<small>/month</small></strong>
            </button>
          ))}
        </div>
      ) : <Empty icon="repeat">Appears once a payee shows up in {MIN_MONTHS} different months.</Empty>}
    </Panel>
  );
}

/** The latest month compared with the month before. */
export function MonthReviewPanel() {
  const { rows } = useApp();
  const latest = monthsIn(rows).at(-1);
  const review = useMemo(() => (latest ? monthInReview(rows, latest) : null), [rows, latest]);
  if (!review) return null;
  return (
    <Panel title={`${monthName(review.month)} so far`} subtitle={review.previous ? `Compared with ${monthName(review.previous)}` : "First imported month"}>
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
  );
}
