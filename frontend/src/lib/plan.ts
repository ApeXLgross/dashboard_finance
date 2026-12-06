import type { CategoryBudget, Goal, Transaction } from "../types";
import { byCategory, isExpense, median, monthOf, sum, totals } from "./aggregate";
import { completedMonths } from "./forecast";
import { roundStep } from "./format";

/** Suggested limit per category: median of the last completed months, rounded up to a whole step (€5, ¥500). */
export function suggestBudgets(rows: Transaction[]): CategoryBudget[] {
  const months = completedMonths(rows);
  const categories = [...new Set(rows.filter(isExpense).map((row) => row.category || "Uncategorized"))];
  return categories
    .map((category) => {
      const values = months.map((month) => sum(rows
        .filter((row) => isExpense(row) && monthOf(row) === month && (row.category || "Uncategorized") === category)
        .map((row) => Math.abs(row.amount))));
      return { category, limit: Math.ceil(median(values) / roundStep()) * roundStep() };
    })
    .filter((item) => item.limit > 0)
    .sort((a, b) => b.limit - a.limit);
}

export type BudgetStatus = "ok" | "warning" | "over";

export interface BudgetProgress {
  category: string;
  limit: number;
  carried: number;
  spent: number;
  ratio: number;
  status: BudgetStatus;
}

export function previousMonth(month: string): string {
  const [year, m] = month.split("-").map(Number);
  const date = new Date(year, m - 2, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function budgetProgress(rows: Transaction[], budgets: CategoryBudget[], month: string, rollover = false): BudgetProgress[] {
  const spentIn = (m: string) => Object.fromEntries(byCategory(rows.filter((row) => monthOf(row) === m)));
  const current = spentIn(month);
  const previous = rollover ? spentIn(previousMonth(month)) : {};
  const hasPrevious = rollover && rows.some((row) => monthOf(row) === previousMonth(month));
  return budgets.map(({ category, limit }) => {
    const carried = hasPrevious ? Math.max(0, limit - (previous[category] || 0)) : 0;
    const available = limit + carried;
    const spent = current[category] || 0;
    const ratio = available > 0 ? spent / available : spent > 0 ? Infinity : 0;
    return { category, limit, carried, spent, ratio, status: ratio >= 1 ? "over" : ratio >= 0.8 ? "warning" : "ok" };
  });
}

export function monthsUntil(from: string, to: string): number {
  const a = new Date(`${from}T12:00:00`);
  const b = new Date(`${to}T12:00:00`);
  return Math.max(0, (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + (b.getDate() - a.getDate()) / 30);
}

export type GoalHealth = "done" | "on-track" | "tight" | "off-track";

export interface GoalStatus {
  goal: Goal;
  remaining: number;
  monthsLeft: number;
  requiredMonthly: number;
  allocatedMonthly: number;
  monthsToReach: number | null;
  health: GoalHealth;
  progress: number;
}

/**
 * Splits the monthly surplus across goals in proportion to what each needs and
 * compares the allocation with the required monthly saving.
 */
export function goalStatuses(goals: Goal[], monthlySurplus: number, today: string): GoalStatus[] {
  const base = goals.map((goal) => {
    const remaining = Math.max(0, goal.target - goal.saved);
    const monthsLeft = monthsUntil(today, goal.deadline);
    const requiredMonthly = remaining === 0 ? 0 : remaining / Math.max(monthsLeft, 1);
    return { goal, remaining, monthsLeft, requiredMonthly };
  });
  const totalRequired = sum(base.map((item) => item.requiredMonthly));
  const surplus = Math.max(0, monthlySurplus);
  return base.map((item) => {
    const allocatedMonthly = totalRequired > 0 ? surplus * (item.requiredMonthly / totalRequired) : 0;
    const monthsToReach = item.remaining === 0 ? 0 : allocatedMonthly > 0 ? item.remaining / allocatedMonthly : null;
    const health: GoalHealth =
      item.remaining === 0 ? "done"
      : allocatedMonthly >= item.requiredMonthly - 0.005 ? "on-track"
      : allocatedMonthly >= item.requiredMonthly * 0.75 ? "tight"
      : "off-track";
    return { ...item, allocatedMonthly, monthsToReach, health, progress: item.goal.target ? Math.min(1, item.goal.saved / item.goal.target) : 0 };
  });
}

export interface WhatIf {
  cuts: Record<string, number>;
  cancelled: string[];
}

/** New monthly surplus after category cuts and cancelled recurring payments (monthly amounts given as positive costs). */
export function applyWhatIf(baseSurplus: number, scenario: WhatIf, recurringMonthlyCost: Record<string, number>): number {
  const cutTotal = sum(Object.values(scenario.cuts).map((value) => Math.max(0, value)));
  const cancelTotal = sum(scenario.cancelled.map((key) => recurringMonthlyCost[key] || 0));
  return baseSurplus + cutTotal + cancelTotal;
}

export interface MonthReview {
  month: string;
  previous: string | null;
  income: number;
  expenses: number;
  net: number;
  incomeChange: number;
  expenseChange: number;
  topChanges: { category: string; current: number; before: number; change: number }[];
}

export function monthInReview(rows: Transaction[], month: string): MonthReview {
  const current = rows.filter((row) => monthOf(row) === month);
  const prevKey = previousMonth(month);
  const before = rows.filter((row) => monthOf(row) === prevKey);
  const now = totals(current);
  const then = totals(before);
  const currentCats = Object.fromEntries(byCategory(current));
  const beforeCats = Object.fromEntries(byCategory(before));
  const names = [...new Set([...Object.keys(currentCats), ...Object.keys(beforeCats)])];
  const topChanges = names
    .map((category) => ({ category, current: currentCats[category] || 0, before: beforeCats[category] || 0, change: (currentCats[category] || 0) - (beforeCats[category] || 0) }))
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, 3);
  return {
    month,
    previous: before.length ? prevKey : null,
    income: now.income,
    expenses: now.expenses,
    net: now.net,
    incomeChange: now.income - then.income,
    expenseChange: now.expenses - then.expenses,
    topChanges,
  };
}
