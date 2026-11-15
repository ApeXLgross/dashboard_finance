# React frontend

## Architecture

The user interface is a React application written in TypeScript and built with Vite. Source files live in `frontend/src/`; `npm run build` type-checks the source and creates production files in `frontend/dist/`. The Python service automatically serves `frontend/dist/` when the build exists and continues to expose `/api/import` for local PDF extraction. See [TypeScript frontend](TYPESCRIPT.md).

The confirmed transaction ledger remains in browser `localStorage` under `ledgerly-master-ledger-v1`. Existing saved transactions from the previous frontend therefore remain available after the migration.

## Analytics views

- **Overview:** KPI cards, cash-flow timeline, category distribution, and recent transactions.
- **Cash flow:** large income/expense timeline, linked KPI filters, matching transaction list, and monthly comparison table. Selecting a period and then **Expenses** or **Income** displays every matching transaction for that month on the same page.
- **Spending:** category analysis linked to expense transactions.
- **Transactions:** searchable full ledger with a detail dialog.
- **Chart Lab:** selectable connection graph, category bars, and monthly cash-flow chart. See [Chart Lab](CHART_LAB.md).
- **Forecast:** next-month income, expense and net estimates, recurring transactions, and own-account transfer analysis. See [Forecast analytics](FORECAST.md).
- **Budget:** persistent spreadsheet-style monthly planning, custom expenses, savings targets, and reduction guidance. See [Budget Planner](BUDGET_PLANNER.md).

## Chart drill-down

The cash-flow timeline begins with monthly totals. Selecting a month changes the chart to daily activity for that month. **All months** returns to the monthly view. Selecting a day applies that month to the ledger and opens the transaction view. Point size represents transaction volume; vertical position represents income or expense value.

## PDF workflow

The **Import PDF statement** drawer appears after the analytics content and is closed by default. A selected PDF is sent to the local Python endpoint. Extracted rows can be edited, categorized, or removed before they are saved. Saving updates React state and browser storage immediately.

## Development and production

Install and build after changing React source:

```powershell
cd frontend
npm install
npm run build
cd ..
python backend/app/server.py
```

For frontend development, run `npm run dev` in `frontend/` while the Python service is running. Vite proxies `/api` requests to port 8081.
