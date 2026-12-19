import { describe, expect, it } from "vitest";
import type { Transaction } from "../types";
import { byCategory, byPeriod, median, nextMonth, totals } from "./aggregate";
import { displayName, merchantKey, ruleCategory, transactionType } from "./categorize";
import { generateDemoData } from "./demo";
import { forecastNextMonth, projectMonthEnd } from "./forecast";
import { buildInsights, findDuplicates, findRecurring, robustZ } from "./insights";
import { categorizeRows, predict, suggest, train } from "./ml/classifier";
import { applyWhatIf, budgetProgress, goalStatuses, monthInReview, suggestBudgets } from "./plan";
import { migrateLegacyBudget, parseBackup } from "./storage";

// All fixtures are synthetic.
const row = (date: string, description: string, amount: number, extra: Partial<Transaction> = {}): Transaction => ({ date, description, amount, ...extra });

describe("aggregate", () => {
  const rows = [
    row("2026-01-02", "Salary", 2000),
    row("2026-01-03", "REWE", -50, { category: "Groceries" }),
    row("2026-01-04", "To savings", -300, { type: "transfer" }),
    row("2026-02-01", "REWE", -70, { category: "Groceries" }),
  ];

  it("excludes transfers from income and expenses", () => {
    const result = totals(rows);
    expect(result.income).toBe(2000);
    expect(result.expenses).toBe(120);
    expect(result.transfers).toBe(-300);
    expect(result.net).toBe(1880);
  });

  it("groups by month and category", () => {
    expect(byPeriod(rows).map(([key]) => key)).toEqual(["2026-01", "2026-02"]);
    expect(byCategory(rows)).toEqual([["Groceries", 120]]);
  });

  it("handles month arithmetic and median", () => {
    expect(nextMonth("2026-12")).toBe("2027-01");
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });
});

describe("categorize", () => {
  it("uses shared rules", () => {
    expect(ruleCategory("REWE Markt GmbH", -20)).toBe("Groceries");
    expect(ruleCategory("Vodafone GmbH", -30)).toBe("Bills");
    expect(ruleCategory("Anything", 100)).toBe("Income");
    expect(ruleCategory("bet365", -25)).toBe("Uncategorized"); // shown by its own name when frequent
    expect(ruleCategory("The Lott", -4.7)).toBe("Uncategorized");
    expect(ruleCategory("Taptap Send", -90)).toBe("Uncategorized"); // no hardcoded names; shown by name when frequent
  });

  it("derives transfers from own-account settings", () => {
    const settings = { ownAccounts: ["my broker"] };
    expect(transactionType(row("2026-01-01", "SEPA to My Broker", -100), settings)).toBe("transfer");
    expect(transactionType(row("2026-01-01", "Shop", -100), settings)).toBe("expense");
    expect(transactionType(row("2026-01-01", "Shop", -100, { type: "income" }), settings)).toBe("income");
  });

  it("creates readable display names", () => {
    expect(displayName("Lastschrift Example Health Insurance 0101936769 OB-T796954640")).toBe("Example Health Insurance");
    expect(displayName("Überweisung (Echtzeit) Jane Example")).toBe("Jane Example");
    expect(displayName("Lastschrift CORNER SHOP//SOMETOWN/DE")).toBe("CORNER SHOP");
    expect(displayName("Mensa Campus")).toBe("Mensa Campus");
    expect(displayName("Überweisung Jane Example End-to-End-Ref.: 123 Rent")).toBe("Jane Example");
  });

  it("normalizes merchant keys", () => {
    expect(merchantKey("SEPA Lastschrift REWE Markt 4711 12.03.2026")).toBe(merchantKey("Kartenzahlung REWE Markt 0815"));
  });
});

