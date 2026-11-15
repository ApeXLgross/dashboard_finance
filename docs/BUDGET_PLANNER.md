# Budget Planner

## Purpose

The Budget page is a spreadsheet-style monthly calculator. It begins with the latest imported month and stores the plan in browser `localStorage` under `ledgerly-budget-plan-v1`.

## Default rows

The initial worksheet includes Rent, Groceries, Insurance, SIM & Mobile, Transport, Dining, and Uncategorized. Transaction descriptions and categories determine the latest actual amount. Users can edit every planned amount, rename rows, add custom expenses, and remove custom rows.

## Calculations

- **Planned expenses:** sum of editable expense amounts.
- **Money remaining:** income minus planned expenses.
- **After savings target:** remaining money minus the editable savings target.
- **Reduction needed:** additional expense reduction required when remaining money does not meet the savings target.

All edits save automatically and remain after the app is closed. **Refresh actuals** reloads actual values from the latest imported month while retaining planned values and the savings target.
