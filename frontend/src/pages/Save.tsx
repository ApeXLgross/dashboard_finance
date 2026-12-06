import React, { useMemo, useState } from "react";
import type { CutPriority, Goal, SavingsLine } from "../types";
import { currencyScale, currencySymbol, fullDate, money, percent } from "../lib/format";
import { LINE_PRESETS, floorOf, linesFromLedger, monthsToSave, optimizeSavings, planDreams } from "../lib/savings";
import { useApp } from "../state";
import { CategoryIcon } from "../components/AppIcon";
import Icon from "../components/Icon";
import { Empty, Panel, ProgressRing, Segmented, Stat } from "../components/ui";

const PRIORITY_LABEL: Record<CutPriority, string> = { first: "Cut first", normal: "Normal", last: "Cut last" };
const newId = () => crypto.randomUUID();

/** Number input that allows an empty field while typing. */
function MoneyInput({ value, onChange, label, placeholder }: { value: number; onChange: (value: number) => void; label: string; placeholder?: string }) {
  return (
    <input type="number" inputMode="decimal" min={0} step="any" aria-label={label} placeholder={placeholder ?? "0"}
      value={Number.isFinite(value) && value !== 0 ? value : ""}
      onChange={(event) => onChange(Math.max(0, Number(event.target.value) || 0))} />
  );
}

/**
 * Savings planner: a yearly target, monthly costs marked fixed or flexible, an optimizer that only
 * trims flexible costs, and dreams with the monthly amount they need.
 */
