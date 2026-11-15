# Technical Decisions

## React application and build output

**Decision:** Use React with Vite for the analytics interface and keep the Python PDF service as the production server.

React owns page navigation, filter state, chart drill-down, import review, and dialogs. Vite produces static files in `frontend/dist/`; the Python server prefers that directory when it exists. This preserves one local origin for the UI and `/api/import`, while allowing component-based development. Browser storage remains the ledger source so existing confirmed data survives the migration.

## Storage in the first prototype

**Decision:** Start without a database.

For a monthly uploaded PDF, this workflow is sufficient:

1. Upload a PDF and extract transactions
2. Correct transactions in the table
3. Download an Excel file
4. Display a dashboard for the current import

The uploaded PDF and transactions are available only for the current session. The Excel file is the user's durable output. This is simpler, cheaper, and more privacy-friendly.

## When a database is needed

A database is recommended once at least one of these goals applies:

- several months should remain available for analysis after the app is closed;
- multiple users need separate data and sign-in;
- categories, corrections, or rules should be saved permanently;
- Excel files should be available for download later.

In that case, user-confirmed transactions—not PDFs—become the primary source. PDFs can be deleted after extraction.

## Planned scaling stages

| Scope | Storage |
| --- | --- |
| One monthly import | Browser memory during the session + Excel download |
| One user, several months on the same device | Browser storage (IndexedDB) |
| Multiple devices or users | Database and authentication |

## Excel export

Excel is an export format, not a replacement for a database. However, it is sufficient for the first monthly workflow because users receive an editable copy of their cleaned transactions.

## One master Excel file

The app does not create a separate spreadsheet for every PDF. Instead, a user reviews imported rows and appends them to one master ledger stored locally in the browser. **Export master Excel** creates one current, formatted `ledgerly-master-ledger.xlsx` file containing the full saved ledger.

Browsers cannot silently overwrite a previously downloaded file. When exporting again, save the download with the same name and choose **Replace** in the browser or operating system if prompted.

The exported workbook contains one `Transactions` sheet with readable column widths, numeric amount formats, and an Excel filter row.

## Browser libraries

## Dashboard interaction model

**Decision:** Keep filtering and visualization client-side so month/week filters, line-versus-bar chart selection, transaction detail dialogs, and light/dark theme preferences respond instantly without sending ledger data to a server. The line chart is the default view because it makes month-to-month movement easier to scan; monthly bars remain available for direct income-versus-expense comparison.

The first frontend loads PDF.js for local PDF text extraction and SheetJS for `.xlsx` export from public CDNs. They are necessary to make PDF import and native Excel export work without a server. For an offline or production release, these files should be bundled and served with the app instead.

## Local import service

**Decision:** Use a small standard-library Python server plus `pypdf` for the local runnable application.

The server exposes a same-origin PDF import API and serves the frontend, while the editable table remains the source of truth. This gives the app a proper local backend without sending statements to a third party. The browser PDF.js parser remains a fallback when the frontend is served statically.

## Multi-month ordering and duplicates

**Decision:** Store confirmed transactions in browser storage and sort by transaction `Date`, not upload time.

Users can upload an October statement in November and a January statement later; all dashboard filters, the recent list, and the Excel export use the transaction date. Before rows are added, Ledgerly compares date, description, amount, and balance to prevent accidental repeat imports.
