import type { PeriodTotals, Transaction, TransactionType } from "../types";

/** Type of a row that has already been resolved by the app (falls back to the amount sign). */
export const kindOf = (row: Transaction): TransactionType => row.type ?? (row.amount >= 0 ? "income" : "expense");
export const isIncome = (row: Transaction) => kindOf(row) === "income";
export const isExpense = (row: Transaction) => kindOf(row) === "expense";
export const isTransfer = (row: Transaction) => kindOf(row) === "transfer";

export const monthOf = (row: Transaction) => row.date.slice(0, 7);

export const sortRows = (rows: Transaction[]) =>
  [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description));

export const keyOf = (row: Transaction) =>
  [row.date, row.description.trim().toLowerCase(), Number(row.amount).toFixed(2), row.balance ?? ""].join("|");

export function emptyTotals(): PeriodTotals {
  return { income: 0, expenses: 0, transfers: 0, count: 0, net: 0 };
}

/** Income and expenses exclude transfers between the user's own accounts. */
export function totals(rows: Transaction[]): PeriodTotals {
  const result = emptyTotals();
  for (const row of rows) {
    result.count += 1;
    const kind = kindOf(row);
    if (kind === "transfer") result.transfers += row.amount;
    else if (kind === "income") result.income += row.amount;
    else result.expenses += Math.abs(row.amount);
  }
  result.net = result.income - result.expenses;
  return result;
}

/** Totals per month (YYYY-MM) or per day (YYYY-MM-DD), sorted chronologically. */
export function byPeriod(rows: Transaction[], daily = false): [string, PeriodTotals][] {
  const groups: Record<string, Transaction[]> = {};
  for (const row of rows) {
    const key = daily ? row.date : monthOf(row);
    (groups[key] ||= []).push(row);
  }
  return Object.entries(groups)
    .map(([key, group]) => [key, totals(group)] as [string, PeriodTotals])
    .sort(([a], [b]) => a.localeCompare(b));
}

/** Spending per category, largest first. Only real expenses count. */
export function byCategory(rows: Transaction[]): [string, number][] {
  const sums: Record<string, number> = {};
  for (const row of rows) {
    if (!isExpense(row)) continue;
    const name = row.category || "Uncategorized";
    sums[name] = (sums[name] || 0) + Math.abs(row.amount);
  }
  return Object.entries(sums).sort((a, b) => b[1] - a[1]);
}

export function monthsIn(rows: Transaction[]): string[] {
  return [...new Set(rows.map(monthOf))].sort();
}

export function nextMonth(month: string): string {
  const [year, m] = month.split("-").map(Number);
  const date = new Date(year, m, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function daysInMonth(month: string): number {
  const [year, m] = month.split("-").map(Number);
  return new Date(year, m, 0).getDate();
}

export function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export function standardDeviation(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = sum(values) / values.length;
  return Math.sqrt(sum(values.map((value) => (value - mean) ** 2)) / (values.length - 1));
}
