# Savings planner (Save page)

The **Save** page answers two questions: *how do I save X per year?* and *what does my dream need each month?* It works without imported statements (type in income and costs) and can fill itself from statements.

## Inputs

- **Monthly income** and a **yearly savings goal**. Shortcuts are offered, for example €10,000 / year (¥1,000,000 for a yen ledger). The goal is stored as the existing monthly `savingsTarget` (yearly ÷ 12), so Plan, Forecast and "safe to spend" use the same number.
- **Cost lines.** Each line has a monthly amount and is either:
  - **Fixed:** rent, insurance, utilities, phone, loan. Never changed by the optimizer.
  - **Flexible:** groceries, dining out, shopping, transport, extra and so on. Can be lowered down to its **lowest OK** amount (default: half of the current amount), with a **priority** of *Cut first*, *Normal* or *Cut last*.
- **Fill from statements** creates one line per spending category from the median of completed months. Housing and Bills are marked fixed. Dining, Shopping and Entertainment are set to *Cut first*. Groceries, Transport and Health are set to *Cut last*.

## Optimizer (`lib/savings.ts`, `optimizeSavings`)

1. Needed per month = yearly goal ÷ 12. Gap = needed − (income − all costs).
2. If there is a gap, flexible lines are lowered tier by tier: *Cut first*, then *Normal*, then *Cut last*. The next tier is used only if the previous one cannot close the gap. Fixed lines are never touched.
3. Within a tier, every line gives up the same share of its room (amount − lowest OK), so no single cost is cut to zero while others stay untouched. Cuts are rounded to whole currency units (¥100 for yen) and never go below the floor.
4. If cutting every flexible line to its floor is not enough, the page shows three ways out:
   - the extra income needed per month (and per year);
   - how many months the goal takes at the reachable pace;
   - the goal that is reachable within 12 months.

**Use suggestions as monthly budgets** writes the suggested amounts of categorized flexible lines as budgets on the Plan page.

## Dreams

Dreams are the existing Plan goals (name, cost, already saved, deadline), so they show up in both places. For each dream the page shows:

- the **monthly amount needed** to reach it by the deadline;
- the share of your monthly savings it gets (savings are split by need when there are several dreams) and the **date it would be reached**;
- if it does not fit, the **extra per month** needed, and how long it takes at a 25% higher pace.

## Example (fictional)

Income ¥400,000, rent ¥120,000 and insurance ¥20,000 (fixed), groceries ¥60,000 (*Cut last*), extra ¥50,000 and dining ¥30,000 (*Cut first*), goal ¥1,800,000 per year:

- needed ¥150,000/month, left over ¥120,000, gap ¥30,000;
- the optimizer takes about ¥18,800 from extra and ¥11,300 from dining (the same 75% of each one's room);
- rent, insurance and groceries stay the same.

This case is covered by `lib/savings.test.ts`.
