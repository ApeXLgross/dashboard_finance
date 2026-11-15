# Forecast analytics

## Next-month estimate

The Forecast page estimates next month's income and expenses with a recency-weighted average of up to the latest three imported months. The oldest available month receives weight 1, the next weight 2, and the newest weight 3. Expected net flow is forecast income minus forecast expenses.

The horizontal chart shows up to six observed months followed by the forecast month. Estimates use imported history only and cannot account for future one-off events.

## Recurring transactions

Descriptions are normalized by removing numbers and repeated spaces. A transaction is treated as recurring when the same normalized description appears in at least two different months. The page shows its average signed amount, usual calendar day, and number of observed months so the user can anticipate the next occurrence.

## Arun, Trade Republic, and Revolut transfers

The Own Account panel matches transaction descriptions containing `Arun`, `Trade Republic`, or `Revolut`, case-insensitively. It calculates:

- **Sent:** absolute total of matching negative amounts.
- **Received:** total of matching positive amounts.
- **Net transfer:** received minus sent.

The three summary cards are interactive. Selecting **Sent** lists every matching outgoing transfer, selecting **Received** lists every matching incoming transfer, and selecting **Net transfer** restores the complete matching list.

The same dynamic summary is available on Cash Flow for the selected period and on Forecast for all imported history.
