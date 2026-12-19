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

## Ledgerly 4: static offline app instead of a local server (2026-12-06)

**Decision:** Read PDFs and build Excel files in the browser, and ship the app as an installable, offline-capable PWA on a static host. The Python server becomes optional.

- **Why:** The app has to run on a friend's iPad, which cannot run a Python server, and it has to work without internet. A static PWA meets both needs and keeps the privacy model: statements never leave the device.
- **Trade-off:** About 4.6 MB is downloaded and cached on first use. Most of it is the pdf.js worker and the CJK character maps that Japanese PDFs need. To keep the first screen fast, the PDF reader is a separate chunk that loads only on import.
- **Trade-off:** Data lives in one browser on one device. There is no sync; JSON backups move data between devices. Safari may evict data of sites that are not installed, so the app requests persistent storage and warns when a save fails.
- **Rejected:** A hosted backend with accounts. It would mean storing other people's bank data on a server, which is a far bigger privacy and security burden than this project needs.
- The earlier CDN loading of pdf.js and SheetJS is replaced by bundled pdf.js and a small built-in `.xlsx` writer (no SheetJS).

## Multilingual statement parser (2026-12-06)

**Decision:** One layout-tolerant parser with per-language vocabularies instead of one parser per bank.

- Sign detection tries, in order: explicit sign, debit/credit column, balance change, income keywords. Rows decided by keywords alone are marked for review, because guessing silently would corrupt totals.
- Card statements are detected by keywords, and for Japanese also by the pattern of no balances and mostly positive amounts. Their signs are flipped.
- A repeated identical line is dropped only when balances prove it is a repeat; otherwise it is kept and marked for review. The old Python importer dropped one genuine repeated payment in a real statement.
- The UI stays in English (project rule). Japanese, Spanish and French appear only as data.

## Publishing via the gh-pages branch (2026-12-06)

**Decision:** Publish the built app to a `gh-pages` branch instead of using the "GitHub Actions" Pages source. Pushing that branch turns GitHub Pages on without a settings change, which removed a setup step that kept failing. The workflow force-pushes the build there on every change, because the branch is generated output.

## Regular payees get their own line (2026-12-06)

**Decision:** An outgoing payee (grouped by `merchantKey`) paid in at least 3 different months, on average at most twice per month, is a *regular payee*. It is shown under its own cleaned-up name instead of only inside its category. This is a view: the stored `category` is not changed.

- **Why:** The user wants to see exactly what recurring money goes to, e.g. a monthly transfer to a person or a phone contract, instead of "Other" or "Bills".
- **Trade-off:** Looser than the subscription detector (no fixed interval or stable amount needed). The "at most twice a month" rule keeps supermarkets and cafés in their categories, so the breakdown does not split into dozens of shop names. The lines still add up to the period's expenses.

## Simple app structure and automatic import (2026-12-06)

**Decision:** Five labelled tabs (Home, Activity, Insights, Save, More) instead of seven unlabelled dock icons, and imports that save immediately.

- **Why:** User feedback was that the app felt cluttered. After an import "nothing happened" because the rows waited in a long review table with the Save button at the very end.
- **Trade-off:** Rows are no longer reviewed before saving. Rows with real problems (balance mismatch, guessed sign, possible duplicate) are marked "Check" in Activity, where they can be edited or confirmed with "Looks right". Importing the same PDF again adds nothing.
- **Categories:** A model guess below 60% is not shown as the category, because a wrong category is worse than "Uncategorized". Plain bank transfers become "Other". A missing category is not a reason to flag a row.

## Ledger currency (2026-12-06)

**Decision:** One currency per ledger, set by the first imported statement; amounts are never converted. Thresholds that were written for euros (anomaly minimums, rounding steps, graph cut-offs) are multiplied by a currency scale (100 for JPY).

## Statements with summary pages, dash amounts and repeated balances (2026-12-19)

**Decision:** Every page is scanned and only dated lines with amounts count as transactions, so summary and legal pages are skipped on their own; the import message names the pages where transactions were found instead of showing a page picker. A lone "-" in the amount column means the amount is not printed: it is taken from the balance change, and the row is dropped if the balance did not change. A dash right next to a number is still read as its minus sign. A line identical to the previous one (same date, text, amount and balance) is a page-break repeat and is dropped; identical lines further apart are real bookings.

**Trade-off:** Up to six trailing numbers are read for decimal formats (Revolut has five columns), but yen statements stay at four, because their whole-number amounts are hard to tell apart from numbers in the description. A consolidated statement with several currency accounts still imports into one ledger currency; the dominant currency wins.

## Categories for frequent payees are found from the data, not written into the code (2026-12-19)

**Decision:** No payee or merchant names are listed in the code for this. A payee in Uncategorized or Other that is paid 3+ times (3+ on one day or in 2+ months), and an income source that pays twice in a month or in 2+ months, is shown with its own name as the category. "Where it came from" uses the same names; one-off income is "Other income". This happens when rows are displayed; the saved rows keep their category, and categories the user picked are never replaced.

**Trade-off:** Earlier keyword groups (Gambling, money-transfer apps, Salary/Top-ups/Refunds) were removed at the user's request. Names are only as clean as the bank's description, so one payee written two ways (e.g. "Transfer to JANE DOE" and "To J DOE") gives two lines until the user merges them by changing the category with "apply to similar".

## Savings planner reuses plan state (2026-12-06)

**Decision:** The Save page stores its yearly goal as the existing monthly `savingsTarget` and uses the existing `goals` as dreams. Only the cost lines are new (`PlanState.lines`). This way Plan, Forecast, Save and "safe to spend" always agree, and there is one source of truth.

