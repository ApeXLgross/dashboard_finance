import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PlanState, Settings, Transaction } from "./types";
import { keyOf, monthsIn, sortRows } from "./lib/aggregate";
import { merchantKey, transactionType } from "./lib/categorize";
import { generateDemoData } from "./lib/demo";
import { monthName, setCurrency, todayIso } from "./lib/format";
import { buildInsights, findRecurring } from "./lib/insights";
import { trainIntentModel } from "./lib/ml/assistant";
import { train, type MerchantMemory } from "./lib/ml/classifier";
import type { LedgerlyModelFile } from "./lib/ml/modelFile";
import { mergeNB } from "./lib/ml/naiveBayes";
import {
  EMPTY_PLAN, clearAll, loadImportedModel, loadLedger, loadMemory, loadPlan, loadSettings, loadTheme,
  onStorageError, requestPersistentStorage, restoreBackup, saveImportedModel, saveLedger, saveMemory, savePlan, saveSettings, saveTheme, type Backup,
} from "./lib/storage";
import { AppContext, type ActivityFilter, type AppApi, type TransactionPatch } from "./state";
import AppIcon from "./components/AppIcon";
import Dock from "./components/Dock";
import Icon from "./components/Icon";
import TransactionList from "./components/TransactionList";
import TransactionModal from "./components/TransactionModal";
import { PAGES, type PageId } from "./components/meta";
import { Sheet } from "./components/ui";
import Home from "./pages/Home";
import Activity from "./pages/Activity";
import Analyze from "./pages/Analyze";
import Plan from "./pages/Plan";
import Save from "./pages/Save";
import Ask from "./pages/Ask";
import Data from "./pages/Data";

const SUBTITLES: Record<PageId, string> = {
  home: "Your money at a glance",
  activity: "Every transaction, searchable and editable",
  analyze: "Charts you can click into",
  plan: "Budgets, goals, what-ifs and forecasts",
  save: "Reach a yearly goal and your dreams — fixed costs stay, flexible ones are optimized",
  ask: "Questions answered by your on-device model",
  data: "Import, export, backups and your model file",
};

const withIds = (rows: Transaction[]) => rows.map((row) => (row.id ? row : { ...row, id: crypto.randomUUID() }));

