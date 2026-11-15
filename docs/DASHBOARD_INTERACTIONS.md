# Dashboard interactions

## Layout

The saved-ledger dashboard is the first content below the app header, so users see their financial overview immediately. The introductory monthly-statement hero was removed. Import and review remain below the analysis area. After a PDF is recognized, the upload controls collapse and focus moves to the review queue; saving the rows restores the import controls for the next statement.

## Cash-flow timeline

The line view is the default and can be switched to monthly bars. In the all-months view, clicking a month drills into daily income and expense. The chart header shows the selected month and an “All months” control returns to the previous view. Clicking a day filters the dashboard to the selected month. Point size and its count label represent transaction volume; point height represents total income or expenses.

The “Export master Excel” button was removed from desktop and mobile navigation. Excel export support remains in the app code for now; the export action is no longer exposed in the interface.

## Other interactions

Month and week selectors filter the KPI cards, charts, and transaction list. KPI cards can filter to income or expenses. Category-chart selections filter the transaction list. Selecting a transaction opens its detail dialog. The light/dark appearance and chart type are saved in browser storage.

## Implementation note

These interactions are implemented as React components. Vite creates the production files served by the local Python app. Component and build details are documented in [React frontend](REACT_FRONTEND.md).
