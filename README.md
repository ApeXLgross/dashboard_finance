# Financial Dashboard for Bank Statements

Ledgerly is a private finance dashboard for PDF bank statements. It reads statements in **German, English, French, Spanish and Japanese**, turns them into an editable transaction table, exports them to Excel, and shows them in an interactive dashboard with budgets, a savings planner and on-device insights.

Everything runs in the browser on your own device. Statements are never uploaded. After the first visit the app works **offline**, and on iPad or iPhone it can be added to the Home Screen and used like an app.

The app processes only sample data or bank statements supplied by the user. No real banking data is included with the project or committed to Git.

## Use it on an iPad or iPhone

1. Open the published address in Safari (see [Publish](#publish-share-with-a-friend)).
2. Tap **Share → Add to Home Screen**.
3. Open Ledgerly from the Home Screen. It works without internet from now on.

Data stays on that device. Download a backup on the **Data** page now and then. Details: [docs/IPAD_AND_OFFLINE.md](docs/IPAD_AND_OFFLINE.md).

## Pages

| Tab | What it does |
| --- | --- |
| Home | Remaining (income − expenses), income and expenses; month-by-month table; where the money went, with regular payees (3+ months) under their own name; latest transactions |
| Activity | Searchable, editable transaction list ("To check" filter for rows that need a look) |
| Insights | Charts (categories, cash flow, months, money flow, transfers): tap anything to see its transactions; regular payments; unusual payments; subscriptions |
| **Save** | Yearly savings goal: fixed costs stay, flexible costs are optimized; dreams with the monthly amount they need ([docs/SAVINGS_PLANNER.md](docs/SAVINGS_PLANNER.md)) |
| More | Add statements, Excel export, backup and restore, currency, appearance, Budgets, Ask, more settings |

## Folder structure

```text
frontend/              React + TypeScript app (Vite), the whole application
  src/lib/pdf/         In-browser PDF statement reader (5 languages, card statements)
  src/lib/savings.ts   Savings optimizer
  public/              Manifest, icons; pdfjs/ is generated at build time
  scripts/             pdf.js asset copy, service-worker template, icon generator
  dist/                Production build (generated, not in Git)
backend/               Optional local static server (and the earlier Python importer)
data/                  Local, untracked runtime data (uploads/, exports/)
docs/                  Status, decisions, roadmap, data model, feature notes
.github/workflows/     GitHub Pages deployment
```

## Run locally

```powershell
cd frontend
npm install
npm test           # unit tests (parser, savings optimizer, …)
npm run dev        # development server on http://127.0.0.1:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve the build on http://localhost:4173 (offline mode active)
```

The optional Python server also serves the build: `python backend/app/server.py`, then open `http://127.0.0.1:8081`.

## Publish (share with a friend)

- **GitHub Pages (live):** https://apexlgross.github.io/dashboard_finance/. Every push to `main` that changes `frontend/` tests, builds and publishes the app to the `gh-pages` branch (`.github/workflows/deploy-pages.yml`).
- **Any static host:** upload the contents of `frontend/dist/` (for example with Netlify Drop).

HTTPS is required for offline mode and Home Screen installation. Each person who opens the link gets their own empty app; no data is shared.

Current progress is tracked in [docs/STATUS.md](docs/STATUS.md), and decisions in [docs/DECISIONS.md](docs/DECISIONS.md). PDF formats are described in [docs/PDF_IMPORT.md](docs/PDF_IMPORT.md).

## Change log

- 2026-12-06 — `frontend/`, `.github/workflows/deploy-pages.yml`, `.gitignore`, `README.md`, `docs/`: In-browser PDF import for German, English, French, Spanish and Japanese statements (including card statements and password-protected PDFs), multi-currency ledger, client-side Excel export, Savings planner page, offline PWA for iPad/iPhone, error recovery screen, GitHub Pages deployment.
- 2026-11-15 — `.gitignore`: Explicitly excluded PDF statements and Excel exports from Git, while retaining the empty runtime folders.
- 2026-11-15 — `backend/`, `frontend/src/app.js`, `frontend/index.html`, `README.md`, `docs/`: Added a runnable local import API, date-sorted multi-month ledger handling, duplicate protection, and backend startup instructions.

- 2026-11-14 — `README.md`, `AGENTS.md`, `frontend/`, `backend/`, `data/`, `docs/`: Created the minimal app folder structure for PDF import, transaction tables, Excel export, and a dashboard.
- 2026-11-14 — `README.md`, `AGENTS.md`, `docs/`: Added progress documentation, roadmap, data model, and a storage decision for monthly PDF imports.
- 2026-11-14 — Documentation: Translated project documentation and agent guidance to English.
- 2026-11-14 — `frontend/index.html`, `frontend/src/app.js`, `frontend/src/style.css`, `docs/`: Added a working local-first PDF import prototype, transaction review queue, persistent master ledger, filtered dashboard, and formatted Excel export.