describe("classifier", () => {
  const history = [
    ...Array.from({ length: 4 }, (_, i) => row(`2026-01-0${i + 1}`, "Quickbite Burgers", -12, { category: "Dining" })),
    ...Array.from({ length: 4 }, (_, i) => row(`2026-01-1${i}`, "Fresh Grocer Market", -45, { category: "Groceries" })),
  ];
  const model = train(history);

  it("learns categories from history", () => {
    const [best] = predict(model, "Quickbite Burgers Downtown", -14);
    expect(best[0]).toBe("Dining");
    expect(best[1]).toBeGreaterThan(0.6);
  });

  it("prefers merchant memory over the model", () => {
    const memory = { [merchantKey("Fresh Grocer Market")]: "Shopping" };
    expect(suggest(row("2026-02-01", "Fresh Grocer Market", -30), model, memory)).toMatchObject({ category: "Shopping", source: "memory" });
  });

  it("leaves unknown merchants uncategorized without flagging them", () => {
    const [result] = categorizeRows([row("2026-02-01", "Zzyzx Unknown", -30)], train([]), {});
    expect(result.category).toBe("Uncategorized");
    expect(result.needsReview).toBeFalsy();
  });

  it("files plain transfers to people as Other, but keeps rent as Housing", () => {
    expect(suggest(row("2026-02-01", "Überweisung Max Muster", -600), train([]), {}).category).toBe("Other");
    expect(suggest(row("2026-02-01", "Dauerauftrag Miete Wohnung", -750), train([]), {}).category).toBe("Housing");
    expect(suggest(row("2026-02-01", "Virement Jean Dupont", -50), train([]), {}).category).toBe("Other");
  });

  it("keeps reader flags (balance mismatch) when categorizing", () => {
    const [result] = categorizeRows([{ ...row("2026-02-01", "REWE Markt", -30), needsReview: true }], train([]), {});
    expect(result.needsReview).toBe(true);
  });
});

describe("insights", () => {
  const subscription = [
    row("2026-01-09", "StreamBox Music", -10.99),
    row("2026-02-09", "StreamBox Music", -10.99),
    row("2026-03-09", "StreamBox Music", -12.99),
  ];

  it("detects monthly recurring payments and price changes", () => {
    const [item] = findRecurring(subscription);
    expect(item.cadence).toBe("monthly");
    expect(item.nextDate).toBe("2026-04-09");
    expect(item.priceChange).toEqual({ from: -10.99, to: -12.99 });
  });

  it("separates two contracts billed by the same company", () => {
    const rows: Transaction[] = [];
    for (let month = 1; month <= 6; month += 1) {
      const m = String(month).padStart(2, "0");
      rows.push(row(`2026-${m}-03`, "Lastschrift PhoneCo GmbH 8812345", -9.99));
      rows.push(row(`2026-${m}-19`, "Lastschrift PhoneCo GmbH 7712345", -4.99));
    }
    const found = findRecurring(rows);
    expect(found.map((item) => item.lastAmount).sort((a, b) => a - b)).toEqual([-9.99, -4.99]);
    expect(found.every((item) => item.cadence === "monthly")).toBe(true);
  });

  it("tolerates an occasional different amount", () => {
    const amounts = [-39.42, -39.42, -45, -45, -45, -90, -45];
    const rows = amounts.map((amount, i) => row(`2026-${String(i + 1).padStart(2, "0")}-01`, "Lastschrift Regional Transit Abo", amount));
    expect(findRecurring(rows)[0]?.cadence).toBe("monthly");
  });

  it("ignores irregular merchants", () => {
    const irregular = [row("2026-01-01", "Shop", -10), row("2026-01-03", "Shop", -80), row("2026-02-20", "Shop", -15)];
    expect(findRecurring(irregular)).toEqual([]);
  });

  it("finds duplicate charges", () => {
    const rows = [row("2026-03-01", "Pizza Place", -24.5), row("2026-03-02", "Pizza Place", -24.5), row("2026-03-10", "Pizza Place", -24.5)];
    expect(findDuplicates(rows)).toHaveLength(1);
  });

  it("scores outliers robustly", () => {
    expect(robustZ(500, [40, 50, 45, 55, 48])).toBeGreaterThan(3.5);
    expect(robustZ(50, [40, 50, 45, 55, 48])).toBeLessThan(1);
  });

  it("produces alerts for the demo data", () => {
    const demo = generateDemoData(new Date(2026, 10, 20));
    const kinds = new Set(buildInsights(demo).map((item) => item.kind));
    expect(kinds.has("duplicate")).toBe(true);
    expect(kinds.has("anomaly")).toBe(true);
    expect(kinds.has("price-change")).toBe(true);
  });
});

