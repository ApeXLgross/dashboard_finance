# Project Status

**Last updated:** 2026-12-06
**Phase:** Ledgerly 4 — offline app for iPad/iPhone, multilingual PDF import, savings planner

## Completed

- Created a minimal separation of frontend, backend, runtime data, and documentation.
- Defined the transaction table as the shared data source.
- Documented the decision to start with a database-free prototype.
- Built the first local-first frontend: PDF upload, review queue, editable rows, one appended master ledger, monthly/weekly filters, dashboard metrics, and a single Excel export.
- Redesigned the dashboard with an iPhone-inspired visual style, a responsive bottom navigation, clickable spending chart slices, and clickable monthly cash-flow columns.
- Added a runnable local Python backend with a health endpoint and PDF import endpoint.
- Added chronological sorting and duplicate protection, so statements for October, January, and other months can be imported in any order and still appear correctly in the ledger, export, and dashboard filters.
- Added local category suggestions for common grocery, transport, health, housing, dining, and service transactions.
- Added a selectable income/expense time-series line chart with monthly-bar fallback, point-to-month filtering, transaction detail dialogs, post-upload review focus, and persistent light/dark themes.
- Rebuilt the frontend in React with production output from Vite, four analytics views, searchable transaction details, a month-to-day cash-flow drill-down, and a collapsed PDF import drawer. See [React frontend](REACT_FRONTEND.md).
- **Ledgerly 4 (2026-12-06):**
  - Statements are now read in the browser (pdf.js) in German, English, French, Spanish and Japanese. This covers bank passbooks and card statements, password-protected PDFs, and several files at once. See [PDF import](PDF_IMPORT.md).
  - The ledger has a currency (EUR, JPY, USD, GBP, CHF), and Excel export is built in the browser.
  - New **Save** page: a yearly savings goal, fixed and flexible costs, an optimizer that never touches fixed costs, and dreams with the monthly amount they need. See [Savings planner](SAVINGS_PLANNER.md).
  - Installable offline PWA for iPad/iPhone with a service worker, app icons, safe-area and touch layout, and a GitHub Pages workflow. See [iPad and offline](IPAD_AND_OFFLINE.md).
  - Robustness: an error screen with backup download, a warning when the device refuses to save, persistent-storage request, and validation of saved plan data.
  - Verified with 40 unit tests and an end-to-end run of the production build in headless Chrome emulating iPad and iPhone, including an offline import. All test PDFs are fictional.

- **Simple redesign (2026-12-06, after user feedback):**
  - Banking-app look with a labelled 5-tab bar and a Home with one summary card, quick actions, top categories and latest transactions. Import is a small "Add statements" panel instead of a large box.
  - Importing now saves automatically, like the demo data. Before, the Save button sat at the bottom of an 11,000 px review table, so the dashboard stayed empty.
  - With the real German statement: 183 rows added; "Check" flags went from 67 to 1; uncategorized rows went from 66 to 2 (bank transfers are now "Other"). Re-importing adds 0 rows.
  - Insights charts open the matching transactions on tap. The cash flow chart works by touch and marks the unfinished month.

- **Remaining and regular payees (2026-12-06, after user feedback):** Home leads with Remaining, Income and Expenses and a month-by-month table. Payees paid in 3+ different months (e.g. a monthly transfer to a person, a phone contract) get their own line under their own name in "Where it went" and in "Regular payments" on Insights. Tested with the real statement (3 regular payee lines in the latest month) and with demo data on iPad and iPhone.

- **Revolut-style statements and "where were the transactions" (2026-12-19, after user feedback):** A 40-page consolidated statement whose transactions start on page 8 gave "No transactions were recognized". The reader now understands month-first dates ("Jul 1, 2026"), dollar prefixes (AU$, US$, NZ$, CA$), rows with up to six numbers, a Category column, and a dash in the amount column (amount taken from the balance change). AUD, NZD and CAD are ledger currencies. After an import the message says on which pages the transactions were found (e.g. "found on pages 8–34 of 40"). Real statement check: 728 rows, amounts add up exactly to closing minus opening balance, 0 rows to check; the German statement still gives the same 183 rows. `npm start` now exists (same as `npm run dev`, opens the browser).

- **Income by source and named frequent payees (2026-12-19, after user feedback):** Home has a "Where it came from" panel that splits income into Salary, Top-ups, Refunds, Interest, Benefits, Transfers in and Other income, each with its main payers; tapping a line opens its payments. Payees with no real category that come back often (3+ payments, with 3+ on one day or in 2+ months) get their own line in "Where it went" with a "frequent" tag instead of hiding in Uncategorized. New Gambling category (bet365, The Lott, Sportsbet, …); money-transfer apps (Taptap Send, MasterRemit, Wise, …) are filed as Other. Saved rows are re-sorted once (category rules version 3); categories the user chose are kept.

- **Payee names instead of "Uncategorized" (2026-12-19, after user feedback):** bet365 rows still showed "Uncategorized" because the one-time re-sort had already been marked done. Now every app start tries saved "Uncategorized" rows again with the current rules. Payees that still have no category but come back often (3+ payments, with 3+ on one day or in 2+ months) show their own name as the category in lists, charts and exports; saved rows and categories the user picked are not changed.

- **Own names for frequent payees, no Gambling label (2026-12-19, after user feedback):** The automatic Gambling category was removed again; bet365 and The Lott show under their own names. Frequent payees filed as "Other" (e.g. "Transfer to JANE DOE", Taptap Send) also show their own name, cleaned up ("Jane Doe"). Category rules version 4 re-sorts saved rows once.

