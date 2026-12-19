import type { Transaction } from "../types";
import { isExpense, isIncome, isTransfer, monthOf, sum } from "./aggregate";
import { displayName, merchantKey } from "./categorize";

/** A payee paid in several different months, e.g. rent, a phone contract or a monthly transfer to someone. */
export interface RegularPayee {
  key: string;
  name: string;
  category: string;
  months: string[];
  rows: Transaction[];
  /** Average paid per month in which the payee appears (positive number). */
  perMonth: number;
  lastAmount: number;
  lastDate: string;
  transfer: boolean;
  /** Found by `frequentPayees`: an uncategorized payee paid many times, not a monthly regular. */
  frequent?: boolean;
}

/** Minimum number of different months before a payee gets its own line. */
export const MIN_MONTHS = 3;
/** Payees paid more often than this per month (supermarkets, cafés) stay in their category. */
const MAX_PER_MONTH = 2;

const KEEP_UPPER = new Set(["GmbH", "AG", "KG", "SE", "UG", "e.V.", "AOK", "TK", "DB", "BVG", "HUK", "ADAC", "DM", "SA", "SL", "SAS", "SARL", "LLC", "LTD", "PLC"]);

/** "DRILLISCH ONLINE GMBH 12345 Ref…" → "Drillisch Online GmbH"; "Überweisung Arun Pakhrin" → "Arun Pakhrin". */
export function payeeName(description: string): string {
  // "Transfer to JANE DOE" / "Payment from …" / "To J DOE" → the person or shop.
  const name = displayName(description).replace(/^(?:(?:transfer|payment|sent|money)\s+)?(?:to|from)\s+(?=\S)/i, "");
  const words = name.split(/\s+/).filter(Boolean).slice(0, 4);
  return words
    .map((word) => {
      const known = [...KEEP_UPPER].find((item) => item.toLowerCase() === word.toLowerCase());
      if (known) return known;
      return /^[A-ZÄÖÜ]{3,}$/.test(word) ? word[0] + word.slice(1).toLowerCase() : word;
    })
    .join(" ") || description;
}

