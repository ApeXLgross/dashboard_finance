import { describe, expect, it } from "vitest";
import type { Transaction } from "../types";
import { incomeBreakdown, nameFrequentPayees, namedPayees, payeeBreakdown, payeeName, regularPayees } from "./payees";

const tx = (date: string, description: string, amount: number, category = "Other"): Transaction => ({ date, description, amount, category });

const ledger: Transaction[] = [
  // Monthly transfer to a person (made-up name) in three months
  tx("2026-01-30", "Überweisung Max Muster", -600), tx("2026-02-27", "Überweisung Max Muster", -600), tx("2026-03-30", "Überweisung Max Muster", -550),
  // Phone contract in four months
  ...["01", "02", "03", "04"].map((m) => tx(`2026-${m}-05`, "DRILLISCH ONLINE GMBH 4711123456", -19.99, "Bills")),
  // Only two months: not regular yet
  tx("2026-01-10", "Gym Club", -30, "Health"), tx("2026-02-10", "Gym Club", -30, "Health"),
  // Supermarket many times a month: stays in Groceries
  ...["01", "02", "03"].flatMap((m) => ["03", "09", "15", "22"].map((d) => tx(`2026-${m}-${d}`, "REWE Markt", -25, "Groceries"))),
  // Income is ignored
  tx("2026-01-01", "Gehalt", 2000, "Income"), tx("2026-02-01", "Gehalt", 2000, "Income"), tx("2026-03-01", "Gehalt", 2000, "Income"),
];

describe("regular payees", () => {
  it("cleans payee names", () => {
    expect(payeeName("Überweisung Max Muster")).toBe("Max Muster");
    expect(payeeName("DRILLISCH ONLINE GMBH 4711123456")).toBe("Drillisch Online GmbH");
  });

  it("finds payees paid in 3+ months, not frequent shops or income", () => {
    const names = regularPayees(ledger).map((payee) => payee.name);
    expect(names).toEqual(["Max Muster", "Drillisch Online GmbH"]);
    const max = regularPayees(ledger)[0];
    expect(max.months).toHaveLength(3);
    expect(max.perMonth).toBeCloseTo(583.33, 1);
  });

  it("gives regular payees their own line and keeps the total", () => {
    const march = ledger.filter((row) => row.date.startsWith("2026-03"));
    const lines = payeeBreakdown(march, regularPayees(ledger));
    expect(lines.map((line) => [line.name, line.regular])).toEqual([["Max Muster", true], ["Groceries", false], ["Drillisch Online GmbH", true]]);
    expect(lines.reduce((total, line) => total + line.value, 0)).toBeCloseTo(550 + 100 + 19.99, 2);
  });
});

describe("frequent unnamed payees", () => {
  const rows: Transaction[] = [
    // Uncategorized shop paid three times on one day (made-up name)
    tx("2026-03-05", "Example Games", -5, "Uncategorized"), tx("2026-03-05", "Example Games", -10, "Uncategorized"), tx("2026-03-05", "Example Games", -5, "Uncategorized"),
    // Uncategorized, once in each of three months
    tx("2026-01-12", "Corner Kiosk", -3, "Uncategorized"), tx("2026-02-12", "Corner Kiosk", -4, "Uncategorized"), tx("2026-03-12", "Corner Kiosk", -3, "Uncategorized"),
    // Twice only: stays in Uncategorized
    tx("2026-03-01", "Rare Shop", -8, "Uncategorized"), tx("2026-03-20", "Rare Shop", -8, "Uncategorized"),
    // Three times in one month on different days: not frequent enough
    tx("2026-03-02", "Market Stall", -2, "Uncategorized"), tx("2026-03-09", "Market Stall", -2, "Uncategorized"), tx("2026-03-16", "Market Stall", -2, "Uncategorized"),
    // Already has a real category: stays in it
    ...["03", "04", "05", "06"].map((d) => tx(`2026-03-${d}`, "REWE Markt", -20, "Groceries")),
  ];

  it("names payees paid many times a day or across months", () => {
    const names = namedPayees(rows).map((payee) => [payee.name, Boolean(payee.frequent)]);
    expect(names).toContainEqual(["Example Games", true]);
    expect(names).toContainEqual(["Corner Kiosk", false]); // 3 months → already a regular payee
    expect(names.map(([name]) => name)).not.toContain("Rare Shop");
    expect(names.map(([name]) => name)).not.toContain("Market Stall");
    expect(names.map(([name]) => name)).not.toContain("REWE Markt");
  });

  it("shows them under their own name with a 'frequent' tag", () => {
    const march = rows.filter((row) => row.date.startsWith("2026-03"));
    const lines = payeeBreakdown(march, namedPayees(rows));
    const games = lines.find((line) => line.name === "Example Games")!;
    expect([games.value, games.tag]).toEqual([20, "frequent"]);
    expect(lines.find((line) => line.name === "Uncategorized")!.value).toBe(22); // Rare Shop + Market Stall
  });
});

