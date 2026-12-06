# React frontend

## Architecture

Ledgerly 4 is a React + TypeScript app built with Vite. `npm run build` type-checks the code and writes static production files to `frontend/dist/`. They can be served by any web host, `npm run preview`, or the optional Python server. Everything runs on the user's device, including PDF reading and Excel export. There are no cloud or AI API calls. The build is an offline-capable PWA (see [iPad and offline](IPAD_AND_OFFLINE.md)). See [TypeScript frontend](TYPESCRIPT.md).

```text
frontend/src/
  main.tsx, App.tsx        entry point, app state, persistence, actions
  state.tsx                shared context (useApp) — no prop drilling
  types.ts                 Transaction, Settings, PlanState, Goal …
  lib/                     pure logic, unit-tested with Vitest
    aggregate.ts           totals, byPeriod, byCategory, median … (single source of truth)
    categorize.ts          shared keyword rules, transaction type, merchant keys, display names
    insights.ts            recurring payments, anomalies, duplicates, hot categories
    forecast.ts            next-month forecast and month-end projection
    plan.ts                budget suggestions/progress, goals, what-if, month review
    storage.ts             versioned localStorage keys, backup/restore
    exporter.ts            Excel workbook built in the browser (xlsx.ts; CSV fallback)
    xlsx.ts                dependency-free .xlsx writer
    pdf/                   in-browser statement reader (extract.ts: pdf.js, parse.ts: rows; see PDF_IMPORT.md)
    savings.ts             savings optimizer, dreams, prefill from the ledger
    format.ts              currency-aware money formatting (EUR, JPY, USD, GBP, CHF)
    demo.ts                fictional, deterministic demo data
    ml/                    on-device models (see INSIGHTS_ML.md)
  components/              Icon, AppIcon, Dock, ui (Panel, Sheet, Segmented …), lists, modal, import
  components/charts/       Timeline, CategoryChart (bars/donut), ConnectionGraph, MonthBars
  pages/                   Home, Activity, Analyze, Plan, Save, Ask, Data
  components/ErrorBoundary recovery screen with backup download
  styles/                  tokens, layout, components, charts, pages
```

## Pages (tab bar: Home, Activity, Insights, Save, More; Budgets, Ask and More settings open from More)

| Page | Purpose |
| --- | --- |
| **Home** | Summary card (spent, income, left over, safe to spend), quick actions (Add statement, Save, Budgets, Excel), up to two things that need a look, top categories, latest transactions. Shows the latest month by default. |
| **Activity** | Searchable ledger, grouped by day, with category, type, and review filters. Exports the current filter to Excel. |
| **Insights** (`analyze`) | Tapping any chart part opens its transactions. Also holds things to check, subscriptions and the month comparison. One copy of each chart: flow network, cash flow with daily drill-down, categories (donut/bars), months, and own-account transfers. Selecting part of a chart filters the list below it. |
| **Plan** | Budget (limits, progress, rollover, suggestions), Goals, What-if simulator, Forecast. |
| **Save** | Savings planner: yearly goal, fixed and flexible costs, optimizer, dreams. See [Savings planner](SAVINGS_PLANNER.md). |
| **Ask** | Offline question answering with the on-device model. |
| **Data** | PDF import (several files, password prompt), Excel export, JSON backup and restore, ledger currency, model file download and load, own accounts, learned merchant rules, demo data, delete all. |

Every page reads the same derived data from `App.tsx`: resolved rows, recurring payments, and insights. The numbers therefore always agree.

## Transactions

Tapping a transaction opens a sheet where you can edit its date, description, amount, category, and type, or delete it.

When you change a category, Ledgerly can remember it for that merchant and apply it to similar transactions. These merchant rules appear on the Data page.

## Development

```powershell
cd frontend
npm install
npm test          # Vitest unit tests for lib/
npm run build     # type-check + production build
npm run preview   # serve the build with the service worker active
```

`npm run dev` and `npm run build` first copy the pdf.js character maps and fonts into `public/pdfjs/` (generated, ignored by Git). The service worker is registered only in production builds.
