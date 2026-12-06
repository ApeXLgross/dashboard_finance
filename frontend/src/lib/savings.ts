/**
 * Savings planner maths: reach a yearly savings target by trimming flexible costs only.
 *
 * Fixed lines (rent, insurance, contracts) are never changed. Flexible lines can go down to their
 * floor; lines marked "cut first" are trimmed before "normal" ones, and "cut last" ones only if
 * still needed. Within a tier every line gives up the same share of its room, so cuts feel fair.
 */
import type { CutPriority, Goal, SavingsLine, Transaction } from "../types";
import { isExpense, isIncome, median, monthOf, sum } from "./aggregate";
import { completedMonths } from "./forecast";
import { goalStatuses, type GoalStatus } from "./plan";

/** By default a flexible line can be cut by up to half. */
export const DEFAULT_FLOOR_SHARE = 0.5;

export const floorOf = (line: SavingsLine) => (line.fixed ? line.amount : Math.min(line.amount, Math.max(0, line.floor ?? line.amount * DEFAULT_FLOOR_SHARE)));

export interface OptimizedLine extends SavingsLine {
  newAmount: number;
  cut: number;
}

export interface SavingsResult {
  /** Monthly savings needed for the yearly target. */
  required: number;
  fixedTotal: number;
  flexibleTotal: number;
  surplusBefore: number;
  surplusAfter: number;
  /** Positive = still missing per month. */
  gapBefore: number;
  gapAfter: number;
  /** The most that cutting flexible lines down to their floors could save. */
  maxCut: number;
  lines: OptimizedLine[];
  /** Ways to close a remaining gap. */
  options: { extraIncome: number; reachableYearly: number; monthsForTarget: number | null } | null;
}

const TIERS: CutPriority[] = ["first", "normal", "last"];

export function optimizeSavings(income: number, lines: SavingsLine[], yearlyTarget: number, step = 1): SavingsResult {
  const required = Math.max(0, yearlyTarget) / 12;
  const total = sum(lines.map((line) => Math.max(0, line.amount)));
  const surplusBefore = income - total;
  const gapBefore = required - surplusBefore;
  const cuts = new Map<string, number>();
  let need = Math.max(0, gapBefore);

  for (const tier of TIERS) {
    if (need <= 0) break;
    const group = lines.filter((line) => !line.fixed && (line.priority || "normal") === tier);
    const rooms = group.map((line) => Math.max(0, line.amount - floorOf(line)));
    const room = sum(rooms);
    if (room <= 0) continue;
    const share = Math.min(1, need / room);
    group.forEach((line, i) => {
      // Round up to whole currency steps, but never below the floor.
      const cut = Math.min(rooms[i], Math.ceil((rooms[i] * share) / step) * step);
      cuts.set(line.id, cut);
    });
    need -= Math.min(room, room * share);
  }

  const optimized = lines.map((line) => {
    const cut = cuts.get(line.id) || 0;
    return { ...line, cut, newAmount: line.amount - cut };
  });
  const surplusAfter = income - sum(optimized.map((line) => Math.max(0, line.newAmount)));
  const gapAfter = required - surplusAfter;
  const maxCut = sum(lines.map((line) => Math.max(0, line.amount - floorOf(line))));
  return {
    required,
    fixedTotal: sum(lines.filter((line) => line.fixed).map((line) => line.amount)),
    flexibleTotal: sum(lines.filter((line) => !line.fixed).map((line) => line.amount)),
    surplusBefore,
    surplusAfter,
    gapBefore,
    gapAfter,
    maxCut,
    lines: optimized,
    options: gapAfter > 0.005
      ? {
        extraIncome: gapAfter,
        reachableYearly: Math.max(0, surplusAfter) * 12,
        monthsForTarget: surplusAfter > 0 ? Math.ceil(yearlyTarget / surplusAfter) : null,
      }
      : null,
  };
}

