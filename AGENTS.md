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
