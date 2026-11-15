# Financial Dashboard for Bank Statements

Ledgerly is a local React analytics app for user-supplied PDF bank statements. It extracts transactions into an editable review table and displays them in interactive overview, cash-flow, spending, and transaction views.

The app processes only sample data or bank statements supplied by the user. No real banking data is included with the project or committed to Git.

## Folder structure

```text
frontend/              React user interface and production build
  src/                 React components and styles
  dist/                Production files served by Python
backend/               Local PDF extraction and static-file server
  app/                 Server code
data/                  Local, untracked runtime data
  uploads/             Temporarily uploaded PDF files
docs/                  Architecture and implementation notes
  STATUS.md            Current progress and next concrete task
  ROADMAP.md           Planned implementation stages
  DECISIONS.md         Technical decisions and their rationale
  DATA_MODEL.md        Shared data model for table, export, and dashboard
```

## Planned workflow

1. Upload a PDF
2. Detect transactions, then review or correct them in a table
3. Save confirmed rows to the browser ledger
4. Explore income, expenses, categories, and transaction history

Current progress, open tasks, and next steps are tracked in [docs/STATUS.md](docs/STATUS.md). Technical decisions are recorded in [docs/DECISIONS.md](docs/DECISIONS.md).

## Run locally

Install the frontend and PDF parser once, build React, then start the app:

```powershell
cd frontend
npm install
npm run build
cd ..
python -m pip install -r backend/requirements.txt
python backend/app/server.py
```

Then open `http://127.0.0.1:8081`. The built React app is served by Python, and confirmed transactions remain in that browser's local storage. See [React frontend](docs/REACT_FRONTEND.md) for the page structure and interaction model.

## Change log

- 2026-11-15 — `.gitignore`: Explicitly excluded PDF statements and Excel exports from Git, while retaining the empty runtime folders.
- 2026-11-15 — `backend/`, `frontend/src/app.js`, `frontend/index.html`, `README.md`, `docs/`: Added a runnable local import API, date-sorted multi-month ledger handling, duplicate protection, and backend startup instructions.

- 2026-11-14 — `README.md`, `AGENTS.md`, `frontend/`, `backend/`, `data/`, `docs/`: Created the minimal app folder structure for PDF import, transaction tables, Excel export, and a dashboard.
- 2026-11-14 — `README.md`, `AGENTS.md`, `docs/`: Added progress documentation, roadmap, data model, and a storage decision for monthly PDF imports.
- 2026-11-14 — Documentation: Translated project documentation and agent guidance to English.
- 2026-11-14 — `frontend/index.html`, `frontend/src/app.js`, `frontend/src/style.css`, `docs/`: Added a working local-first PDF import prototype, transaction review queue, persistent master ledger, filtered dashboard, and formatted Excel export.