- **Dynamic income categories (2026-12-19, after user feedback):** No payee names are written into the code any more (the Gambling and money-transfer-app lists and the fixed income-source keywords were removed). Income from the same source twice in a month, or in two or more months, gets its own category under that name (e.g. "Top-up by *1234", "J Doe"); "Where it came from" on Home shows exactly these lines, with one-off payments combined in "Other income". Totals are unchanged, because income is recognised by its type, not its label.

- **Income branches in the flow graph; Health no longer green (2026-12-19, after user feedback):** The Insights flow graph shows one bubble per income source on the left (the same dynamic names, e.g. an employer and a person, up to 5, the rest in "Other income") instead of a single Income bubble. Health changed from green to blue-cyan, because green stands for income.

## Next

1. Published at https://apexlgross.github.io/dashboard_finance/ (verified on 2026-12-06 with the iPad emulation test, including an offline import). Still to do: open it on a real iPad in Safari, add it to the Home Screen and try an import in airplane mode.
2. Test real (anonymized) Japanese, French and Spanish statements and tune the parser where layouts differ from the fictional samples.
3. Support US-style month-first dates (`10/31/2026`, `Oct 31, 2026`).
4. Optional: a Japanese user interface (the UI is English by project rule).

## Open decisions

- Should users be able to compare several months in a dashboard after closing the app?
- Which banks or PDF layouts should be supported first?
- ~~Should the app run only locally, or be hosted later?~~ Decided: a static, installable web app that keeps all data on the device (see DECISIONS.md).

## Change history

- 2026-12-19 — PDF reader: month-first dates, AU$/US$ amounts, six-number rows, dash amounts, page report after import; AUD/NZD/CAD; `npm start` script.

- 2026-12-06 — Simple redesign, automatic import, categorization and review-flag fixes, touch-friendly charts (see AGENTS.md change log).

- 2026-12-06 — `.github/workflows/deploy-pages.yml`, `README.md`, `docs/`: Published the app on GitHub Pages via the `gh-pages` branch; the workflow now updates that branch on every push.

- 2026-12-06 — `frontend/`, `.github/workflows/deploy-pages.yml`, `.gitignore`, `README.md`, `docs/`: Ledgerly 4. Added in-browser multilingual PDF import (DE/EN/FR/ES/JA), a ledger currency, client-side Excel export, the Save page (savings optimizer and dreams), an offline PWA for iPad/iPhone, an error recovery screen, storage warnings, and GitHub Pages deployment.

- 2026-11-15 — `frontend/src/budget.tsx`, `frontend/src/budget.css`, `frontend/src/react-app.tsx`, `frontend/src/chart-lab.css`, `frontend/dist/`, `docs/`: Added a persistent Budget Planner, vertical monthly bars, income/expense pie, and spending-category pie. See [Budget Planner](BUDGET_PLANNER.md) and [Chart Lab](CHART_LAB.md).

- 2026-11-15 — `frontend/src/react-app.tsx`, `frontend/src/forecast.css`, `frontend/dist/`, `docs/`: Expanded own-account matching to Revolut and made Sent, Received, and Net cards dynamically filter the complete matching transfer list.

- 2026-11-15 — `frontend/`, `docs/`: Migrated React source to TypeScript with build-time checking, redesigned the connection graph as a larger floating radial network, added horizontal monthly bars, and added Forecast with recurring transactions and Arun/Trade Republic sent, received, and net analysis. See [Forecast analytics](FORECAST.md) and [TypeScript frontend](TYPESCRIPT.md).

- 2026-11-15 — `frontend/src/react-app.jsx`, `frontend/src/chart-lab.css`, `frontend/dist/`, `docs/`: Added Chart Lab with selectable connection, category, and cash-flow charts; grouped small payees into a named Other node linked to their transactions. See [Chart Lab](CHART_LAB.md).

- 2026-11-15 — `frontend/src/react-app.jsx`, `frontend/dist/`, `docs/`: Linked Cash Flow period and Income/Expenses KPI selections to a same-page transaction list and synchronized month selection with daily chart drill-down.

- 2026-11-15 — `frontend/`, `backend/app/server.py`, `README.md`, `docs/`: Rebuilt Ledgerly in React, added Overview, Cash flow, Spending, and Transactions views, added a production build served by Python, and documented the architecture in [React frontend](REACT_FRONTEND.md).

- 2026-11-15 — Reordered the dashboard above import, enlarged the cash-flow timeline with transaction-count-sized points, added month double-click drill-down, and removed the desktop/mobile Excel export buttons. See [Dashboard interactions](DASHBOARD_INTERACTIONS.md).
- 2026-11-15 — Removed the introductory monthly-statement hero so the dashboard overview is the first content shown. See [Dashboard interactions](DASHBOARD_INTERACTIONS.md).
- 2026-11-15 — After PDF recognition, collapsed the import controls and moved focus to the review queue; saving restores the uploader for the next statement. See [Dashboard interactions](DASHBOARD_INTERACTIONS.md).

- 2026-11-15 — Added interactive time-series chart selection, transaction detail dialogs, automatic review focus after import, and persistent iPad-inspired light/dark dashboard themes.

- 2026-11-15 — Added a local PDF import API, date-based multi-month ordering, duplicate checks, and explicit Git exclusions for PDF and Excel runtime files.

- 2026-11-14 — Created the project foundation and working documentation.
- 2026-11-14 — Translated project documentation to English.
- 2026-11-14 — Implemented the first local-first import, ledger, dashboard, and Excel-export interface.
- 2026-11-14 — Added interactive category and monthly charts with transaction drill-down, plus an iPhone-inspired responsive visual system.
