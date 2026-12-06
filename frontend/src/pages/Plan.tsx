import React, { useMemo, useState } from "react";
import type { Goal } from "../types";
import { CATEGORIES } from "../types";
import { monthsIn, sum } from "../lib/aggregate";
import { forecastNextMonth, projectMonthEnd } from "../lib/forecast";
import { currencyScale, currencySymbol, dayLabel, money, fullDate, monthName, percent } from "../lib/format";
import { monthlyEquivalent } from "../lib/insights";
import { applyWhatIf, budgetProgress, goalStatuses, suggestBudgets, type GoalHealth } from "../lib/plan";
import { useApp } from "../state";
import { CategoryIcon } from "../components/AppIcon";
import Icon from "../components/Icon";
import MonthBars from "../components/charts/MonthBars";
import { Empty, Panel, ProgressRing, Segmented, Stat, Toggle } from "../components/ui";

type Tab = "budget" | "goals" | "whatif" | "forecast";

const HEALTH: Record<GoalHealth, { label: string; tone: string }> = {
  done: { label: "Reached", tone: "positive" },
  "on-track": { label: "On track", tone: "positive" },
  tight: { label: "Tight", tone: "warning" },
  "off-track": { label: "Off track", tone: "negative" },
};

export default function Plan() {
  const { rows, recurring, plan } = useApp();
  const [tab, setTab] = useState<Tab>("budget");
  const forecast = useMemo(() => forecastNextMonth(rows, recurring), [rows, recurring]);
  const projection = useMemo(() => projectMonthEnd(rows, recurring, plan.savingsTarget), [rows, recurring, plan.savingsTarget]);

  if (!rows.length) return <Panel><Empty icon="target">Import at least one statement (or load demo data on the Data tab) to start planning.</Empty></Panel>;

  return (
    <>
      <div className="analyze-switch">
        <Segmented<Tab> label="Plan section" value={tab} onChange={setTab} options={[
          { value: "budget", label: "Budget", icon: "wallet" },
          { value: "goals", label: "Goals", icon: "piggy" },
          { value: "whatif", label: "What-if", icon: "sliders" },
          { value: "forecast", label: "Forecast", icon: "trendUp" },
        ]} />
      </div>
      {tab === "budget" && <BudgetTab forecastIncome={forecast?.income ?? 0} />}
      {tab === "goals" && <GoalsTab surplus={forecast?.net ?? 0} />}
      {tab === "whatif" && <WhatIfTab />}
      {tab === "forecast" && forecast && projection && (
        <>
          <section className="grid-2">
            <Panel eyebrow="THIS MONTH" title={`${monthName(projection.month)} projection`} subtitle={`Based on data up to ${dayLabel(projection.asOf)}`}>
              <div className="stat-row">
                {projection.projectedBalance != null
                  ? <Stat label="Expected balance at month end" value={money.format(projection.projectedBalance)} hint={`± ${money.format(projection.band)}`} />
                  : <Stat label="Expected net flow" value={money.format(projection.projectedNet)} tone={projection.projectedNet < 0 ? "negative" : "positive"} />}
                <Stat label="Safe to spend per day" value={money.format(projection.safePerDay)} hint={`${projection.daysLeft} days left${plan.savingsTarget ? ", after savings target" : ""}`} />
              </div>
              <h3 className="section-title">Still expected this month</h3>
              {projection.upcoming.length ? (
                <div className="mini-list compact">
                  {projection.upcoming.map((item) => (
                    <div key={`${item.name}-${item.date}`}>
                      <Icon name="calendar" size={16} />
                      <span><b>{item.name}</b><small>{dayLabel(item.date)}</small></span>
                      <strong className={item.amount < 0 ? "negative" : "positive"}>{money.format(item.amount)}</strong>
                    </div>
                  ))}
                </div>
              ) : <p className="muted">No more recurring payments expected this month.</p>}
            </Panel>
            <Panel eyebrow="NEXT MONTH" title={monthName(forecast.month)} subtitle={`Recurring items + median spending of the last ${forecast.basisMonths} month(s)`}>
              <div className="stat-row three">
                <Stat label="Income" value={money.format(forecast.income)} tone="positive" />
                <Stat label="Expenses" value={money.format(forecast.expenses)} tone="negative" />
                <Stat label="Net" value={money.format(forecast.net)} hint={`${money.format(forecast.low)} to ${money.format(forecast.high)}`} />
              </div>
              <h3 className="section-title">Expected spending</h3>
              <div className="mini-list compact">
                <div><Icon name="repeat" size={16} /><span><b>Fixed & recurring</b><small>{recurring.filter((r) => r.kind === "expense").length} payments</small></span><strong>{money.format(forecast.fixedExpenses)}</strong></div>
                {forecast.variableByCategory.slice(0, 6).map(([category, value]) => (
                  <div key={category}><CategoryIcon category={category} size={26} /><span><b>{category}</b><small>typical month</small></span><strong>{money.format(value)}</strong></div>
                ))}
              </div>
            </Panel>
          </section>
          <Panel title="History and forecast"><MonthBars rows={rows} forecast={forecast} /></Panel>
          <p className="footnote">Forecasts use only imported history. Salary changes, one-off bills and price changes are not known in advance.</p>
        </>
      )}
    </>
  );
}

