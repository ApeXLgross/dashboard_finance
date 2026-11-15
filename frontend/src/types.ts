export type Category = "Uncategorized" | "Housing" | "Groceries" | "Transport" | "Dining" | "Health" | "Shopping" | "Entertainment" | "Income" | "Other";

export interface Transaction {
  id?: string;
  date: string;
  description: string;
  amount: number;
  balance?: number | null;
  category?: Category | string;
  sourceFile?: string;
}

export interface PeriodTotals {
  income: number;
  expenses: number;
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

export interface BudgetItem {
  id: string;
  name: string;
  planned: number;
  actual: number;
  removable?: boolean;
}

export interface BudgetPlan {
  income: number;
  savingsTarget: number;
  items: BudgetItem[];
  sourceMonth: string;
}