describe("forecast", () => {
  const demo = generateDemoData(new Date(2026, 10, 20));
  const recurring = findRecurring(demo);

  it("forecasts the next month from recurring and variable spending", () => {
    const forecast = forecastNextMonth(demo, recurring)!;
    expect(forecast.month).toBe("2026-12");
    expect(forecast.fixedExpenses).toBeGreaterThan(800);
    expect(forecast.income).toBeGreaterThan(2000);
    expect(forecast.low).toBeLessThanOrEqual(forecast.net);
    expect(forecast.high).toBeGreaterThanOrEqual(forecast.net);
  });

  it("projects the month end from the latest balance", () => {
    const projection = projectMonthEnd(demo, recurring)!;
    expect(projection.month).toBe("2026-11");
    expect(projection.daysLeft).toBe(30 - Number(projection.asOf.slice(8, 10)));
    expect(projection.upcoming.some((item) => item.name.includes("Salary"))).toBe(true);
    expect(projection.projectedBalance).not.toBeNull();
  });
});

describe("plan", () => {
  const rows = [
    row("2026-01-05", "REWE", -100, { category: "Groceries" }),
    row("2026-02-05", "REWE", -120, { category: "Groceries" }),
    row("2026-03-05", "REWE", -90, { category: "Groceries" }),
    row("2026-04-05", "REWE", -10, { category: "Groceries" }),
  ];

  it("suggests budgets from completed months", () => {
    expect(suggestBudgets(rows)).toEqual([{ category: "Groceries", limit: 100 }]);
  });

  it("tracks progress with rollover", () => {
    const [progress] = budgetProgress(rows, [{ category: "Groceries", limit: 100 }], "2026-03", true);
    expect(progress.carried).toBe(0);
    expect(progress.status).toBe("warning");
    const [april] = budgetProgress(rows, [{ category: "Groceries", limit: 100 }], "2026-04", true);
    expect(april.carried).toBe(10);
  });

  it("evaluates goals and what-if scenarios", () => {
    const [status] = goalStatuses([{ id: "g", name: "Trip", target: 1200, saved: 0, deadline: "2027-01-01" }], 200, "2026-01-01");
    expect(status.requiredMonthly).toBeCloseTo(100);
    expect(status.health).toBe("on-track");
    expect(applyWhatIf(100, { cuts: { Dining: 50 }, cancelled: ["music"] }, { music: 12.99 })).toBeCloseTo(162.99);
  });

  it("summarizes a month against the previous one", () => {
    const review = monthInReview(rows, "2026-02");
    expect(review.expenseChange).toBe(20);
    expect(review.topChanges[0].category).toBe("Groceries");
  });
});

describe("storage", () => {
  it("migrates the v1 budget worksheet", () => {
    const plan = migrateLegacyBudget({ income: 1500, savingsTarget: 100, items: [{ name: "Rent", planned: 500 }, { name: "SIM & Mobile", planned: 20 }, { name: "Insurance", planned: 10 }] })!;
    expect(plan.budgets).toEqual([{ category: "Housing", limit: 500 }, { category: "Bills", limit: 30 }]);
  });

  it("validates backups", () => {
    expect(() => parseBackup("{}")).toThrow();
    expect(parseBackup(JSON.stringify({ app: "ledgerly", ledger: [row("2026-01-01", "x", 1)] })).ledger).toHaveLength(1);
  });
});