function BudgetTab({ forecastIncome }: { forecastIncome: number }) {
  const { rows, plan, setPlan, navigate } = useApp();
  const [newCategory, setNewCategory] = useState("");
  const [newLimit, setNewLimit] = useState("");
  const month = monthsIn(rows).at(-1)!;
  const progress = budgetProgress(rows, plan.budgets, month, plan.rollover);
  const budgeted = sum(plan.budgets.map((item) => item.limit));
  const income = plan.income || forecastIncome;
  const unassigned = income - budgeted - plan.savingsTarget;
  const available = CATEGORIES.filter((category) => category !== "Income" && !plan.budgets.some((item) => item.category === category));

  const useSuggestions = () => {
    const suggestions = suggestBudgets(rows);
    const merged = [...plan.budgets];
    for (const suggestion of suggestions) if (!merged.some((item) => item.category === suggestion.category)) merged.push(suggestion);
    setPlan({ ...plan, budgets: merged });
  };
  const setLimit = (category: string, limit: number) => setPlan({ ...plan, budgets: plan.budgets.map((item) => (item.category === category ? { ...item, limit } : item)) });

  return (
    <>
      <section className="widget-row">
        <div className="glass widget static"><span>Monthly income</span><strong>{money.format(income)}</strong><small>{plan.income ? "Set by you" : "From forecast"}</small></div>
        <div className="glass widget static"><span>Budgeted</span><strong>{money.format(budgeted)}</strong><small>{plan.budgets.length} categories</small></div>
        <div className="glass widget static"><span>Savings target</span><strong>{money.format(plan.savingsTarget)}</strong><small>per month</small></div>
        <div className="glass widget static"><span>Unassigned</span><strong className={unassigned < 0 ? "negative" : "positive"}>{money.format(unassigned)}</strong><small>{unassigned < 0 ? "Plan exceeds income" : "Left after plan"}</small></div>
      </section>

      <Panel eyebrow="MONTHLY BUDGET" title={`Budgets · ${monthName(month)}`} subtitle="Bars turn amber at 80% and red at 100%. Values save automatically."
        actions={<button className="button ghost small" onClick={useSuggestions}><Icon name="sparkle" size={14} />Use suggestions</button>}>
        <div className="form-grid three">
          <label>Monthly income<input type="number" step="10" value={plan.income || ""} placeholder={forecastIncome ? forecastIncome.toFixed(0) : "0"} onChange={(e) => setPlan({ ...plan, income: Number(e.target.value) })} /></label>
          <label>Savings target<input type="number" step="10" value={plan.savingsTarget || ""} placeholder="0" onChange={(e) => setPlan({ ...plan, savingsTarget: Number(e.target.value) })} /></label>
          <div className="toggle-cell"><Toggle checked={plan.rollover} onChange={(rollover) => setPlan({ ...plan, rollover })} label="Carry unspent budget to next month" /></div>
        </div>

        {progress.length ? (
          <div className="budget-list">
            {progress.sort((a, b) => b.ratio - a.ratio).map((item) => (
              <div key={item.category} className={`budget-item status-${item.status}`}>
                <CategoryIcon category={item.category} size={36} />
                <div className="budget-main">
                  <div className="budget-line">
                    <b>{item.category}</b>
                    <span>{money.format(item.spent)} of {money.format(item.limit + item.carried)}{item.carried > 0 && <em className="chip">+{money.format(item.carried)} carried</em>}</span>
                  </div>
                  <div className="progress"><i style={{ width: `${Math.min(100, item.ratio * 100)}%` }} /></div>
                  <small>{item.status === "over" ? `Over by ${money.format(item.spent - item.limit - item.carried)}` : `${money.format(item.limit + item.carried - item.spent)} left · ${percent(Math.min(item.ratio, 1))} used`}</small>
                </div>
                <input className="limit-input" type="number" step="5" aria-label={`${item.category} limit`} value={item.limit} onChange={(e) => setLimit(item.category, Number(e.target.value))} />
                <button className="icon-button" aria-label={`Remove ${item.category} budget`} onClick={() => setPlan({ ...plan, budgets: plan.budgets.filter((b) => b.category !== item.category) })}><Icon name="close" size={15} /></button>
              </div>
            ))}
          </div>
        ) : <Empty icon="wallet">No budgets yet. Press “Use suggestions” to start from your typical spending.</Empty>}

        {available.length > 0 && (
          <form className="add-row" onSubmit={(e) => {
            e.preventDefault();
            if (!newCategory || !(Number(newLimit) > 0)) return;
            setPlan({ ...plan, budgets: [...plan.budgets, { category: newCategory, limit: Number(newLimit) }] });
            setNewCategory(""); setNewLimit("");
          }}>
            <select value={newCategory} onChange={(e) => setNewCategory(e.target.value)} aria-label="Category">
              <option value="">Add a category…</option>
              {available.map((category) => <option key={category}>{category}</option>)}
            </select>
            <input type="number" step="5" placeholder={`Limit ${currencySymbol()}`} value={newLimit} onChange={(e) => setNewLimit(e.target.value)} aria-label="Limit" />
            <button className="button primary small" type="submit"><Icon name="plus" size={14} />Add</button>
          </form>
        )}
        <p className="footnote">Need ideas? <button className="link" onClick={() => navigate("ask")}>Ask “How can I save money?”</button></p>
      </Panel>
    </>
  );
}

