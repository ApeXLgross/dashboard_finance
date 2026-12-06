# Transaction data model

The confirmed transaction ledger is the single data source. The dashboard, Excel export, insights, and on-device models all read from it.

| Field | Type | Meaning |
| --- | --- | --- |
| `Date` (`date`) | ISO date | Transaction date from the PDF |
| `Description` (`description`) | Text | Booking text, cleaned of broken umlauts, IBAN/BIC codes, and a trailing currency |
| `Amount` (`amount`) | Number | Income is positive, expenses are negative |
| `Balance` (`balance`) | Number, optional | Account balance after the transaction (used for the reconciliation check and the month-end forecast) |
| `category` | Text, optional | One of the shared categories (`types.ts`: Housing, Groceries, Dining, Transport, Health, Shopping, Entertainment, Bills, Income, Other, Uncategorized) |
| `type` | `income` \| `expense` \| `transfer`, optional | Set explicitly by the user. If missing, it is derived: own-account names (Settings) mean transfer, otherwise the amount sign decides |
| `categorySource` | `rule` \| `learned` \| `memory` \| `user` | Where the category came from |
| `confidence` | 0–1, optional | Confidence of the suggested category |
| `needsReview` | Boolean, optional | Low confidence, or the row failed the statement balance check |
| `sourceFile` | Text, optional | Name of the imported PDF |
| `demo` | Boolean, optional | Fictional demo row that can be removed in one click |

**Transfers** between your own accounts never count as income or spending.

`Date`, `Description`, and `Amount` are required. Duplicates (same date, description, amount, and balance) are skipped when importing.

## Savings planner lines (`PlanState.lines`)

| Field | Type | Meaning |
| --- | --- | --- |
| `id`, `name` | Text | Identifier and label (e.g. Rent, Groceries) |
| `amount` | Number | Monthly amount, positive |
| `fixed` | Boolean | Fixed costs are never changed by the optimizer |
| `floor` | Number, optional | Lowest acceptable monthly amount of a flexible line (default: half) |
| `priority` | `first` \| `normal` \| `last`, optional | Order in which flexible lines are cut |
| `category` | Text, optional | Category used when suggestions are applied as budgets |

The yearly goal shown on the Save page is `savingsTarget × 12`. Dreams are the existing `goals`.

## Browser storage keys

| Key | Content |
| --- | --- |
| `ledgerly-master-ledger-v1` | Transactions |
| `ledgerly-settings-v1` | Own-account names and the ledger `currency` (EUR, JPY, USD, GBP, CHF; default EUR) |
| `ledgerly-category-memory-v1` | Learned merchant rules |
| `ledgerly-plan-v2` | Income, monthly savings target, budgets, goals, and the savings planner `lines` (migrated from `ledgerly-budget-plan-v1`) |
| `ledgerly-imported-model-v1` | Model file loaded from disk |
| `ledgerly-theme` | auto / light / dark |
