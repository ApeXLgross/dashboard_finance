export const CATEGORIES = [
  "Uncategorized",
  "Housing",
  "Groceries",
  "Transport",
  "Dining",
  "Health",
  "Shopping",
  "Entertainment",
  "Bills",
  "Income",
  "Other",
] as const;

export type Category = (typeof CATEGORIES)[number];

export type TransactionType = "income" | "expense" | "transfer";
export type CategorySource = "rule" | "learned" | "memory" | "user";

export interface Transaction {
  id?: string;
  date: string;
  description: string;
  amount: number;
  balance?: number | null;
  category?: Category | string;
  sourceFile?: string;
  /** Explicit type. When missing it is derived from the amount sign and own-account settings. */
  type?: TransactionType;
  categorySource?: CategorySource;
  confidence?: number;
  needsReview?: boolean;
  demo?: boolean;
  /** View-only flag: true when `type` was derived automatically rather than set by the user. Never stored. */
  autoType?: boolean;
}

export interface PeriodTotals {
  income: number;
  expenses: number;
  transfers: number;
  count: number;
  net: number;
}

export interface GraphGroup {
  name: string;
  amount: number;
  count: number;
  rows: Transaction[];
  members?: string[];
}

export interface Settings {
  /** Lower-case name fragments that identify the user's own accounts (transfers). */
  ownAccounts: string[];
  /** ISO code of the ledger currency (EUR, JPY, …). One ledger uses one currency. */
  currency?: string;
}

export interface CategoryBudget {
  category: string;
  limit: number;
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  /** ISO date, YYYY-MM-DD */
  deadline: string;
}

/** Which flexible costs the savings planner trims first. */
export type CutPriority = "first" | "normal" | "last";

/** One monthly cost in the savings planner. */
export interface SavingsLine {
  id: string;
  name: string;
  /** Monthly amount. */
  amount: number;
  /** Fixed costs (rent, insurance) are never cut by the optimizer. */
  fixed: boolean;
  /** Lowest acceptable monthly amount for a flexible line (default: half of `amount`). */
  floor?: number;
  priority?: CutPriority;
  /** Category used when the plan is applied as budgets. */
  category?: string;
}

export interface PlanState {
  /** Monthly net income. */
  income: number;
  /** Monthly savings target (the savings planner shows it per year). */
  savingsTarget: number;
  rollover: boolean;
  budgets: CategoryBudget[];
  goals: Goal[];
  /** Monthly cost lines of the savings planner. */
  lines?: SavingsLine[];
}