function GoalsTab({ surplus }: { surplus: number }) {
  const { plan, setPlan, today } = useApp();
  const [draft, setDraft] = useState({ name: "", target: "", saved: "", deadline: "" });
  const statuses = goalStatuses(plan.goals, surplus, today);
  const updateGoal = (id: string, patch: Partial<Goal>) => setPlan({ ...plan, goals: plan.goals.map((goal) => (goal.id === id ? { ...goal, ...patch } : goal)) });

  return (
    <>
      <Panel eyebrow="SAVINGS GOALS" title="Goals" subtitle={`Your expected monthly surplus of ${money.format(surplus)} is shared between goals by what each one needs.`}>
        {statuses.length ? (
          <div className="goal-grid">
            {statuses.map((status) => (
              <article key={status.goal.id} className="goal-card">
                <ProgressRing value={status.progress} size={86} tone={HEALTH[status.health].tone}>{percent(status.progress)}</ProgressRing>
                <div className="goal-body">
                  <div className="goal-title"><b>{status.goal.name}</b><em className={`chip ${HEALTH[status.health].tone}`}>{HEALTH[status.health].label}</em></div>
                  <p>{money.format(status.goal.saved)} of {money.format(status.goal.target)} · by {fullDate(status.goal.deadline)}</p>
                  {status.health !== "done" && (
                    <p className="muted">Needs {money.format(status.requiredMonthly)}/month · you can put aside ≈ {money.format(status.allocatedMonthly)}{status.monthsToReach != null ? ` · reached in ~${Math.ceil(status.monthsToReach)} months` : ""}</p>
                  )}
                  <div className="goal-actions">
                    <label>Saved<input type="number" step="10" value={status.goal.saved} onChange={(e) => updateGoal(status.goal.id, { saved: Number(e.target.value) })} /></label>
                    <button className="icon-button" aria-label={`Delete ${status.goal.name}`} onClick={() => setPlan({ ...plan, goals: plan.goals.filter((goal) => goal.id !== status.goal.id) })}><Icon name="trash" size={15} /></button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : <Empty icon="piggy">No goals yet — add one below, e.g. “Laptop, {currencySymbol()}{(1200 * currencyScale()).toLocaleString("en-US")}, by June”.</Empty>}
      </Panel>
      <Panel title="New goal">
        <form className="form-grid four" onSubmit={(e) => {
          e.preventDefault();
          if (!draft.name.trim() || !(Number(draft.target) > 0) || !draft.deadline) return;
          setPlan({ ...plan, goals: [...plan.goals, { id: crypto.randomUUID(), name: draft.name.trim(), target: Number(draft.target), saved: Number(draft.saved) || 0, deadline: draft.deadline }] });
          setDraft({ name: "", target: "", saved: "", deadline: "" });
        }}>
          <label>Name<input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Emergency fund" /></label>
          <label>Target ({currencySymbol()})<input type="number" step="10" value={draft.target} onChange={(e) => setDraft({ ...draft, target: e.target.value })} /></label>
          <label>Already saved ({currencySymbol()})<input type="number" step="10" value={draft.saved} onChange={(e) => setDraft({ ...draft, saved: e.target.value })} /></label>
          <label>Target date<input type="date" value={draft.deadline} min={today} onChange={(e) => setDraft({ ...draft, deadline: e.target.value })} /></label>
          <button className="button primary span-4" type="submit"><Icon name="plus" size={15} />Add goal</button>
        </form>
      </Panel>
    </>
  );
}

function WhatIfTab() {
  const { rows, recurring, plan, setPlan, today, notify } = useApp();
  const forecast = useMemo(() => forecastNextMonth(rows, recurring), [rows, recurring]);
  const [cuts, setCuts] = useState<Record<string, number>>({});
  const [cancelled, setCancelled] = useState<string[]>([]);
  if (!forecast) return null;
  const subscriptions = recurring.filter((item) => item.kind === "expense");
  const monthlyCost = Object.fromEntries(subscriptions.map((item) => [item.key, Math.abs(monthlyEquivalent(item))]));
  const base = forecast.net;
  const scenario = applyWhatIf(base, { cuts, cancelled }, monthlyCost);
  const before = goalStatuses(plan.goals, base, today);
  const after = goalStatuses(plan.goals, scenario, today);

  const applyAsBudgets = () => {
    const budgets = [...plan.budgets];
    for (const [category, value] of forecast.variableByCategory) {
      const limit = Math.max(0, Math.round((value - (cuts[category] || 0)) / 5) * 5);
      const index = budgets.findIndex((item) => item.category === category);
      if (index >= 0) budgets[index] = { category, limit };
      else budgets.push({ category, limit });
    }
    setPlan({ ...plan, budgets });
    notify("Budgets updated from your scenario.", "success");
  };

  return (
    <section className="grid-whatif">
      <Panel eyebrow="SIMULATOR" title="What if I…" subtitle="Move the sliders to cut typical monthly spending, or cancel recurring payments.">
        <h3 className="section-title">Spend less on</h3>
        <div className="slider-list">
          {forecast.variableByCategory.map(([category, value]) => (
            <label key={category} className="slider-row">
              <CategoryIcon category={category} size={30} />
              <span><b>{category}</b><small>typical {money.format(value)}/month</small></span>
              <input type="range" min={0} max={Math.ceil(value / 5) * 5} step={5} value={cuts[category] || 0} onChange={(e) => setCuts({ ...cuts, [category]: Number(e.target.value) })} />
              <strong>−{money.format(cuts[category] || 0)}</strong>
            </label>
          ))}
        </div>
        {subscriptions.length > 0 && (
          <>
            <h3 className="section-title">Cancel</h3>
            <div className="check-list">
              {subscriptions.map((item) => (
                <label key={item.key} className="check-row">
                  <input type="checkbox" checked={cancelled.includes(item.key)} onChange={(e) => setCancelled(e.target.checked ? [...cancelled, item.key] : cancelled.filter((key) => key !== item.key))} />
                  <span>{item.name}</span>
                  <strong>{money.format(monthlyCost[item.key])}/mo</strong>
                </label>
              ))}
            </div>
          </>
        )}
      </Panel>

      <div className="stack">
        <Panel title="Result">
          <div className="stat-row">
            <Stat label="Monthly surplus now" value={money.format(base)} tone={base < 0 ? "negative" : "positive"} />
            <Stat label="With your changes" value={money.format(scenario)} tone={scenario < 0 ? "negative" : "positive"} hint={scenario !== base ? `+${money.format(scenario - base)} per month · +${money.format((scenario - base) * 12)} per year` : "Move a slider to compare"} />
          </div>
          <div className="sheet-actions">
            <button className="button ghost small" onClick={() => { setCuts({}); setCancelled([]); }}>Reset</button>
            <button className="button primary small" onClick={applyAsBudgets} disabled={scenario === base}><Icon name="wallet" size={14} />Apply as budgets</button>
          </div>
        </Panel>
        <Panel title="Effect on goals">
          {plan.goals.length ? (
            <div className="mini-list compact">
              {after.map((status, i) => (
                <div key={status.goal.id}>
                  <Icon name="piggy" size={18} />
                  <span><b>{status.goal.name}</b><small>{HEALTH[before[i].health].label} → {HEALTH[status.health].label}</small></span>
                  <strong>{status.monthsToReach != null ? `${Math.ceil(status.monthsToReach)} mo` : "—"}</strong>
                </div>
              ))}
            </div>
          ) : <Empty icon="piggy">Add goals in the Goals tab to see how changes move them.</Empty>}
        </Panel>
      </div>
    </section>
  );
}
