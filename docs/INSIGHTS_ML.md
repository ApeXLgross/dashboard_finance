# On-device intelligence

All learning and analysis runs in the browser on your own computer. Nothing is sent to the internet. There is no cloud AI and no API key.

## Category learning (`lib/ml/classifier.ts`)

Each transaction gets a category from the first step that applies:

1. **Merchant memory.** If you changed the category of a merchant before, your choice is used. Merchants are matched by a normalized key (`merchantKey`): lower-case, with reference numbers, dates, and IBANs removed.
2. **Naive Bayes model.** A multinomial Naive Bayes model learns from your categorized transactions. It uses description words, word pairs, the amount size (scaled by currency, so ¥ and € buckets match), and the sign. Japanese descriptions have no spaces, so they also contribute character bigrams (after NFKC normalization, which turns half-width katakana into full-width). Your own corrections count three times. A suggestion is used when the model is at least 60% sure.
3. **Keyword rules** (`lib/categorize.ts`). The single shared rule set, with German, English, French, Spanish and Japanese keywords (including the katakana used in bank passbooks, such as ヤチン for rent and デンキ for electricity).

If no step is sure enough (the model needs at least 60%), the row stays **Uncategorized** instead of getting a weak guess. Plain bank transfers to people (Überweisung, virement, transferencia, 振込 …) are filed as **Other**.

**Regular payees** (`lib/payees.ts`): an outgoing payee seen in 3 or more different months, about once or twice a month, is listed under its own name in Home → Where it went (By payee) and in Insights → Regular payments.

Only problems found by the statement reader mark a row **Check**: a failed balance check, a guessed +/− sign, or a possible duplicate. A missing category does not. After a rules update, categories the app chose itself are re-sorted once (`CATEGORY_RULES_VERSION` in `storage.ts`); the user's own choices are never changed.

## Offline assistant (`lib/ml/assistant.ts`)

Answering a question takes three steps:

1. **Extract.** Months ("last month", "October 2026"), categories and synonyms, merchants from your own ledger, amounts, and "top N" are found with rules.
2. **Classify.** The extracted parts are replaced by placeholders, and a Naive Bayes intent model trained on the phrases in `lib/ml/intents.ts` picks one of 17 question types.
3. **Calculate.** The answer is computed with the same functions the dashboard uses.

To teach the assistant new phrasings, add phrases to `INTENT_PHRASES`.

## Model file (`lib/ml/modelFile.ts`)

**Data → Download model file** saves the category model, the intent model, and the merchant rules as one JSON file. This is the safe equivalent of a pickle: it holds only counts and words, and loading it can never run code.

Loading a model file merges its counts into the local model, so knowledge carries over to another device.

## Insights (`lib/insights.ts`)

- **Recurring payments.** A merchant counts as recurring when it appears at least twice, at least 70% of the gaps match a weekly, monthly, quarterly, or yearly rhythm, and at least 60% of the amounts are within ±20% of the median amount. When one company bills several contracts, the group is split by amount. Price changes are reported.
- **Anomalies.** A robust z-score (median and MAD) above 3.5 compared with the same merchant (at least 4 past payments) or the same category (at least 6).
- **Possible double charges.** The same merchant and amount within 3 days.
- **Categories running hot.** Spending so far this month is more than 30% (and at least €20) above the median of earlier months at the same day of the month.

## Forecast (`lib/forecast.ts`)

- **Next month.** Recurring items converted to a monthly amount, plus the median variable spending per category over the last completed months. The range comes from the spread of past monthly expenses.
- **Month end.** Last known balance, plus recurring items still due, minus the median daily variable spending for the remaining days. "Safe to spend per day" subtracts fixed costs and the savings target.

## Planning (`lib/plan.ts`)

- **Budget suggestions.** The median of completed months per category, rounded up to 5 currency units (¥500 for yen).
- **Savings optimizer.** See [Savings planner](SAVINGS_PLANNER.md).
- **Budget progress.** Amber at 80%, red at 100%. Unspent budget can optionally roll over to the next month.
- **Goals.** The monthly surplus is shared between goals by what each one needs. Each goal is labelled On track, Tight, or Off track.
- **What-if.** Category cuts and cancelled subscriptions show the new surplus and the effect on goals, and can be applied as budgets.
