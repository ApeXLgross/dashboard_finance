import type { Transaction } from "../types";
import { daysInMonth, isExpense, isIncome, median, monthOf, monthsIn, nextMonth, sortRows, standardDeviation, sum } from "./aggregate";
import { addDays, monthlyEquivalent, type Recurring } from "./insights";

const recurringRowSet = (recurring: Recurring[]) => new Set(recurring.flatMap((item) => item.rows));

/** Months before the latest one; the latest is usually still in progress. Falls back to all months. */
export function completedMonths(rows: Transaction[], limit = 6): string[] {
  const months = monthsIn(rows);
  const previous = months.slice(0, -1);
  return (previous.length ? previous : months).slice(-limit);
}

export interface NextMonthForecast {
  month: string;
  income: number;
  expenses: number;
  net: number;
  fixedExpenses: number;
  fixedIncome: number;
  variableByCategory: [string, number][];
  low: number;
  high: number;
  basisMonths: number;
}

/**
 * Next-month forecast = recurring items (normalized to a month) + median variable spending per
 * category over the last completed months. The band uses the spread of past monthly expenses.
 */
export function forecastNextMonth(rows: Transaction[], recurring: Recurring[]): NextMonthForecast | null {
  if (!rows.length) return null;
  const months = completedMonths(rows);
  const fixedRows = recurringRowSet(recurring);
  const fixedExpenses = sum(recurring.filter((item) => item.kind === "expense").map((item) => Math.abs(monthlyEquivalent(item))));
  const fixedIncome = sum(recurring.filter((item) => item.kind === "income").map((item) => monthlyEquivalent(item)));
  const variable = rows.filter((row) => !fixedRows.has(row) && months.includes(monthOf(row)));
  const categories = [...new Set(variable.filter(isExpense).map((row) => row.category || "Uncategorized"))];
  const variableByCategory = categories
    .map((category) => [
      category,
      median(months.map((month) => sum(variable
        .filter((row) => isExpense(row) && monthOf(row) === month && (row.category || "Uncategorized") === category)
        .map((row) => Math.abs(row.amount))))),
    ] as [string, number])
    .filter(([, value]) => value > 0)
    .sort((a, b) => b[1] - a[1]);
  const variableIncome = median(months.map((month) => sum(variable.filter((row) => isIncome(row) && monthOf(row) === month).map((row) => row.amount))));
  const income = fixedIncome + variableIncome;
  const expenses = fixedExpenses + sum(variableByCategory.map(([, value]) => value));
  const monthlyExpenses = months.map((month) => sum(rows.filter((row) => isExpense(row) && monthOf(row) === month).map((row) => Math.abs(row.amount))));
  const spread = Math.max(standardDeviation(monthlyExpenses), expenses * 0.08);
  return {
    month: nextMonth(monthsIn(rows).at(-1)!),
    income,
    expenses,
    net: income - expenses,
    fixedExpenses,
    fixedIncome,
    variableByCategory,
    low: income - (expenses + spread),
    high: income - Math.max(0, expenses - spread),
    basisMonths: months.length,
  };
}

export interface MonthEndProjection {
  month: string;
  asOf: string;
  daysLeft: number;
  currentBalance: number | null;
  upcoming: { name: string; date: string; amount: number }[];
  upcomingTotal: number;
  variableDaily: number;
  projectedBalance: number | null;
  projectedNet: number;
  band: number;
  safePerDay: number;
}

/** Projects the end of the latest month from its last known balance, bills still due, and usual daily spending. */
export function projectMonthEnd(rows: Transaction[], recurring: Recurring[], savingsTarget = 0): MonthEndProjection | null {
  if (!rows.length) return null;
  const sorted = sortRows(rows);
  const asOf = sorted.at(-1)!.date;
  const month = asOf.slice(0, 7);
  const monthEnd = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
  const daysLeft = Math.max(0, daysInMonth(month) - Number(asOf.slice(8, 10)));
  const withBalance = sorted.filter((row) => row.balance != null && Number.isFinite(row.balance));
  const currentBalance = withBalance.length ? Number(withBalance.at(-1)!.balance) : null;

  const upcoming: MonthEndProjection["upcoming"] = [];
  for (const item of recurring) {
    const step = { weekly: 7, monthly: 0, quarterly: 0, yearly: 0 }[item.cadence];
    let date = item.nextDate;
    while (date > asOf && date <= monthEnd) {
      upcoming.push({ name: item.name, date, amount: item.lastAmount });
      if (!step) break;
      date = addDays(date, step);
    }
  }
  upcoming.sort((a, b) => a.date.localeCompare(b.date));
  const upcomingTotal = sum(upcoming.map((item) => item.amount));

  const fixedRows = recurringRowSet(recurring);
  const months = completedMonths(rows);
  const variableDaily = median(months.map((m) =>
    sum(rows.filter((row) => isExpense(row) && !fixedRows.has(row) && monthOf(row) === m).map((row) => Math.abs(row.amount))) / daysInMonth(m)));
  const monthlyVariable = months.map((m) => sum(rows.filter((row) => isExpense(row) && !fixedRows.has(row) && monthOf(row) === m).map((row) => Math.abs(row.amount))));
  const band = standardDeviation(monthlyVariable) * (daysLeft / daysInMonth(month)) || variableDaily * daysLeft * 0.15;

  const current = rows.filter((row) => monthOf(row) === month);
  const currentNet = sum(current.filter(isIncome).map((row) => row.amount)) - sum(current.filter(isExpense).map((row) => Math.abs(row.amount)));
  const variableSpend = variableDaily * daysLeft;
  const projectedNet = currentNet + upcomingTotal - variableSpend;

  const monthlyFixedExpense = sum(recurring.filter((item) => item.kind === "expense").map((item) => Math.abs(monthlyEquivalent(item))));
  const expectedIncome = Math.max(
    sum(current.filter(isIncome).map((row) => row.amount)) + sum(upcoming.filter((item) => item.amount > 0).map((item) => item.amount)),
    median(months.map((m) => sum(rows.filter((row) => isIncome(row) && monthOf(row) === m).map((row) => row.amount)))),
  );
  const variableSpentSoFar = sum(current.filter((row) => isExpense(row) && !fixedRows.has(row)).map((row) => Math.abs(row.amount)));
  const safePerDay = daysLeft ? Math.max(0, expectedIncome - monthlyFixedExpense - savingsTarget - variableSpentSoFar) / daysLeft : 0;

  return {
    month,
    asOf,
    daysLeft,
    currentBalance,
    upcoming,
    upcomingTotal,
    variableDaily,
    projectedBalance: currentBalance == null ? null : currentBalance + upcomingTotal - variableSpend,
    projectedNet,
    band,
    safePerDay,
  };
}
