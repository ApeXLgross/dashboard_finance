# PDF import (in the browser)

Statements are read on the device with pdf.js (`frontend/src/lib/pdf/`). Nothing is uploaded. Several PDFs can be selected at once. Password-protected PDFs ask for the password, which is used only to open the file and is never stored.

## Supported formats

| Language | Dates | Amounts | Debit / credit columns |
| --- | --- | --- | --- |
| German | `31.10.2026`, `31.10.26`, `31.10.` | `1.234,56`, `-45,00`, `45,00-` | Soll / Haben, Belastung / Eingang |
| English | `31/10/2026`, `2026-10-31`, `31 Oct 2026` (day first) | `1,234.56`, `(45.00)` | Debit / Credit, Withdrawals / Deposits |
| French | `31/10/2026`, `31 oct. 2026` | `1 234,56` (space as thousands separator) | Débit / Crédit, Sorties / Entrées |
| Spanish | `31/10/2026`, `31 oct 2026`, `31 de octubre de 2026` | `1.234,56` | Cargo / Abono, Adeudos / Ingresos |
| Japanese | `2026/10/31`, `2026年10月31日`, `令和8年10月31日`, `R8.10.31`, `08-10-31`, `10/31` | `1,234`, `¥1,234`, `1,234円`, `△1,234` | お支払金額 / お預り金額, 出金 / 入金, お引出 / お預入 |

US-style dates with the month first (`Oct 31, 2026`, `10/31/2026`) are not supported yet; such statements are read as day-first and need checking.

The language, currency (EUR, JPY, USD, GBP, CHF) and number style are detected per file. Japanese PDFs that use non-embedded fonts (common for bank passbooks) need the CJK character maps, which ship with the app and work offline.

## How a statement becomes rows

1. **Text lines.** Positioned text from each page is grouped into lines by baseline and split into tokens by real spaces and gaps (tighter for CJK text).
2. **Columns.** Header words (see the table) mark debit, credit and balance columns. Amounts are assigned to the nearest column.
3. **Rows.** A line with a date and at least one amount starts a transaction. Following lines without a date are added to its description. Summary lines (totals, 合計, opening/closing balance, Solde, Saldo …) are skipped, and the opening balance (前月繰越, Saldo anterior, Ancien solde …) is used as the starting balance.
4. **Signs.**
   - An explicit sign (minus, trailing minus, brackets, △/▲) is used as is.
   - Otherwise the debit or credit column decides.
   - Otherwise the change in the balance decides.
   - Otherwise income keywords decide (給与, 振込, Gutschrift, Abono, Virement reçu …). Rows decided this way are marked **Review**.
5. **Card statements.** Statements without balances whose amounts are mostly positive (クレジットカード ご利用明細, Kreditkartenabrechnung, Relevé de carte …) are read as card statements. Charges become expenses and refunds become income.
6. **Order and checks.** Statements listed newest first are reversed. Each balance is checked against the previous balance plus the amount, and mismatches are marked **Review**.
7. **Duplicates.** If a statement has balances, a repeated line is ignored. If it has none, a repeated line is kept and marked **Review**, because two equal payments on the same day can be real. Rows already in the ledger are shown dimmed and are not saved again.

## In the app

**Add statement** (Home, or More → Add statements) opens a small panel. Choose one or more PDFs; the transactions are saved straight away and Home updates, just like the demo data. A short message reports what happened, for example "183 transactions added · 1 marked “Check” in Activity". Rows that need a look can be filtered in Activity under **To check**. Open a row to edit it or confirm it with **Looks right**.

## Currency

The first imported statement sets the ledger currency. A statement in a different currency imports with a warning, because amounts are never converted. The currency can be changed on the Data page.

## Errors the user can see

Password required, wrong password, not a PDF, scanned image without text ("download a digital PDF from online banking"), damaged file, larger than 30 MB, no transactions recognized.

## Tests

`npm test` runs parser tests for German, Japanese passbook and card statements (including refunds and 前月繰越), French with spaced thousands, and Spanish with month names. All test data is fictional. A real German statement was compared offline with the previous Python importer (182 of 182 rows identical). The parser also flags one repeated payment for review, which the Python importer silently dropped.

## The Python importer

`backend/app/server.py` with `pypdf` is kept as an optional local server for the built app (`python backend/app/server.py`, port 8081). The app no longer calls its API: import and Excel export run in the browser, so the app also works on a static host and offline.
