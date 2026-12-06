import type { Transaction } from "../types";
import { isExpense, isTransfer, median, monthOf, monthsIn, sortRows, sum } from "./aggregate";
import { displayName, merchantKey } from "./categorize";
import { currencyScale, money } from "./format";

/* ───────────────────────── Recurring / subscriptions ───────────────────────── */

export type Cadence = "weekly" | "monthly" | "quarterly" | "yearly";

export interface Recurring {
  key: string;
  name: string;
  category: string;
  cadence: Cadence;
  rows: Transaction[];
  averageAmount: number;
  lastAmount: number;
  nextDate: string;
  priceChange?: { from: number; to: number };
  kind: "income" | "expense";
}

const CADENCES: [Cadence, number, number][] = [
  ["weekly", 5, 9],
  ["monthly", 25, 35],
  ["quarterly", 80, 100],
  ["yearly", 340, 390],
];

export const daysBetween = (a: string, b: string) =>
  Math.round((new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / 86_400_000);

export function addDays(date: string, days: number): string {
  const next = new Date(`${date}T12:00:00`);
  next.setDate(next.getDate() + days);
  return next.toISOString().slice(0, 10);
}

function addMonthsClamped(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const target = new Date(year, month - 1 + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
}

/**
 * A merchant is recurring when it appears at least twice, the gaps between payments
 * fit one cadence (≥70% of gaps), and amounts are stable (coefficient of variation < 0.25).
 */
export function findRecurring(rows: Transaction[]): Recurring[] {
  const groups: Record<string, Transaction[]> = {};
  for (const row of rows) {
    if (isTransfer(row)) continue;
    const key = merchantKey(row.description) || row.description.toLowerCase();
    (groups[`${key}|${row.amount < 0 ? "-" : "+"}`] ||= []).push(row);
  }
  const result: Recurring[] = [];
  for (const [key, group] of Object.entries(groups)) {
    if (group.length < 2) continue;
    const whole = evaluateRecurring(key, sortRows(group));
    if (whole) {
      result.push(whole);
      continue;
    }
    // One company can bill several contracts (e.g. two phone plans). Split by amount and test each one.
    const byAmount: Record<string, Transaction[]> = {};
    for (const row of group) (byAmount[Math.round(Math.abs(row.amount))] ||= []).push(row);
    if (Object.keys(byAmount).length < 2) continue;
    for (const [amount, sub] of Object.entries(byAmount)) {
      if (sub.length < 3) continue;
      const item = evaluateRecurring(`${key}|${amount}`, sortRows(sub));
      if (item) result.push(item);
    }
  }
  return result.sort((a, b) => Math.abs(b.averageAmount) - Math.abs(a.averageAmount));
}

/**
 * Tests one chronologically sorted group: the typical gap must match a cadence (≥70% of gaps fit)
 * and most amounts (≥60%) must lie within ±20% of the median amount, which tolerates price changes.
 */
function evaluateRecurring(key: string, sorted: Transaction[]): Recurring | null {
  {
    const gaps = sorted.slice(1).map((row, i) => daysBetween(sorted[i].date, row.date)).filter((gap) => gap > 0);
    if (!gaps.length) return null;
    const typical = median(gaps);
    const cadence = CADENCES.find(([, min, max]) => typical >= min && typical <= max);
    if (!cadence) return null;
    const [name, min, max] = cadence;
    const fitting = gaps.filter((gap) => gap >= min - 2 && gap <= max + 2).length;
    if (fitting / gaps.length < 0.7) return null;
    const amounts = sorted.map((row) => Math.abs(row.amount));
    const typicalAmount = median(amounts);
    if (typicalAmount === 0) return null;
    const stable = amounts.filter((amount) => Math.abs(amount - typicalAmount) / typicalAmount <= 0.2).length;
    if (stable / amounts.length < 0.6) return null;
    const last = sorted[sorted.length - 1];
    // Price change = most recent payment with a different amount, if the new price started within the last 3 payments.
    const changeIndex = sorted.map((row) => row.amount).lastIndexOf(sorted.slice().reverse().find((row) => Math.abs(row.amount - last.amount) >= 0.01)?.amount ?? NaN);
    const previous = changeIndex >= 0 && sorted.length - 1 - changeIndex <= 3 ? sorted[changeIndex] : last;
    const change = Math.abs(last.amount) - Math.abs(previous.amount);
    const nextDate =
      name === "monthly" ? addMonthsClamped(last.date, 1)
      : name === "quarterly" ? addMonthsClamped(last.date, 3)
      : name === "yearly" ? addMonthsClamped(last.date, 12)
      : addDays(last.date, Math.round(typical));
    return {
      key,
      name: displayName(last.description),
      category: String(last.category || "Uncategorized"),
      cadence: name,
      rows: sorted,
      averageAmount: sum(sorted.map((row) => row.amount)) / sorted.length,
      lastAmount: last.amount,
      nextDate,
      kind: last.amount < 0 ? "expense" : "income",
      ...(Math.abs(change) >= 0.5 && Math.abs(change) / Math.abs(previous.amount) >= 0.03
        ? { priceChange: { from: previous.amount, to: last.amount } }
        : {}),
    };
  }
}

/** Monthly cost of a recurring item, normalized by cadence. */
export function monthlyEquivalent(item: Recurring): number {
  const factor = { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 }[item.cadence];
  return item.lastAmount * factor;
}

/* ───────────────────────── Anomalies & alerts ───────────────────────── */

export type InsightKind = "anomaly" | "duplicate" | "hot-category" | "price-change" | "new-recurring";

export interface Insight {
  id: string;
  kind: InsightKind;
  severity: "info" | "warning" | "alert";
  title: string;
  detail: string;
  rows: Transaction[];
}

/** Median absolute deviation based z-score; robust against single outliers. */
export function robustZ(value: number, history: number[]): number {
  const med = median(history);
  const mad = median(history.map((item) => Math.abs(item - med)));
  if (mad === 0) return value > med * 2 && value - med > 20 * currencyScale() ? 10 : 0;
  return (0.6745 * (value - med)) / mad;
}

export function findAnomalies(rows: Transaction[], scopeMonth: string): Insight[] {
  const expenses = rows.filter(isExpense);
  const history = expenses.filter((row) => monthOf(row) < scopeMonth);
  const insights: Insight[] = [];
  for (const row of expenses.filter((item) => monthOf(item) === scopeMonth)) {
    const value = Math.abs(row.amount);
    if (value < 20 * currencyScale()) continue;
    const key = merchantKey(row.description);
    const sameMerchant = history.filter((item) => merchantKey(item.description) === key).map((item) => Math.abs(item.amount));
    const sameCategory = history.filter((item) => (item.category || "Uncategorized") === (row.category || "Uncategorized")).map((item) => Math.abs(item.amount));
    const sample = sameMerchant.length >= 4 ? sameMerchant : sameCategory.length >= 6 ? sameCategory : null;
    if (!sample) continue;
    const z = robustZ(value, sample);
    if (z > 3.5) {
      insights.push({
        id: `anomaly-${row.id || row.date + row.description}`,
        kind: "anomaly",
        severity: "warning",
        title: `Unusually high: ${displayName(row.description)}`,
        detail: `${money.format(value)} is well above your usual ${money.format(median(sample))} for ${sameMerchant.length >= 4 ? "this merchant" : row.category || "this category"}.`,
        rows: [row],
      });
    }
  }
  return insights;
}

export function findDuplicates(rows: Transaction[], windowDays = 3): Insight[] {
  const expenses = sortRows(rows.filter(isExpense));
  const insights: Insight[] = [];
  const used = new Set<Transaction>();
  for (let i = 0; i < expenses.length; i += 1) {
    const a = expenses[i];
    if (used.has(a)) continue;
    for (let j = i + 1; j < expenses.length && daysBetween(a.date, expenses[j].date) <= windowDays; j += 1) {
      const b = expenses[j];
      if (used.has(b) || a.amount !== b.amount) continue;
      if (merchantKey(a.description) !== merchantKey(b.description)) continue;
      used.add(a);
      used.add(b);
      insights.push({
        id: `duplicate-${a.id || a.date}-${b.id || b.date}-${a.description}`,
        kind: "duplicate",
        severity: "alert",
        title: `Possible double charge: ${displayName(a.description)}`,
        detail: `${money.format(Math.abs(a.amount))} was charged twice within ${Math.max(daysBetween(a.date, b.date), 0) || "the same"} day${daysBetween(a.date, b.date) === 1 ? "" : "s"}.`,
        rows: [a, b],
      });
      break;
    }
  }
  return insights;
}

/** Categories spending ≥30% faster than the median of previous months at the same day of month. */
export function findHotCategories(rows: Transaction[], scopeMonth: string, dayOfMonth: number): Insight[] {
  const previousMonths = monthsIn(rows).filter((month) => month < scopeMonth).slice(-6);
  if (!previousMonths.length) return [];
  const expenses = rows.filter(isExpense);
  // Uncategorized is not a real spending area, so a "hot" alert for it would only be noise.
  const categories = [...new Set(expenses.map((row) => row.category || "Uncategorized"))].filter((category) => category !== "Uncategorized");
  const spentUntil = (month: string, category: string) =>
    sum(expenses
      .filter((row) => monthOf(row) === month && (row.category || "Uncategorized") === category && Number(row.date.slice(8, 10)) <= dayOfMonth)
      .map((row) => Math.abs(row.amount)));
  const insights: Insight[] = [];
  for (const category of categories) {
    const current = spentUntil(scopeMonth, category);
    const usual = median(previousMonths.map((month) => spentUntil(month, category)));
    if (current > usual * 1.3 && current - usual > 20 * currencyScale()) {
      insights.push({
        id: `hot-${scopeMonth}-${category}`,
        kind: "hot-category",
        severity: "warning",
        title: `${category} is running hot`,
        detail: `${money.format(current)} spent by day ${dayOfMonth}, usually ${money.format(usual)} at this point (+${Math.round((current / Math.max(usual, 1) - 1) * 100)}%).`,
        rows: expenses.filter((row) => monthOf(row) === scopeMonth && (row.category || "Uncategorized") === category),
      });
    }
  }
  return insights;
}

export function recurringInsights(recurring: Recurring[], scopeMonth: string): Insight[] {
  const insights: Insight[] = [];
  for (const item of recurring) {
    if (item.kind !== "expense") continue;
    const last = item.rows[item.rows.length - 1];
    const recent = item.rows.slice(-2).some((row) => monthOf(row) === scopeMonth);
    if (item.priceChange && recent) {
      insights.push({
        id: `price-${item.key}`,
        kind: "price-change",
        severity: Math.abs(item.priceChange.to) > Math.abs(item.priceChange.from) ? "warning" : "info",
        title: `${item.name} changed price`,
        detail: `${money.format(Math.abs(item.priceChange.from))} → ${money.format(Math.abs(item.priceChange.to))} per ${item.cadence.replace("ly", "")}.`,
        rows: item.rows.slice(-2),
      });
    }
    if (item.rows.length === 2 && monthOf(last) === scopeMonth) {
      insights.push({
        id: `new-${item.key}`,
        kind: "new-recurring",
        severity: "info",
        title: `New ${item.cadence} payment: ${item.name}`,
        detail: `${money.format(Math.abs(item.lastAmount))} detected twice. Next expected around ${item.nextDate}.`,
        rows: item.rows,
      });
    }
  }
  return insights;
}

/** All insights for the most recent month in the data, ordered by severity. */
export function buildInsights(rows: Transaction[], recurring = findRecurring(rows)): Insight[] {
  if (!rows.length) return [];
  const latest = sortRows(rows).at(-1)!;
  const scopeMonth = monthOf(latest);
  const rank = { alert: 0, warning: 1, info: 2 };
  return [
    ...findDuplicates(rows.filter((row) => monthOf(row) >= monthsIn(rows).slice(-2)[0])),
    ...findAnomalies(rows, scopeMonth),
    ...findHotCategories(rows, scopeMonth, Number(latest.date.slice(8, 10))),
    ...recurringInsights(recurring, scopeMonth),
  ].sort((a, b) => rank[a.severity] - rank[b.severity]);
}
