import type { PlanState, Settings, Transaction } from "../types";
import type { MerchantMemory } from "./ml/classifier";
import type { LedgerlyModelFile } from "./ml/modelFile";
import { sortRows } from "./aggregate";

export const KEYS = {
  ledger: "ledgerly-master-ledger-v1",
  settings: "ledgerly-settings-v1",
  memory: "ledgerly-category-memory-v1",
  plan: "ledgerly-plan-v2",
  legacyBudget: "ledgerly-budget-plan-v1",
  importedModel: "ledgerly-imported-model-v1",
  theme: "ledgerly-theme",
  categoryRules: "ledgerly-category-rules-version",
};

/** Bump when the automatic category rules change, so saved rows are re-sorted once. */
export const CATEGORY_RULES_VERSION = "5"; // 5: no hardcoded payee names — frequent payees show their own name
export const categoryRulesOutdated = () => read<string>(KEYS.categoryRules, "") !== CATEGORY_RULES_VERSION;
export const markCategoryRulesCurrent = () => write(KEYS.categoryRules, CATEGORY_RULES_VERSION);

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

type StorageErrorListener = (key: string, error: unknown) => void;
let storageErrorListener: StorageErrorListener | null = null;

/** Called when the browser refuses to save (storage full, private mode). The app shows a warning. */
export function onStorageError(listener: StorageErrorListener | null) {
  storageErrorListener = listener;
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    // The in-memory state still works for this session; tell the user so they can download a backup.
    storageErrorListener?.(key, error);
    return false;
  }
}

/**
 * Asks the browser to keep this site's data even when space is low. Safari on iPhone/iPad may
 * otherwise clear website data after weeks without a visit (an app on the Home Screen is exempt).
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (await navigator.storage?.persisted?.()) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export const DEFAULT_SETTINGS: Settings = { ownAccounts: [], currency: "EUR" };

export const loadLedger = () => sortRows(read<Transaction[]>(KEYS.ledger, []));
export const saveLedger = (rows: Transaction[]) => write(KEYS.ledger, sortRows(rows));

export const loadSettings = (): Settings => ({ ...DEFAULT_SETTINGS, ...read<Partial<Settings>>(KEYS.settings, {}) });
export const saveSettings = (settings: Settings) => write(KEYS.settings, settings);

export const loadMemory = () => read<MerchantMemory>(KEYS.memory, {});
export const saveMemory = (memory: MerchantMemory) => write(KEYS.memory, memory);

/** Category model loaded from a model file; merged with what is learned locally. */
export const loadImportedModel = () => read<LedgerlyModelFile | null>(KEYS.importedModel, null);
export const saveImportedModel = (model: LedgerlyModelFile | null) => {
  if (model) write(KEYS.importedModel, model);
  else {
    try {
      localStorage.removeItem(KEYS.importedModel);
    } catch {
      /* ignore */
    }
  }
};

export const loadTheme = () => {
  try {
    return localStorage.getItem(KEYS.theme) || "auto";
  } catch {
    return "auto";
  }
};
export const saveTheme = (theme: string) => {
  try {
    localStorage.setItem(KEYS.theme, theme);
  } catch {
    /* ignore */
  }
};

export const EMPTY_PLAN: PlanState = { income: 0, savingsTarget: 0, rollover: false, budgets: [], goals: [] };

/** Maps names used by the v1 budget worksheet to the shared categories. */
const LEGACY_NAMES: Record<string, string> = { Rent: "Housing", Insurance: "Bills", "SIM & Mobile": "Bills" };

export function migrateLegacyBudget(legacy: { income?: number; savingsTarget?: number; items?: { name: string; planned: number }[] } | null): PlanState | null {
  if (!legacy?.items) return null;
  const limits: Record<string, number> = {};
  for (const item of legacy.items) {
    const category = LEGACY_NAMES[item.name] || item.name;
    if (Number(item.planned) > 0) limits[category] = (limits[category] || 0) + Number(item.planned);
  }
  return {
    ...EMPTY_PLAN,
    income: Number(legacy.income) || 0,
    savingsTarget: Number(legacy.savingsTarget) || 0,
    budgets: Object.entries(limits).map(([category, limit]) => ({ category, limit })),
  };
}

export function loadPlan(): PlanState | null {
  const saved = read<PlanState | null>(KEYS.plan, null);
  if (saved) {
    const plan = { ...EMPTY_PLAN, ...saved };
    // Savings planner lines from older versions or edited backups: keep only well-formed ones.
    if (plan.lines !== undefined) {
      plan.lines = Array.isArray(plan.lines)
        ? plan.lines.filter((line) => line && typeof line.id === "string" && typeof line.name === "string" && Number.isFinite(line.amount))
          .map((line) => ({ ...line, fixed: !!line.fixed, floor: Number.isFinite(line.floor) ? line.floor : undefined }))
        : [];
    }
    return plan;
  }
  return migrateLegacyBudget(read(KEYS.legacyBudget, null));
}
export const savePlan = (plan: PlanState) => write(KEYS.plan, plan);

export interface Backup {
  app: "ledgerly";
  version: 3;
  exportedAt: string;
  ledger: Transaction[];
  settings: Settings;
  memory: MerchantMemory;
  plan: PlanState | null;
}

export function createBackup(): Backup {
  return {
    app: "ledgerly",
    version: 3,
    exportedAt: new Date().toISOString(),
    ledger: loadLedger(),
    settings: loadSettings(),
    memory: loadMemory(),
    plan: loadPlan(),
  };
}

export function parseBackup(text: string): Backup {
  const data = JSON.parse(text);
  if (data?.app !== "ledgerly" || !Array.isArray(data.ledger)) throw new Error("This file is not a Ledgerly backup.");
  const valid = data.ledger.every((row: Transaction) => typeof row.date === "string" && typeof row.description === "string" && Number.isFinite(Number(row.amount)));
  if (!valid) throw new Error("The backup contains invalid transactions.");
  return data as Backup;
}

export function restoreBackup(backup: Backup) {
  saveLedger(backup.ledger);
  saveSettings({ ...DEFAULT_SETTINGS, ...backup.settings });
  saveMemory(backup.memory || {});
  if (backup.plan) savePlan(backup.plan);
}

export function clearAll() {
  for (const key of Object.values(KEYS)) {
    if (key === KEYS.theme) continue;
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

export function downloadFile(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