function useSystemDark() {
  const query = typeof window !== "undefined" ? window.matchMedia?.("(prefers-color-scheme: dark)") : null;
  const [dark, setDark] = useState(Boolean(query?.matches));
  useEffect(() => {
    if (!query) return;
    const onChange = (event: MediaQueryListEvent) => setDark(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [query]);
  return dark;
}

export default function App() {
  const [ledger, setLedgerState] = useState<Transaction[]>(() => withIds(loadLedger()));
  const [settings, setSettingsState] = useState<Settings>(loadSettings);
  const [memory, setMemoryState] = useState<MerchantMemory>(loadMemory);
  const [plan, setPlanState] = useState<PlanState>(() => loadPlan() ?? EMPTY_PLAN);
  const [importedModel, setImportedModel] = useState<LedgerlyModelFile | null>(loadImportedModel);
  const [theme, setTheme] = useState(loadTheme);
  const [page, setPage] = useState<PageId>("home");
  const [period, setPeriod] = useState("all");
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>({});
  const [selected, setSelected] = useState<Transaction | null>(null);
  const [sheet, setSheet] = useState<{ title: string; rows: Transaction[] } | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: string; id: number } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const systemDark = useSystemDark();
  // Applied during render so every child formats money in the ledger currency.
  setCurrency(settings.currency);
  const dark = theme === "dark" || (theme === "auto" && systemDark);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0b1020" : "#eef1fb");
  }, [dark]);
  useEffect(() => {
    saveTheme(theme);
  }, [theme]);
  // Persist ids assigned to rows saved by older versions.
  useEffect(() => { if (ledger.length) saveLedger(ledger); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setLedger = useCallback((rows: Transaction[]) => {
    const sorted = sortRows(rows);
    setLedgerState(sorted);
    saveLedger(sorted);
  }, []);
  const setSettings = (next: Settings) => { setSettingsState(next); saveSettings(next); };
  const setMemory = (next: MerchantMemory) => { setMemoryState(next); saveMemory(next); };
  const setPlan = (next: PlanState) => { setPlanState(next); savePlan(next); };

  // Derived data — every view reads from these, so numbers always agree.
  const rows = useMemo(() => ledger.map((row) => ({ ...row, type: transactionType(row, settings), autoType: !row.type })), [ledger, settings]);
  const months = useMemo(() => monthsIn(rows).reverse(), [rows]);
  const activePeriod = period === "all" || months.includes(period) ? period : "all";
  const periodRows = useMemo(() => (activePeriod === "all" ? rows : rows.filter((row) => row.date.startsWith(activePeriod))), [rows, activePeriod]);
  const categoryModel = useMemo(() => train(ledger, importedModel?.categoryModel), [ledger, importedModel, settings.currency]);
  const intentModel = useMemo(() => (importedModel?.intentModel ? mergeNB(trainIntentModel(), importedModel.intentModel) : trainIntentModel()), [importedModel]);
  const recurring = useMemo(() => findRecurring(rows), [rows]);
  const insights = useMemo(() => buildInsights(rows, recurring), [rows, recurring, settings.currency]);

  const notify = useCallback((message: string, tone: "info" | "success" | "error" = "info") => {
    window.clearTimeout(toastTimer.current);
    setToast({ message, tone, id: Date.now() });
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  useEffect(() => {
    let warned = false;
    onStorageError(() => {
      if (warned) return;
      warned = true;
      notify("This device did not save your latest changes (storage full or private browsing). Download a backup on the Data tab.", "error");
    });
    requestPersistentStorage();
    return () => onStorageError(null);
  }, [notify]);

  const navigate = (next: PageId, filter?: ActivityFilter) => {
    if (filter) setActivityFilter(filter);
    else if (next !== "activity") setActivityFilter({});
    setPage(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const saveImported = (incoming: Transaction[]) => {
    const seen = new Set(ledger.map(keyOf));
    const additions = withIds(incoming).filter((row) => {
      const key = keyOf(row);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (additions.length) setLedger([...ledger, ...additions]);
    return additions.length;
  };

  const updateTransaction = (id: string, patch: TransactionPatch, applyToSimilar = false) => {
    const target = ledger.find((row) => row.id === id);
    if (!target) return;
    const categoryChanged = patch.category != null && patch.category !== target.category;
    const key = merchantKey(target.description);
    let next = ledger.map((row) => {
      if (row.id !== id) return row;
      const { type: _type, needsReview: _review, ...rest } = row;
      return {
        ...rest,
        date: patch.date ?? row.date,
        description: patch.description ?? row.description,
        amount: patch.amount ?? row.amount,
        category: patch.category ?? row.category,
        ...(patch.type ? { type: patch.type } : {}),
        ...(categoryChanged ? { categorySource: "user" as const, confidence: 1 } : {}),
      };
    });
    if (categoryChanged && applyToSimilar && key) {
      setMemory({ ...memory, [key]: String(patch.category) });
      next = next.map((row) => (row.id !== id && row.categorySource !== "user" && merchantKey(row.description) === key
        ? { ...row, category: patch.category, categorySource: "memory" as const, confidence: 0.99, needsReview: false }
        : row));
    }
    setLedger(next);
  };

  const api: AppApi = {
    rows, periodRows, period: activePeriod, setPeriod, months, dark, today: todayIso(),
    settings, setSettings, plan, setPlan, memory,
    removeMemory: (key) => { const { [key]: _removed, ...rest } = memory; setMemory(rest); },
    recurring, insights, categoryModel, intentModel, importedModel,
    navigate, activityFilter, setActivityFilter,
    openTransaction: (row) => setSelected(row),
    showRows: (title, list) => setSheet({ title, rows: list }),
    notify,
    saveImported,
    updateTransaction,
    deleteTransaction: (id) => setLedger(ledger.filter((row) => row.id !== id)),
    loadDemo: () => {
      const added = saveImported(generateDemoData(new Date()));
      notify(`${added} fictional demo transactions loaded. Remove them any time on the Data tab.`, "success");
      setPage("home");
    },
    removeDemo: () => { setLedger(ledger.filter((row) => !row.demo)); notify("Demo data removed."); },
    restore: (backup: Backup) => {
      restoreBackup(backup);
      setLedgerState(withIds(loadLedger()));
      setSettingsState(loadSettings());
      setMemoryState(loadMemory());
      setPlanState(loadPlan() ?? EMPTY_PLAN);
    },
    clearEverything: () => {
      clearAll();
      setLedgerState([]);
      setSettingsState(loadSettings());
      setMemoryState({});
      setPlanState(EMPTY_PLAN);
      setImportedModel(null);
      setPeriod("all");
    },
    importModel: (model) => {
      setImportedModel(model);
      saveImportedModel(model);
      setMemory({ ...model.merchantMemory, ...memory });
    },
    removeImportedModel: () => { setImportedModel(null); saveImportedModel(null); },
  };

  const showPeriod = page === "home" || page === "activity" || page === "analyze";
  const current = PAGES.find((item) => item.id === page)!;
  const reviewCount = rows.filter((row) => row.needsReview).length;
  const alertCount = insights.filter((item) => item.severity !== "info").length;
  const cycleTheme = () => setTheme(theme === "auto" ? "light" : theme === "light" ? "dark" : "auto");

  return (
    <AppContext.Provider value={api}>
      <div className="wallpaper" aria-hidden="true"><i /><i /><i /><i /></div>
      <div className="app">
        <header className="topbar glass">
          <button className="brand" onClick={() => navigate("home")}>
            <AppIcon icon="wallet" gradient={["#7c8cff", "#4b3fe0"]} size={34} />
            <span>ledger<b>ly</b></span>
          </button>
          <span className="status-chip"><Icon name="lock" size={12} />On-device · offline</span>
          <div className="topbar-right">
            {showPeriod && (
              <select aria-label="Period" value={activePeriod} onChange={(event) => setPeriod(event.target.value)}>
                <option value="all">All months</option>
                {months.map((month) => <option key={month} value={month}>{monthName(month)}</option>)}
              </select>
            )}
            <span className="count">{rows.length} transactions</span>
          </div>
        </header>

        <main key={page} className="page">
          <div className="page-title">
            <AppIcon icon={current.icon} gradient={current.gradient} size={54} />
            <div>
              <h1>{current.label}</h1>
              <p>{SUBTITLES[page]}</p>
            </div>
          </div>
          {page === "home" && <Home />}
          {page === "activity" && <Activity />}
          {page === "analyze" && <Analyze />}
          {page === "plan" && <Plan />}
          {page === "save" && <Save />}
          {page === "ask" && <Ask />}
          {page === "data" && <Data />}
          <footer className="footer">Ledgerly keeps everything in this browser and on your computer. Verify imported rows against the original statement.</footer>
        </main>
      </div>

      <Dock page={page} onNavigate={(next) => navigate(next)} theme={theme} onTheme={cycleTheme} badges={{ activity: reviewCount, home: alertCount }} />

      {selected && <TransactionModal key={selected.id} row={rows.find((row) => row.id === selected.id) || selected} onClose={() => setSelected(null)} />}
      {sheet && !selected && (
        <Sheet title={sheet.title} onClose={() => setSheet(null)} wide>
          <TransactionList rows={sheet.rows} grouped />
        </Sheet>
      )}
      {toast && (
        <div key={toast.id} className={`toast glass ${toast.tone}`} role="status">
          <Icon name={toast.tone === "error" ? "alert" : toast.tone === "success" ? "check" : "sparkle"} size={17} />
          <span>{toast.message}</span>
        </div>
      )}
    </AppContext.Provider>
  );
}