export interface DreamPlan extends GoalStatus {
  /** Extra per month needed to reach the dream by its deadline (0 when on track). */
  shortfall: number;
  /** Date the dream is reached at the allocated pace (YYYY-MM-DD), if ever. */
  reachDate: string | null;
}

function addMonths(today: string, months: number): string {
  const [y, m, d] = today.split("-").map(Number);
  const date = new Date(y, m - 1 + Math.ceil(months), Math.min(d, 28));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Shares the monthly savings between dreams and tells how much more each one needs. */
export function planDreams(goals: Goal[], monthlySavings: number, today: string): DreamPlan[] {
  return goalStatuses(goals, monthlySavings, today).map((status) => ({
    ...status,
    shortfall: Math.max(0, status.requiredMonthly - status.allocatedMonthly),
    reachDate: status.remaining === 0 ? today : status.monthsToReach != null ? addMonths(today, status.monthsToReach) : null,
  }));
}

/** How long a dream takes at a given monthly amount. */
export const monthsToSave = (remaining: number, perMonth: number) => (perMonth > 0 ? Math.ceil(remaining / perMonth) : null);

const FIXED_CATEGORIES = new Set(["Housing", "Bills"]);
const PRIORITY: Record<string, CutPriority> = { Dining: "first", Shopping: "first", Entertainment: "first", Other: "normal", Uncategorized: "normal", Groceries: "last", Transport: "last", Health: "last" };

/** Typical monthly income and spending per category from completed months of the ledger. */
export function linesFromLedger(rows: Transaction[], step = 1): { income: number; lines: SavingsLine[] } {
  const months = completedMonths(rows);
  const basis = months.length ? months : [...new Set(rows.map(monthOf))];
  const income = median(basis.map((month) => sum(rows.filter((row) => isIncome(row) && monthOf(row) === month).map((row) => row.amount))));
  const categories = [...new Set(rows.filter(isExpense).map((row) => String(row.category || "Uncategorized")))];
  const lines = categories
    .map((category): SavingsLine => {
      const amount = median(basis.map((month) => sum(rows.filter((row) => isExpense(row) && monthOf(row) === month && String(row.category || "Uncategorized") === category).map((row) => Math.abs(row.amount)))));
      return {
        id: `cat-${category}`,
        name: category === "Bills" ? "Bills & insurance" : category === "Housing" ? "Rent & housing" : category,
        amount: Math.round(amount / step) * step,
        fixed: FIXED_CATEGORIES.has(category),
        priority: PRIORITY[category] || "normal",
        category,
      };
    })
    .filter((line) => line.amount > 0)
    .sort((a, b) => Number(b.fixed) - Number(a.fixed) || b.amount - a.amount);
  return { income: Math.round(income / step) * step, lines };
}

/** Common budget lines offered when adding a line by hand. */
export const LINE_PRESETS: { name: string; fixed: boolean; priority: CutPriority; category?: string }[] = [
  { name: "Rent", fixed: true, priority: "normal", category: "Housing" },
  { name: "Insurance", fixed: true, priority: "normal", category: "Bills" },
  { name: "Utilities", fixed: true, priority: "normal", category: "Bills" },
  { name: "Phone & internet", fixed: true, priority: "normal", category: "Bills" },
  { name: "Loan repayment", fixed: true, priority: "normal" },
  { name: "Groceries", fixed: false, priority: "last", category: "Groceries" },
  { name: "Transport", fixed: false, priority: "last", category: "Transport" },
  { name: "Health", fixed: false, priority: "last", category: "Health" },
  { name: "Dining out", fixed: false, priority: "first", category: "Dining" },
  { name: "Shopping", fixed: false, priority: "first", category: "Shopping" },
  { name: "Entertainment", fixed: false, priority: "first", category: "Entertainment" },
  { name: "Subscriptions", fixed: false, priority: "first", category: "Entertainment" },
  { name: "Travel", fixed: false, priority: "first" },
  { name: "Extra", fixed: false, priority: "first", category: "Other" },
];
