import { describe, expect, it } from "vitest";
import type { Transaction } from "../types";
import { payeeBreakdown, payeeName, regularPayees } from "./payees";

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
