import { describe, expect, it } from "vitest";
import type { SavingsLine } from "../types";
import { linesFromLedger, monthsToSave, optimizeSavings, planDreams } from "./savings";

// Fictional yen budget: income ¥400,000/month, target ¥1,200,000/year (¥100,000/month).
const lines: SavingsLine[] = [
  { id: "rent", name: "Rent", amount: 120000, fixed: true },
  { id: "ins", name: "Insurance", amount: 20000, fixed: true },
  { id: "food", name: "Groceries", amount: 60000, fixed: false, priority: "last" },
  { id: "extra", name: "Extra", amount: 50000, fixed: false, priority: "first" },
  { id: "dining", name: "Dining out", amount: 30000, fixed: false, priority: "first" },
];

describe("savings optimizer", () => {
  it("keeps fixed costs and trims 'cut first' lines before others", () => {
    const result = optimizeSavings(400000, lines, 1200000, 100);
    expect(result.surplusBefore).toBe(120000);
    expect(result.required).toBe(100000);
    expect(result.gapBefore).toBeLessThan(0); // already on track
    expect(result.lines.every((line) => line.cut === 0)).toBe(true);

    const harder = optimizeSavings(400000, lines, 1800000, 100); // ¥150,000/month
    const byId = Object.fromEntries(harder.lines.map((line) => [line.id, line]));
    expect(byId.rent.cut).toBe(0);
    expect(byId.ins.cut).toBe(0);
    expect(byId.food.cut).toBe(0); // "cut last" untouched: first tier has enough room
    expect(byId.extra.cut + byId.dining.cut).toBeGreaterThanOrEqual(30000);
    expect(byId.extra.cut / 50000).toBeCloseTo(byId.dining.cut / 30000, 1); // same share of room
    expect(harder.gapAfter).toBeLessThanOrEqual(0);
    expect(harder.options).toBeNull();
  });

  it("explains how to close a gap that cuts cannot close", () => {
    const result = optimizeSavings(300000, lines, 2400000, 100); // ¥200,000/month on ¥300,000 income
    expect(result.gapAfter).toBeGreaterThan(0);
    expect(result.lines.find((line) => line.id === "food")!.newAmount).toBe(30000); // floor = half
    expect(result.options!.extraIncome).toBeCloseTo(result.gapAfter);
    expect(result.options!.monthsForTarget).toBe(Math.ceil(2400000 / result.surplusAfter));
  });

  it("respects a custom floor", () => {
    const result = optimizeSavings(150000, [{ id: "a", name: "Extra", amount: 100000, fixed: false, floor: 90000 }], 1200000);
    expect(result.lines[0].newAmount).toBe(90000);
  });
});

describe("dreams", () => {
  it("shows the monthly amount needed and the shortfall", () => {
    const [dream] = planDreams([{ id: "d", name: "Trip", target: 50000, saved: 2000, deadline: "2027-12-06" }], 3000, "2026-12-06");
    expect(dream.requiredMonthly).toBeCloseTo(4000);
    expect(dream.shortfall).toBeCloseTo(1000);
    expect(dream.reachDate).toBe("2028-04-06");
    expect(monthsToSave(48000, 4000)).toBe(12);
  });
});

describe("ledger prefill", () => {
  it("builds lines from typical months and marks housing and bills as fixed", () => {
    const rows = ["2026-09", "2026-10", "2026-11", "2026-12"].flatMap((month) => [
      { date: `${month}-01`, description: "Salary", amount: 3000 },
      { date: `${month}-02`, description: "Rent", amount: -900, category: "Housing" },
      { date: `${month}-05`, description: "Pizza", amount: -80, category: "Dining" },
    ]);
    const { income, lines: built } = linesFromLedger(rows);
    expect(income).toBe(3000);
    expect(built.map((line) => [line.category, line.amount, line.fixed])).toEqual([["Housing", 900, true], ["Dining", 80, false]]);
  });
});