/** Outgoing payments grouped by payee; payees seen in at least `minMonths` different months are returned, largest first. */
export function regularPayees(rows: Transaction[], minMonths = MIN_MONTHS): RegularPayee[] {
  const groups = new Map<string, Transaction[]>();
  for (const row of rows) {
    if (row.amount >= 0) continue;
    const key = merchantKey(row.description);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  const result: RegularPayee[] = [];
  for (const [key, group] of groups) {
    const months = [...new Set(group.map(monthOf))].sort();
    if (months.length < minMonths || group.length / months.length > MAX_PER_MONTH) continue;
    const sorted = [...group].sort((a, b) => a.date.localeCompare(b.date));
    const last = sorted[sorted.length - 1];
    result.push({
      key,
      name: payeeName(last.description),
      category: String(last.category || "Uncategorized"),
      months,
      rows: sorted,
      perMonth: Math.abs(sum(group.map((row) => row.amount))) / months.length,
      lastAmount: last.amount,
      lastDate: last.date,
      transfer: group.every(isTransfer),
    });
  }
  return result.sort((a, b) => b.perMonth - a.perMonth);
}

/** Minimum number of payments before an uncategorized payee gets its own line. */
export const MIN_FREQUENT = 3;
const UNNAMED = new Set(["Uncategorized", "Other", ""]);

/**
 * Payees without a real category (Uncategorized or Other) that keep coming back — several times on
 * one day, or in two or more months. They get their own line under their name instead of
 * disappearing into "Uncategorized".
 */
export function frequentPayees(rows: Transaction[]): RegularPayee[] {
  const groups = new Map<string, Transaction[]>();
  for (const row of rows) {
    if (row.amount >= 0 || isTransfer(row) || !UNNAMED.has(String(row.category || ""))) continue;
    const key = merchantKey(row.description);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  const result: RegularPayee[] = [];
  for (const [key, group] of groups) {
    if (group.length < MIN_FREQUENT) continue;
    const months = [...new Set(group.map(monthOf))].sort();
    const perDay = new Map<string, number>();
    group.forEach((row) => perDay.set(row.date, (perDay.get(row.date) || 0) + 1));
    if (months.length < 2 && Math.max(...perDay.values()) < MIN_FREQUENT) continue;
    const sorted = [...group].sort((a, b) => a.date.localeCompare(b.date));
    const last = sorted[sorted.length - 1];
    result.push({
      key,
      name: payeeName(last.description),
      category: String(last.category || "Uncategorized"),
      months,
      rows: sorted,
      perMonth: Math.abs(sum(group.map((row) => row.amount))) / months.length,
      lastAmount: last.amount,
      lastDate: last.date,
      transfer: false,
      frequent: true,
    });
  }
  return result.sort((a, b) => b.perMonth - a.perMonth);
}

/**
 * Shows a frequent payee's name as the category of its uncategorized rows, so "bet365" appears in
 * lists and charts instead of "Uncategorized". Only for display: the saved rows are not changed,
 * and a category the user picked (even "Uncategorized") is kept.
 */
export function nameFrequentPayees<T extends Transaction>(rows: T[]): T[] {
  // "Uncategorized" and the catch-all "Other" (plain transfers, money-transfer apps) say nothing about
  // who was paid, so a frequent payee's own name is shown instead.
  const unnamed = (row: Transaction) => UNNAMED.has(String(row.category || "Uncategorized")) && row.categorySource !== "user";
  const names = new Map(frequentPayees(rows.filter(unnamed)).map((payee) => [payee.key, payee.name]));
  const incomeNames = repeatedIncomeSources(rows);
  if (!names.size && !incomeNames.size) return rows;
  return rows.map((row) => {
    if (row.categorySource === "user" || isTransfer(row)) return row;
    if (isIncome(row)) {
      const name = (row.category || "Income") === "Income" ? incomeNames.get(merchantKey(row.description)) : undefined;
      return name ? { ...row, category: name } : row;
    }
    if (!unnamed(row)) return row;
    const name = names.get(merchantKey(row.description));
    return name ? { ...row, category: name } : row;
  });
}

/**
 * Income that comes from the same place more than once — twice in one month, or in two or more
 * months (top-ups, a person who pays you back, a salary) — is shown under that name instead of "Income".
 * Totals are not affected: income is recognised by its type, not by this label.
 */
function repeatedIncomeSources(rows: Transaction[]): Map<string, string> {
  const groups = new Map<string, Transaction[]>();
  for (const row of rows) {
    if (!isIncome(row) || row.categorySource === "user" || (row.category || "Income") !== "Income") continue;
    const key = merchantKey(row.description);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  const names = new Map<string, string>();
  for (const [key, group] of groups) {
    const perMonth = new Map<string, number>();
    group.forEach((row) => perMonth.set(monthOf(row), (perMonth.get(monthOf(row)) || 0) + 1));
    if (perMonth.size < 2 && Math.max(...perMonth.values()) < 2) continue;
    const latest = group.reduce((a, b) => (b.date > a.date ? b : a));
    names.set(key, payeeName(latest.description));
  }
  return names;
}

/** Every payee that gets its own line in "Where it went": monthly regulars plus frequent unnamed payees. */
export function namedPayees(rows: Transaction[]): RegularPayee[] {
  const regular = regularPayees(rows);
  const keys = new Set(regular.map((payee) => payee.key));
  return [...regular, ...frequentPayees(rows).filter((payee) => !keys.has(payee.key))];
}

export interface BreakdownLine {
  name: string;
  /** Category used for the icon and colour. */
  category: string;
  value: number;
  rows: Transaction[];
  /** The line is one payee under its own name. */
  regular: boolean;
  /** Small tag next to the name ("regular", "frequent"). */
  tag?: string;
  /** Second line under the name, e.g. the main payers of an income source. */
  detail?: string;
}

/**
 * Spending split so regular payees have their own line and everything else stays in its category.
 * The lines add up to the period's expenses.
 */
export function payeeBreakdown(periodRows: Transaction[], payees: RegularPayee[]): BreakdownLine[] {
  const byKey = new Map(payees.map((payee) => [payee.key, payee]));
  const lines = new Map<string, BreakdownLine>();
  for (const row of periodRows) {
    if (!isExpense(row)) continue;
    const payee = byKey.get(merchantKey(row.description));
    const id = payee ? `payee:${payee.key}` : `category:${row.category || "Uncategorized"}`;
    if (!lines.has(id)) {
      lines.set(id, payee
        ? { name: payee.name, category: payee.category, value: 0, rows: [], regular: true, tag: payee.frequent ? "frequent" : "regular" }
        : { name: String(row.category || "Uncategorized"), category: String(row.category || "Uncategorized"), value: 0, rows: [], regular: false });
    }
    const line = lines.get(id)!;
    line.value += Math.abs(row.amount);
    line.rows.push(row);
  }
  return [...lines.values()].sort((a, b) => b.value - a.value);
}

/**
 * Income grouped the same way as everywhere else in the app: a source that paid more than once (twice
 * in a month, or in several months) has its own line under its own name; one-off payments are
 * combined in "Other income". Expects rows that went through `nameFrequentPayees`. The lines add up
 * to the period's income.
 */
export function incomeBreakdown(periodRows: Transaction[]): BreakdownLine[] {
  const lines = new Map<string, BreakdownLine>();
  for (const row of periodRows) {
    if (!isIncome(row)) continue;
    const name = !row.category || row.category === "Income" ? "Other income" : String(row.category);
    if (!lines.has(name)) lines.set(name, { name, category: "Income", value: 0, rows: [], regular: false });
    const line = lines.get(name)!;
    line.value += row.amount;
    line.rows.push(row);
  }
  return [...lines.values()]
    .map((line) => ({ ...line, detail: `${line.rows.length} payment${line.rows.length > 1 ? "s" : ""}` }))
    .sort((a, b) => b.value - a.value);
}
