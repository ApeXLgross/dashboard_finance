import type { Transaction } from "../types";
import { isExpense, isTransfer, monthOf, sum } from "./aggregate";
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
}

/** Minimum number of different months before a payee gets its own line. */
export const MIN_MONTHS = 3;
/** Payees paid more often than this per month (supermarkets, cafés) stay in their category. */
const MAX_PER_MONTH = 2;

const KEEP_UPPER = new Set(["GmbH", "AG", "KG", "SE", "UG", "e.V.", "AOK", "TK", "DB", "BVG", "HUK", "ADAC", "DM", "SA", "SL", "SAS", "SARL", "LLC", "LTD", "PLC"]);

/** "DRILLISCH ONLINE GMBH 12345 Ref…" → "Drillisch Online GmbH"; "Überweisung Arun Pakhrin" → "Arun Pakhrin". */
export function payeeName(description: string): string {
  const words = displayName(description).split(/\s+/).filter(Boolean).slice(0, 4);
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

export interface BreakdownLine {
  name: string;
  /** Category used for the icon and colour. */
  category: string;
  value: number;
  rows: Transaction[];
  regular: boolean;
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
        ? { name: payee.name, category: payee.category, value: 0, rows: [], regular: true }
        : { name: String(row.category || "Uncategorized"), category: String(row.category || "Uncategorized"), value: 0, rows: [], regular: false });
    }
    const line = lines.get(id)!;
    line.value += Math.abs(row.amount);
    line.rows.push(row);
  }
  return [...lines.values()].sort((a, b) => b.value - a.value);
}
