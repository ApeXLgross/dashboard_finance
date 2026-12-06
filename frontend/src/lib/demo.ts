import type { Transaction } from "../types";
import { sortRows } from "./aggregate";

/**
 * Fictional demo data. Every row is flagged `demo: true` and can be removed in one click.
 * Generated deterministically so screenshots and tests are stable.
 */

function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

const iso = (year: number, month: number, day: number) =>
  `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

export function generateDemoData(endDate = new Date(), months = 6): Transaction[] {
  const random = seeded(42);
  const pick = <T,>(items: T[]) => items[Math.floor(random() * items.length)];
  const money = (min: number, max: number) => -Math.round((min + random() * (max - min)) * 100) / 100;
  const rows: Transaction[] = [];
  const add = (date: string, description: string, amount: number, category: string, type?: Transaction["type"]) =>
    rows.push({ id: `demo-${rows.length}`, date, description, amount, category, categorySource: "rule", confidence: 1, sourceFile: "Fictional demo data", demo: true, ...(type ? { type } : {}) });

  const endDay = endDate.getDate();
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const anchor = new Date(endDate.getFullYear(), endDate.getMonth() - offset, 1);
    const year = anchor.getFullYear();
    const month = anchor.getMonth();
    const lastDay = offset === 0 ? Math.min(endDay, new Date(year, month + 1, 0).getDate()) : new Date(year, month + 1, 0).getDate();
    const on = (day: number, fn: () => void) => { if (day <= lastDay) fn(); };
    const isCurrent = offset === 0;

    on(1, () => add(iso(year, month, 1), "Demo Housing Co. Rent", -750, "Housing"));
    on(1, () => add(iso(year, month, 1), "Deutsche Bahn Monthly Ticket", -49, "Transport"));
    on(3, () => add(iso(year, month, 3), "FitClub Membership", -29.9, "Health"));
    on(5, () => add(iso(year, month, 5), "PhoneCo Mobile Contract", -19.99, "Bills"));
    on(9, () => add(iso(year, month, 9), "StreamBox Music", offset <= 1 ? -12.99 : -10.99, "Entertainment"));
    on(15, () => add(iso(year, month, 15), "SafeHome Insurance", -12.5, "Bills"));
    on(2, () => add(iso(year, month, 2), "Transfer to Demo Savings Account", -200, "Other", "transfer"));
    on(27, () => add(iso(year, month, 27), "Demo Employer Ltd Salary", 2350, "Income"));

    for (let day = 2; day <= lastDay; day += 2 + Math.floor(random() * 3)) {
      add(iso(year, month, day), pick(["REWE Markt", "ALDI Sued", "LIDL Filiale", "EDEKA Center"]), money(12, 68), "Groceries");
    }
    for (let i = 0; i < 4; i += 1) {
      const day = 1 + Math.floor(random() * lastDay);
      add(iso(year, month, day), pick(["Mensa Campus", "Pizza Place", "Cafe Central", "Burger Corner"]), money(6, 28), "Dining");
    }
    for (let i = 0; i < 2; i += 1) {
      const day = 1 + Math.floor(random() * lastDay);
      add(iso(year, month, day), pick(["Amazon Marketplace", "Decathlon Store", "IKEA Store"]), money(15, 85), "Shopping");
    }
    if (random() > 0.4) add(iso(year, month, Math.min(lastDay, 12 + Math.floor(random() * 10))), "Cinema City", money(11, 24), "Entertainment");
    if (random() > 0.5) add(iso(year, month, Math.min(lastDay, 6 + Math.floor(random() * 15))), "City Pharmacy", money(5, 30), "Health");

    if (isCurrent) {
      const day = Math.max(1, Math.min(lastDay, 10));
      add(iso(year, month, day), "Media Markt Electronics", -489, "Shopping");
      add(iso(year, month, Math.max(1, day - 2)), "Pizza Place", -24.5, "Dining");
      add(iso(year, month, Math.max(1, day - 1)), "Pizza Place", -24.5, "Dining");
      for (let d = 3; d <= lastDay; d += 4) add(iso(year, month, d), "Burger Corner", money(14, 26), "Dining");
    }
  }

  let balance = 2400;
  return sortRows(rows).map((row) => {
    balance = Math.round((balance + row.amount) * 100) / 100;
    return { ...row, balance };
  });
}