describe("frequent payee names instead of Uncategorized", () => {
  it("uses the payee name as the category of its uncategorized rows", () => {
    const rows: Transaction[] = [
      tx("2026-03-05", "Example Games", -5, "Uncategorized"), tx("2026-03-05", "Example Games", -10, "Uncategorized"), tx("2026-03-05", "Example Games", -5, "Uncategorized"),
      tx("2026-03-06", "Rare Shop", -8, "Uncategorized"),
      { ...tx("2026-03-07", "Example Games", -5, "Uncategorized"), categorySource: "user" }, // the user chose it: kept
    ];
    expect(nameFrequentPayees(rows).map((row) => row.category)).toEqual(["Example Games", "Example Games", "Example Games", "Uncategorized", "Uncategorized"]);
  });

  it("also names frequent transfers filed as Other, but keeps real categories", () => {
    const rows: Transaction[] = [
      tx("2026-08-27", "Transfer to MAX MUSTER", -20), tx("2026-09-11", "Transfer to MAX MUSTER", -60), tx("2026-09-25", "Transfer to MAX MUSTER", -80),
      ...["05", "12", "19"].map((d) => tx(`2026-09-${d}`, "REWE Markt", -20, "Groceries")),
    ];
    expect(nameFrequentPayees(rows).map((row) => row.category)).toEqual(["Max Muster", "Max Muster", "Max Muster", "Groceries", "Groceries", "Groceries"]);
  });
});

describe("repeated income shown by name", () => {
  it("names income from the same place more than once a month or in several months", () => {
    const rows: Transaction[] = [
      tx("2026-09-02", "Top-up by *1234", 25, "Income"), tx("2026-09-03", "Top-up by *1234", 40, "Income"),
      tx("2026-09-02", "Payment from M MUSTER", 10, "Income"), tx("2026-10-02", "Payment from M MUSTER", 15, "Income"),
      tx("2026-09-15", "Refund Example Shop", 12, "Income"), // once: stays Income
    ];
    expect(nameFrequentPayees(rows).map((row) => row.category)).toEqual(["Top-up by *1234", "Top-up by *1234", "M Muster", "M Muster", "Income"]);
  });
});

describe("income by source", () => {
  it("gives repeated income sources their own line and combines one-offs", () => {
    const rows = nameFrequentPayees([
      tx("2026-03-31", "Example Employer GmbH Salary", 2000, "Income"),
      tx("2026-03-02", "Top-up by *1234", 25, "Income"), tx("2026-03-09", "Top-up by *1234", 35, "Income"),
      tx("2026-03-15", "Refund Example Shop", 12, "Income"),
      tx("2026-03-21", "Lastschrift REWE Markt", -30, "Groceries"),
    ]);
    const lines = incomeBreakdown(rows);
    expect(lines.map((line) => [line.name, line.value, line.detail])).toEqual([["Other income", 2012, "2 payments"], ["Top-up by *1234", 60, "2 payments"]]);
  });
});
