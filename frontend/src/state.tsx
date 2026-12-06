import { createContext, useContext } from "react";
import type { PlanState, Settings, Transaction, TransactionType } from "./types";
import type { Insight, Recurring } from "./lib/insights";
import type { MerchantMemory } from "./lib/ml/classifier";
import type { NBModel } from "./lib/ml/naiveBayes";
import type { LedgerlyModelFile } from "./lib/ml/modelFile";
import type { Backup } from "./lib/storage";
import type { PageId } from "./components/meta";

export interface ActivityFilter {
  category?: string;
  type?: TransactionType | "review";
  ids?: string[];
  label?: string;
}

export interface TransactionPatch {
  date?: string;
  description?: string;
  amount?: number;
  category?: string;
  type?: TransactionType;
}

export interface AppApi {
  /** All transactions with their type resolved (transfers detected). */
  rows: Transaction[];
  /** Rows of the selected period. */
  periodRows: Transaction[];
  period: string;
  setPeriod: (period: string) => void;
  months: string[];
  dark: boolean;
  today: string;
  /** auto | light | dark */
  theme: string;
  setTheme: (theme: string) => void;
  /** Opens the "Add statements" panel. */
  openImport: () => void;

  settings: Settings;
  setSettings: (settings: Settings) => void;
  plan: PlanState;
  setPlan: (plan: PlanState) => void;
  memory: MerchantMemory;
  removeMemory: (key: string) => void;

  recurring: Recurring[];
  insights: Insight[];
  categoryModel: NBModel;
  intentModel: NBModel;
  importedModel: LedgerlyModelFile | null;

  navigate: (page: PageId, filter?: ActivityFilter) => void;
  activityFilter: ActivityFilter;
  setActivityFilter: (filter: ActivityFilter) => void;
  openTransaction: (row: Transaction) => void;
  showRows: (title: string, rows: Transaction[]) => void;
  notify: (message: string, tone?: "info" | "success" | "error") => void;

  saveImported: (rows: Transaction[]) => number;
  updateTransaction: (id: string, patch: TransactionPatch, applyToSimilar?: boolean) => void;
  deleteTransaction: (id: string) => void;
  loadDemo: () => void;
  removeDemo: () => void;
  restore: (backup: Backup) => void;
  clearEverything: () => void;
  importModel: (model: LedgerlyModelFile) => void;
  removeImportedModel: () => void;
}

export const AppContext = createContext<AppApi | null>(null);

export function useApp(): AppApi {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside <AppContext.Provider>");
  return value;
}
