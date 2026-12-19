
# Instructions for Agents

## Project

This directory contains the foundation for a web app that analyzes PDF bank statements uploaded by users. The app will prepare transactions in a table, export them as an Excel file, and evaluate them in an interactive dashboard.

## Privacy and data

- Do not present included sample data as real bank statements or personal financial data.
- Do not commit uploaded PDFs, extracted transactions, or Excel exports to Git.
- Keep runtime data in `data/uploads/` and `data/exports/`; placeholder files intentionally preserve both folders.

## Architecture

- Keep the frontend static and as dependency-free as possible initially.
- Separate presentation (`frontend/`) from future processing/API code (`backend/`).
- A transaction uses at least `Date`, `Description`, and `Amount`, plus optional `Balance`. Do not rename these fields without an explicit request.
- Documentation and visible UI text are in English.

## Working documentation

- Update `docs/STATUS.md` after each completed implementation step.
- Document decisions and relevant trade-offs in `docs/DECISIONS.md`.
- Maintain planned work and its status in `docs/ROADMAP.md`.

## Change log

Record every change to project files with the date, affected files, and a short description.

- 2026-11-14 — `README.md`, `AGENTS.md`, `frontend/`, `backend/`, `data/`, `docs/`: Created the minimal app folder structure for PDF import, transaction tables, Excel export, and a dashboard.
- 2026-11-14 — `README.md`, `AGENTS.md`, `docs/`: Added progress documentation, roadmap, data model, and a storage decision for monthly PDF imports.
- 2026-11-14 — Documentation: Translated project documentation and agent guidance to English.
- 2026-11-14 — `frontend/index.html`, `frontend/src/app.js`, `frontend/src/style.css`, `docs/`: Implemented a local-first statement-import UI with editable transaction queue, master-ledger append flow, Excel export, and period filters.
- 2026-11-14 — `README.md`, `docs/DECISIONS.md`, `frontend/src/app.js`: Documented local startup and browser dependencies; added formatted, filterable master-Excel export.
- 2026-11-14 — `frontend/index.html`, `frontend/src/app.js`, `frontend/src/style.css`, `docs/STATUS.md`: Added iPhone-inspired cards and bottom navigation, a clickable spending pie chart, monthly cash-flow bars, and transaction drill-down.
- 2026-11-15 — `backend/`, `frontend/`, `README.md`, `docs/`: Implemented a runnable local PDF import service, chronological multi-month ledger handling, duplicate prevention, and updated documentation.
- 2026-11-15 — `.gitignore`, `README.md`: Added explicit Git exclusions for PDF statements and generated Excel exports.
- 2026-11-15 — `frontend/src/app.js`, `backend/app/server.py`, `frontend/index.html`: Added automatic category suggestions and clarified the action that saves imports and updates the dashboard.
- 2026-11-15 — `frontend/`, `backend/app/server.py`, `README.md`, `docs/`: Rebuilt the frontend as a React/Vite analytics application with four views, chart drill-down, searchable transactions, and a collapsed PDF import drawer.
- 2026-11-15 — `frontend/src/react-app.jsx`, `frontend/dist/`, `docs/`: Connected Cash Flow period and Income/Expenses KPI selections to the matching transaction list and daily chart view.
- 2026-11-15 — `frontend/src/react-app.jsx`, `frontend/src/chart-lab.css`, `frontend/dist/`, `docs/`: Added selectable Chart Lab views and a connection graph that combines small payees into a documented Other group.
- 2026-11-15 — `frontend/`, `docs/`: Migrated the React frontend to TypeScript, enlarged and floated the connection network, added horizontal monthly bars, and added next-month forecasting, recurring-transaction detection, and Arun/Trade Republic transfer analysis.
- 2026-11-15 — `frontend/src/react-app.tsx`, `frontend/src/forecast.css`, `frontend/dist/`, `docs/`: Added Revolut to own-account matching and made Sent, Received, and Net cards filter the full matching transfer list.
- 2026-11-15 — `frontend/src/budget.tsx`, `frontend/src/budget.css`, `frontend/src/react-app.tsx`, `frontend/src/chart-lab.css`, `frontend/dist/`, `docs/`: Added persistent monthly budget calculations, savings guidance, vertical monthly bars, and flow/category pie charts.
- 2026-12-06 — `frontend/src/lib/ml/`, `frontend/src/components/charts/`: Restored missing source modules (on-device models, charts) from the last production bundle as TypeScript.
- 2026-12-06 — `frontend/src/lib/pdf/`, `frontend/src/lib/categorize.ts`, `frontend/src/components/ImportPanel.tsx`: In-browser PDF import for German, English, French, Spanish and Japanese statements (passbooks, card statements, password-protected PDFs, multiple files) with parser tests.
- 2026-12-06 — `frontend/src/lib/format.ts`, `frontend/src/lib/xlsx.ts`, `frontend/src/lib/exporter.ts`, `frontend/src/pages/Data.tsx`, `frontend/src/types.ts`: Ledger currency (EUR/JPY/USD/GBP/CHF) and a dependency-free client-side Excel export.
- 2026-12-06 — `frontend/src/lib/savings.ts`, `frontend/src/lib/savings.test.ts`, `frontend/src/pages/Save.tsx`, `frontend/src/components/meta.ts`, `frontend/src/App.tsx`, `frontend/src/styles/pages.css`: Added the Save page (yearly goal, fixed/flexible costs, optimizer, dreams).
- 2026-12-06 — `frontend/vite.config.js`, `frontend/scripts/`, `frontend/public/`, `frontend/index.html`, `frontend/src/main.tsx`, `frontend/src/styles/layout.css`, `frontend/package.json`, `.gitignore`, `.github/workflows/deploy-pages.yml`: Offline installable PWA for iPad/iPhone (service worker, manifest, icons, safe areas, touch sizes) and GitHub Pages deployment.
- 2026-12-06 — `frontend/src/components/ErrorBoundary.tsx`, `frontend/src/lib/storage.ts`, `frontend/src/App.tsx`: Error recovery screen, storage-failure warning, persistent-storage request, validation of saved planner lines.
- 2026-12-06 — `README.md`, `docs/`: Documented iPad/offline use, deployment, PDF import formats, the savings planner, and related decisions.
- 2026-12-06 — `.github/workflows/deploy-pages.yml`, `README.md`, `docs/IPAD_AND_OFFLINE.md`, `docs/STATUS.md`, `docs/DECISIONS.md`: Published the app on GitHub Pages through a generated `gh-pages` branch; the workflow keeps it updated.
- 2026-12-06 — `frontend/src/App.tsx`, `frontend/src/components/TabBar.tsx` (replaces `Dock.tsx`), `frontend/src/components/Summaries.tsx`, `frontend/src/components/meta.ts`, `frontend/src/pages/Home.tsx`, `frontend/src/pages/More.tsx`, `frontend/src/pages/Analyze.tsx`, `frontend/src/pages/Data.tsx`, `frontend/src/styles/simple.css`, `frontend/src/main.tsx`, `frontend/src/state.tsx`, `frontend/src/components/ui.tsx`: Simple banking-app redesign — flat look, 5-tab bar with labels (Home, Activity, Insights, Save, More), summary card and quick actions on Home, import moved into an "Add statements" sheet, More page in iPhone-Settings style, latest month shown by default.
- 2026-12-06 — `frontend/src/components/ImportPanel.tsx`, `frontend/src/App.tsx`, `frontend/src/lib/ml/classifier.ts`, `frontend/src/lib/categorize.ts`, `frontend/src/lib/storage.ts`, `frontend/src/components/TransactionModal.tsx`, `frontend/src/components/TransactionList.tsx`, `frontend/src/pages/Activity.tsx`, `frontend/src/lib/lib.test.ts`: Imports are saved automatically like the demo; genuine repeated payments within one statement are kept; plain transfers are categorised as Other; no weak category guesses; "Check" flags only for reader problems; one-time re-sort of saved categories; "Looks right" button.
- 2026-12-06 — `frontend/src/components/charts/Timeline.tsx`, `frontend/src/pages/Analyze.tsx`: Chart taps open the matching transactions; touch-friendly cash-flow chart (tap shows numbers, second tap opens days); current month drawn dashed and labelled "so far"; flow bubbles no longer float.
- 2026-12-06 — `frontend/src/pages/Home.tsx`, `frontend/src/styles/simple.css`: Home summary card leads with Remaining (income − expenses), shows Income and Expenses with a spent-of-income bar; new "Month by month" table (income, expenses, remaining per month and in total, tap to select); unfinished month labelled "so far".
- 2026-12-06 — `frontend/src/lib/payees.ts`, `frontend/src/lib/payees.test.ts`, `frontend/src/components/PayeeBars.tsx`, `frontend/src/components/Summaries.tsx`, `frontend/src/pages/Home.tsx`, `frontend/src/pages/Analyze.tsx`, `docs/`: Regular payees — anyone paid in 3+ different months (at most about twice a month) gets their own line under a cleaned-up name in "Where it went" (By payee view) and in a "Regular payments" list on Insights.
- 2026-12-19 — `frontend/src/lib/pdf/parse.ts`, `frontend/src/lib/pdf/parse.test.ts`, `frontend/src/components/ImportPanel.tsx`, `frontend/src/lib/format.ts`, `frontend/src/pages/More.tsx`, `frontend/package.json`, `docs/`: PDF reader handles Revolut-style statements (month-first dates, AU$/US$ amounts, six-number rows, Category column, dash amounts from the balance change, repeated balances); import message reports the pages where transactions were found; AUD/NZD/CAD ledger currencies; added `npm start`.
- 2026-12-19 — `frontend/src/lib/payees.ts`, `frontend/src/lib/payees.test.ts`, `frontend/src/lib/categorize.ts`, `frontend/src/lib/lib.test.ts`, `frontend/src/lib/storage.ts`, `frontend/src/types.ts`, `frontend/src/components/meta.ts`, `frontend/src/components/PayeeBars.tsx`, `frontend/src/pages/Home.tsx`, `frontend/src/styles/simple.css`, `docs/`: "Where it came from" income-by-source panel on Home; frequent unnamed payees get their own named line in "Where it went"; Gambling category; money-transfer apps filed as Other; one-time re-sort of saved categories.
- 2026-12-19 — `frontend/src/App.tsx`, `frontend/src/lib/payees.ts`, `frontend/src/lib/payees.test.ts`, `docs/STATUS.md`: Saved "Uncategorized" rows are re-checked against the current rules on every start; frequent payees without a category show their own name (e.g. "bet365") instead of "Uncategorized".
- 2026-12-19 — `frontend/src/lib/categorize.ts`, `frontend/src/lib/payees.ts`, `frontend/src/lib/payees.test.ts`, `frontend/src/lib/lib.test.ts`, `frontend/src/lib/storage.ts`, `frontend/src/types.ts`, `frontend/src/components/meta.ts`, `frontend/src/App.tsx`, `docs/`: Removed the Gambling category; frequent payees in Uncategorized or Other show their own cleaned-up name as the category.
- 2026-12-19 — `frontend/src/lib/payees.ts`, `frontend/src/lib/payees.test.ts`, `frontend/src/lib/categorize.ts`, `frontend/src/lib/lib.test.ts`, `frontend/src/lib/storage.ts`, `frontend/src/components/meta.ts`, `docs/`: Income from the same source twice a month (or in 2+ months) gets its own category by name; "Where it came from" shows these dynamic categories; removed hardcoded payee/income keyword lists.
- 2026-12-19 — `frontend/src/components/charts/ConnectionGraph.tsx`, `frontend/src/components/meta.ts`, `docs/STATUS.md`: Flow graph branches income by source; Health colour changed from green to blue-cyan.
