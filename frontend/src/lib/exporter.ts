import type { Transaction } from "../types";
import { kindOf, sortRows } from "./aggregate";
import { currencyDecimals, currencySymbol, getCurrency } from "./format";
import { downloadFile } from "./storage";
import { buildWorkbook, type Cell, type Sheet } from "./xlsx";

const csvCell = (value: unknown) => {
  const text = value == null ? "" : String(value);
  return /[",;\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function toCsv(rows: Transaction[]): string {
  const header = ["Date", "Description", "Amount", "Balance", "Category", "Type", "Source"];
  const lines = sortRows(rows).map((row) => [row.date, row.description, row.amount.toFixed(currencyDecimals()), row.balance ?? "", row.category || "Uncategorized", kindOf(row), row.sourceFile || ""].map(csvCell).join(";"));
  return `﻿${[header.join(";"), ...lines].join("\n")}`;
}

/** Excel number format for the ledger currency, negative values in red. */
function moneyFormat(): string {
  const symbol = currencySymbol().replace(/"/g, "");
  const digits = currencyDecimals() > 0 ? `#,##0.${"0".repeat(currencyDecimals())}` : "#,##0";
  return getCurrency() === "EUR"
    ? `${digits} "${symbol}";[Red]-${digits} "${symbol}"`
    : `"${symbol}"${digits};[Red]-"${symbol}"${digits}`;
}

const toDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : iso;
};

/** Transactions, monthly summary and category sheets — the same layout as the former server export. */
export function buildLedgerWorkbook(rows: Transaction[]): Uint8Array<ArrayBuffer> {
  const money = (value: number): Cell => ({ value, style: "money" });
  const header = (names: string[]): Cell[] => names.map((value) => ({ value, style: "header" }));
  const monthly: Record<string, { income: number; expenses: number; transfers: number }> = {};
  const categories: Record<string, number> = {};
  const transactions: Sheet = {
    name: "Transactions",
    header: true,
    widths: [13, 48, 14, 14, 16, 11, 26],
    rows: [header(["Date", "Description", "Amount", "Balance", "Category", "Type", "Source"])],
  };
  for (const row of sortRows(rows)) {
    const kind = kindOf(row);
    const category = String(row.category || "Uncategorized");
    transactions.rows.push([
      { value: toDate(row.date), style: "date" },
      row.description,
      money(row.amount),
      row.balance != null ? money(Number(row.balance)) : null,
      category,
      kind.charAt(0).toUpperCase() + kind.slice(1),
      row.sourceFile || "",
    ]);
    const month = (monthly[row.date.slice(0, 7)] ||= { income: 0, expenses: 0, transfers: 0 });
    if (kind === "transfer") month.transfers += row.amount;
    else if (kind === "income") month.income += row.amount;
    else {
      month.expenses += Math.abs(row.amount);
      categories[category] = (categories[category] || 0) + Math.abs(row.amount);
    }
  }
  const summary: Sheet = {
    name: "Monthly summary",
    header: true,
    widths: [12, 15, 15, 15, 15],
    rows: [
      header(["Month", "Income", "Expenses", "Net", "Transfers"]),
      ...Object.keys(monthly).sort().map((month) => {
        const value = monthly[month];
        return [month, money(value.income), money(value.expenses), money(value.income - value.expenses), money(value.transfers)];
      }),
    ],
  };
  const total = Object.values(categories).reduce((a, b) => a + b, 0) || 1;
  const categorySheet: Sheet = {
    name: "Categories",
    header: true,
    widths: [20, 15, 10],
    rows: [
      header(["Category", "Spent", "Share"]),
      ...Object.entries(categories).sort((a, b) => b[1] - a[1]).map(([name, value]) => [name, money(value), { value: value / total, style: "percent" as const }]),
    ],
  };
  return buildWorkbook([transactions, summary, categorySheet], {
    moneyFormat: moneyFormat(),
    dateFormat: getCurrency() === "JPY" ? "yyyy/mm/dd" : "dd.mm.yyyy",
  });
}

/** Builds the .xlsx in the browser (works offline) and downloads it. Returns a user-facing message. */
export async function exportExcel(rows: Transaction[], filename: string): Promise<string> {
  if (!rows.length) return "There are no transactions to export.";
  try {
    downloadFile(filename, buildLedgerWorkbook(rows), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    return `Excel file with ${rows.length} transactions downloaded.`;
  } catch {
    downloadFile(filename.replace(/\.xlsx$/, ".csv"), toCsv(rows), "text/csv;charset=utf-8");
    return "The Excel file could not be created, so a CSV file (opens in Excel) was downloaded instead.";
  }
}
