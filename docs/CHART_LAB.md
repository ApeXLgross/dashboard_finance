# Chart Lab

## Purpose

Chart Lab is the final analytics view in the React navigation. It lets users inspect the same selected period through different visual models without changing the underlying ledger.

## Available charts

- **Connection graph:** uses a large floating radial layout to connect income to the account and the account to expense payees. Square-root scaling prevents large transfers from visually overwhelming other activity. Generic Überweisung, SEPA, and transfer descriptions are consolidated into a Transfers node. Selecting a node displays the transactions behind it.
- **Category bars:** compares spending categories and opens the selected category's transactions.
- **Monthly cash flow:** compares income and expenses over time and supports month-to-day drill-down.
- **Horizontal monthly bars:** compares monthly income and expenses on a shared horizontal scale.
- **Vertical monthly bars:** compares income and expenses with paired columns for each month.
- **Income vs expenses pie:** shows total incoming and outgoing flow as proportional slices.
- **Spending category pie:** shows the expense share of every category.

## Other grouping

The connection graph keeps the seven most material payees whose value is at least four percent of selected-period expenses or EUR 25. Remaining small payees are combined into an **Other** node. The note below the graph lists every payee included in that node, and selecting it shows all grouped transactions.

## Period behavior

The global period selector applies before the graph is calculated. Chart switching and node selections do not modify stored transaction data.