export default function Save() {
  const { rows, plan, setPlan, today, notify } = useApp();
  const [view, setView] = useState<"month" | "year">("month");
  const [preset, setPreset] = useState("");
  const [dream, setDream] = useState({ name: "", target: "", saved: "", months: "12" });
  const step = currencyScale(); // round suggestions to €1 / ¥100
  const lines = plan.lines ?? [];
  const yearlyTarget = Math.round(plan.savingsTarget * 12 * 100) / 100;
  const factor = view === "year" ? 12 : 1;
  const show = (value: number) => money.format(value * factor);
  const per = view === "year" ? "/year" : "/month";

  const result = useMemo(() => optimizeSavings(plan.income, lines, yearlyTarget, step), [plan.income, lines, yearlyTarget, step]);
  const dreams = useMemo(() => planDreams(plan.goals, Math.max(0, result.surplusAfter), today), [plan.goals, result.surplusAfter, today]);
  const coverage = result.required > 0 ? Math.max(0, result.surplusAfter) / result.required : 1;

  const setLines = (next: SavingsLine[]) => setPlan({ ...plan, lines: next });
  const updateLine = (id: string, patch: Partial<SavingsLine>) => setLines(lines.map((line) => (line.id === id ? { ...line, ...patch } : line)));

  const fillFromStatements = () => {
    const built = linesFromLedger(rows, step);
    if (!built.lines.length) {
      notify("Import statements first — or add your costs by hand.", "info");
      return;
    }
    setPlan({ ...plan, income: built.income || plan.income, lines: built.lines });
    notify(`Filled from your statements: ${built.lines.length} cost lines from your typical month.`, "success");
  };

  const addLine = () => {
    const found = LINE_PRESETS.find((item) => item.name === preset);
    setLines([...lines, found
      ? { id: newId(), name: found.name, amount: 0, fixed: found.fixed, priority: found.priority, category: found.category }
      : { id: newId(), name: preset.trim() || "New cost", amount: 0, fixed: false, priority: "normal" }]);
    setPreset("");
  };

  const applyBudgets = () => {
    const limits: Record<string, number> = {};
    for (const line of result.lines) if (line.category && !line.fixed) limits[line.category] = (limits[line.category] || 0) + line.newAmount;
    const budgets = Object.entries(limits).filter(([, limit]) => limit > 0).map(([category, limit]) => ({ category, limit: Math.round(limit) }));
    if (!budgets.length) {
      notify("Give flexible lines a category (fill from statements or use a preset) to apply them as budgets.", "info");
      return;
    }
    const others = plan.budgets.filter((budget) => !limits[budget.category]);
    setPlan({ ...plan, budgets: [...others, ...budgets] });
    notify(`${budgets.length} budgets updated. Track them in Plan → Budget.`, "success");
  };

  const addDream = () => {
    const target = Number(dream.target);
    const months = Math.max(1, Number(dream.months) || 12);
    if (!dream.name.trim() || !(target > 0)) return;
    const [y, m, d] = today.split("-").map(Number);
    const deadline = new Date(y, m - 1 + months, Math.min(d, 28));
    const goal: Goal = {
      id: newId(), name: dream.name.trim(), target, saved: Math.max(0, Number(dream.saved) || 0),
      deadline: `${deadline.getFullYear()}-${String(deadline.getMonth() + 1).padStart(2, "0")}-${String(deadline.getDate()).padStart(2, "0")}`,
    };
    setPlan({ ...plan, goals: [...plan.goals, goal] });
    setDream({ name: "", target: "", saved: "", months: "12" });
  };

  const symbol = currencySymbol();
  const example = (value: number) => `${symbol}${(value * currencyScale()).toLocaleString("en-US")}`;

  return (
    <div className="save-page">
      <section className="grid-2">
        <Panel eyebrow="YOUR TARGET" title="How much do you want to save?" subtitle="Enter your monthly take-home pay and a yearly savings goal."
          actions={<Segmented<"month" | "year"> label="Show amounts" value={view} onChange={setView} options={[{ value: "month", label: "Monthly" }, { value: "year", label: "Yearly" }]} />}>
          <div className="form-grid">
            <label>Monthly income ({symbol})
              <MoneyInput label="Monthly income" value={plan.income} onChange={(income) => setPlan({ ...plan, income })} placeholder={example(3000)} />
            </label>
            <label>Savings goal per year ({symbol})
              <MoneyInput label="Yearly savings goal" value={yearlyTarget} onChange={(value) => setPlan({ ...plan, savingsTarget: value / 12 })} placeholder={example(10000)} />
            </label>
          </div>
          <div className="chip-row">
            {[5000, 10000, 20000].map((value) => (
              <button key={value} className="chip-button" onClick={() => setPlan({ ...plan, savingsTarget: (value * currencyScale()) / 12 })}>{example(value)} / year</button>
            ))}
          </div>
          <div className="stat-row three">
            <Stat label={`Needed ${per}`} value={show(result.required)} />
            <Stat label={`Left over now ${per}`} value={show(result.surplusBefore)} tone={result.surplusBefore < 0 ? "negative" : "positive"} />
            <Stat label={result.gapBefore > 0 ? `Missing ${per}` : `Extra ${per}`} value={show(Math.abs(result.gapBefore))} tone={result.gapBefore > 0 ? "negative" : "positive"} />
          </div>
        </Panel>

        <Panel eyebrow="RESULT" title={!lines.length ? "Add your costs" : result.options ? "Not fully reachable yet" : result.gapBefore > 0 ? "Reachable with small cuts" : "You are on track"}>
          {!lines.length ? (
            <Empty icon="piggy">Add your monthly costs below — mark rent and insurance as <b>fixed</b>, everything else as <b>flexible</b>. {rows.length > 0 && "Or fill them from your statements."}</Empty>
          ) : (
            <div className="save-result">
              <ProgressRing value={coverage} size={112} stroke={11} tone={result.options ? "warning" : "positive"}>
                <b>{percent(Math.min(coverage, 9.99))}</b><small>of goal</small>
              </ProgressRing>
              <div>
                <p className="save-headline">
                  {result.options
                    ? <>Even with the suggested cuts you can save <b>{show(Math.max(0, result.surplusAfter))}</b>{per} — <b>{show(result.gapAfter)}</b> short.</>
                    : result.gapBefore > 0
                      ? <>Trim flexible costs by <b>{show(result.surplusAfter - result.surplusBefore)}</b>{per} and you save <b>{show(result.surplusAfter)}</b>{per}. Fixed costs stay the same.</>
                      : <>You can save <b>{show(result.surplusBefore)}</b>{per} without any cuts — {show(-result.gapBefore)} more than your goal.</>}
                </p>
                {result.options && (
                  <ul className="save-options">
                    <li><Icon name="trendUp" size={15} />Earn <b>{money.format(result.options.extraIncome)}</b> more per month ({money.format(result.options.extraIncome * 12)} per year)</li>
                    <li><Icon name="calendar" size={15} />Or reach {money.format(yearlyTarget)} in <b>{result.options.monthsForTarget ?? "—"} months</b> instead of 12</li>
                    <li><Icon name="target" size={15} />Or set a goal of <b>{money.format(result.options.reachableYearly)}</b> per year</li>
                    <li><Icon name="sliders" size={15} />Or lower the floor of flexible costs, or review a fixed cost (cheaper insurance, contract, rent)</li>
                  </ul>
                )}
                <div className="income-split" aria-label="Where your income goes">
                  {plan.income > 0 && [
                    ["fixed", result.fixedTotal, "Fixed"],
                    ["flexible", result.flexibleTotal - (result.surplusAfter - result.surplusBefore), "Flexible"],
                    ["saving", Math.max(0, result.surplusAfter), "Saving"],
                  ].map(([kind, value, label]) => (
                    <i key={kind as string} className={kind as string} style={{ flexGrow: Math.max(0, value as number) }} title={`${label}: ${money.format(value as number)}/month`} />
                  ))}
                </div>
                <div className="legend split-legend">
                  <span><i className="swatch fixed" />Fixed {money.format(result.fixedTotal)}</span>
                  <span><i className="swatch flexible" />Flexible</span>
                  <span><i className="swatch saving" />Saving</span>
                </div>
              </div>
            </div>
          )}
        </Panel>
      </section>

      <Panel eyebrow="MONTHLY COSTS" title="Your costs" subtitle="Fixed costs are kept as they are. Flexible costs can be lowered down to their floor — “Cut first” lines are lowered before “Cut last” ones."
        actions={rows.length > 0 ? <button className="button ghost small" onClick={fillFromStatements}><Icon name="sparkle" size={14} />Fill from statements</button> : undefined}>
        {lines.length > 0 && (
          <div className="cost-table">
            <div className="cost-head"><span>Cost</span><span>{symbol} per month</span><span>Type</span><span>Lowest OK</span><span>Priority</span><span>Suggested</span><span /></div>
            {result.lines.map((line) => (
              <div key={line.id} className={`cost-row ${line.fixed ? "fixed" : ""}`}>
                <span className="cost-name">
                  <CategoryIcon category={line.category || (line.fixed ? "Housing" : "Other")} size={30} />
                  <input value={line.name} aria-label="Name" onChange={(e) => updateLine(line.id, { name: e.target.value })} />
                </span>
                <label className="cell cell-amount"><small>{symbol} per month</small><MoneyInput label={`${line.name} per month`} value={line.amount} onChange={(amount) => updateLine(line.id, { amount })} /></label>
                <button className={`chip-button type-toggle ${line.fixed ? "is-fixed" : ""}`} onClick={() => updateLine(line.id, { fixed: !line.fixed })} title="Tap to switch">
                  <Icon name={line.fixed ? "lock" : "sliders"} size={13} />{line.fixed ? "Fixed" : "Flexible"}
                </button>
                {line.fixed ? <span className="cell cell-floor muted">—</span> : (
                  <label className="cell cell-floor"><small>Lowest OK</small><MoneyInput label={`Lowest acceptable ${line.name}`} value={line.floor ?? 0} placeholder={money.format(floorOf(line))} onChange={(floor) => updateLine(line.id, { floor: floor || undefined })} /></label>
                )}
                {line.fixed ? <span className="cell cell-priority muted">kept as is</span> : (
                  <label className="cell cell-priority"><small>Priority</small>
                    <select aria-label="Cut priority" value={line.priority || "normal"} onChange={(e) => updateLine(line.id, { priority: e.target.value as CutPriority })}>
                      {Object.entries(PRIORITY_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                )}
                <span className="cost-suggested">
                  <b>{money.format(line.newAmount)}</b>
                  {line.cut > 0 && <small className="negative">−{money.format(line.cut)} ({percent(line.cut / line.amount)})</small>}
                </span>
                <button className="icon-button" aria-label={`Remove ${line.name}`} onClick={() => setLines(lines.filter((item) => item.id !== line.id))}><Icon name="close" size={14} /></button>
              </div>
            ))}
            <div className="cost-total">
              <span>Total costs now <b>{money.format(result.fixedTotal + result.flexibleTotal)}</b></span>
              <span>With the plan <b>{money.format(plan.income - result.surplusAfter)}</b></span>
            </div>
          </div>
        )}
        <form className="add-row" onSubmit={(event) => { event.preventDefault(); addLine(); }}>
          <input list="cost-presets" value={preset} onChange={(e) => setPreset(e.target.value)} placeholder="Add a cost: Rent, Groceries, Insurance, Extra… or type your own" aria-label="New cost" />
          <datalist id="cost-presets">{LINE_PRESETS.map((item) => <option key={item.name} value={item.name}>{item.fixed ? "Fixed" : "Flexible"}</option>)}</datalist>
          <button className="button primary small" type="submit"><Icon name="plus" size={14} />Add</button>
        </form>
        <div className="chip-row">
          {LINE_PRESETS.filter((item) => !lines.some((line) => line.name === item.name)).slice(0, 8).map((item) => (
            <button key={item.name} className="chip-button" onClick={() => setLines([...lines, { id: newId(), name: item.name, amount: 0, fixed: item.fixed, priority: item.priority, category: item.category }])}>
              <Icon name="plus" size={12} />{item.name}
            </button>
          ))}
        </div>
        {lines.length > 0 && result.lines.some((line) => line.cut > 0) && (
          <div className="sheet-actions start">
            <button className="button ghost small" onClick={applyBudgets}><Icon name="check" size={14} />Use suggestions as monthly budgets</button>
          </div>
        )}
      </Panel>

      <Panel eyebrow="DREAMS" title="Save for a dream" subtitle={`Funded from what you can save each month (${money.format(Math.max(0, result.surplusAfter))} with the plan above).`}>
        {dreams.length ? (
          <div className="dream-list">
            {dreams.map((item) => {
              const reachable = item.shortfall <= 0.005;
              return (
                <article key={item.goal.id} className="dream">
                  <ProgressRing value={item.progress} size={58} stroke={6} tone={reachable ? "positive" : "warning"}><b>{percent(item.progress)}</b></ProgressRing>
                  <div className="dream-body">
                    <header>
                      <b>{item.goal.name}</b>
                      <span className={`chip ${reachable ? "positive" : "warning"}`}>{reachable ? "On track" : "Needs more"}</span>
                    </header>
                    <p>{money.format(item.goal.saved)} of {money.format(item.goal.target)} · by {fullDate(item.goal.deadline)}</p>
                    <ul>
                      <li>Save <b>{money.format(item.requiredMonthly)}</b> every month to reach it in time ({Math.max(1, Math.round(item.monthsLeft))} months).</li>
                      <li>Your plan gives it <b>{money.format(item.allocatedMonthly)}</b>/month{item.reachDate ? ` → reached around ${fullDate(item.reachDate)}` : " → not reachable at the moment"}.</li>
                      {!reachable && (
                        <li className="negative">Add <b>{money.format(item.shortfall)}</b>/month: earn more, cut flexible costs further, or move the date — at {money.format(item.requiredMonthly * 1.25)}/month it takes {monthsToSave(item.remaining, item.requiredMonthly * 1.25)} months.</li>
                      )}
                    </ul>
                  </div>
                  <div className="dream-actions">
                    <MoneyInput label={`Saved for ${item.goal.name}`} value={item.goal.saved} onChange={(saved) => setPlan({ ...plan, goals: plan.goals.map((goal) => (goal.id === item.goal.id ? { ...goal, saved } : goal)) })} />
                    <button className="icon-button" aria-label={`Remove ${item.goal.name}`} onClick={() => setPlan({ ...plan, goals: plan.goals.filter((goal) => goal.id !== item.goal.id) })}><Icon name="trash" size={14} /></button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : <Empty icon="sparkle">No dreams yet — for example a trip, a car, or {example(5000)} for a rainy-day fund.</Empty>}
        <form className="dream-form" onSubmit={(event) => { event.preventDefault(); addDream(); }}>
          <input value={dream.name} onChange={(e) => setDream({ ...dream, name: e.target.value })} placeholder="Dream, e.g. Trip to Japan" aria-label="Dream name" />
          <input type="number" inputMode="decimal" min={0} value={dream.target} onChange={(e) => setDream({ ...dream, target: e.target.value })} placeholder={`Cost (${symbol})`} aria-label="Dream cost" />
          <input type="number" inputMode="decimal" min={0} value={dream.saved} onChange={(e) => setDream({ ...dream, saved: e.target.value })} placeholder="Already saved" aria-label="Already saved" />
          <select value={dream.months} onChange={(e) => setDream({ ...dream, months: e.target.value })} aria-label="Reach it in">
            {[3, 6, 12, 18, 24, 36, 60].map((months) => <option key={months} value={months}>in {months} months</option>)}
          </select>
          <button className="button primary small" type="submit" disabled={!dream.name.trim() || !(Number(dream.target) > 0)}><Icon name="plus" size={14} />Add dream</button>
        </form>
      </Panel>
    </div>
  );
}
