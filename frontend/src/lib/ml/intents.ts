import { currencyScale, currencySymbol } from "../format";

/**
 * Training phrases for the offline assistant's intent model.
 * Placeholders (<category>, <month>, <merchant>, <amount>, <number>) match what entity extraction
 * substitutes in a real question. Add phrasings here to teach the assistant.
 */
export const INTENT_PHRASES = {
  spend: [
    "how much did i spend", "how much did i spend on <category>", "what did i spend in <month>",
    "how much did i spend on <category> in <month>", "total expenses", "my spending in <month>",
    "how much money went out", "how much at <merchant>", "how much did i pay <merchant>",
    "how much do i spend on <category> per month", "expenses for <category>", "spent on <category> last month",
    "what are my expenses this month", "how much did <category> cost me", "spending on <merchant> in <month>",
  ],
  income: [
    "how much did i earn", "what was my income in <month>", "how much came in", "my salary", "total income",
    "how much money did i receive", "income this month", "how much did i get paid", "earnings last month",
    "what did i earn in <month>", "how much did i earn <month>", "how much did i earn in <month>",
    "how much did i make", "how much money did i make <month>", "what did i earn", "how much salary did i get",
    "how much was paid to me", "income <month>",
  ],
  net: [
    "did i save money", "how much did i save last month", "net cash flow", "am i in plus or minus",
    "was <month> positive", "what is left after expenses", "did i spend more than i earned", "how much is left over",
    "savings rate", "my net flow in <month>", "did i save money in <month>", "did i save anything",
    "how much did i save in <month>", "did i save <month>", "was i saving money",
  ],
  top_categories: [
    "where does my money go", "biggest spending categories", "top categories", "what do i spend most on",
    "spending breakdown", "category breakdown in <month>", "what are my main expenses", "top <number> categories",
    "which category costs the most", "split of my spending",
  ],
  top_merchants: [
    "where do i shop most", "top merchants", "who did i pay the most", "biggest payees", "which shops do i use most",
    "top <number> merchants", "where do i spend the most money", "most frequent stores", "which companies get my money",
  ],
  largest: [
    "biggest transactions", "largest expenses", "most expensive purchase", "what was my biggest payment",
    "top <number> expenses", "largest purchases in <month>", "highest transactions", "biggest bills",
  ],
  compare: [
    "compare <month> and <month>", "how did my spending change", "difference to last month", "month over month",
    "compared to last month", "is <category> going up", "did i spend more than last month",
    "compare this month with the previous month", "spending trend", "how has <category> changed",
  ],
  subscriptions: [
    "what subscriptions do i have", "recurring payments", "fixed costs", "monthly bills", "which payments repeat",
    "list my subscriptions", "standing orders", "regular payments", "what do i pay every month", "contracts and subscriptions",
  ],
  forecast: [
    "what will next month look like", "forecast", "predict my expenses", "end of month balance",
    "how much will i have at the end of the month", "projection for next month", "expected spending next month",
    "what bills are coming", "upcoming payments", "how much can i spend per day",
  ],
  afford: [
    "can i afford <amount>", "is <amount> too much", "can i buy something for <amount>", "should i spend <amount>",
    "do i have enough for <amount>", "can i afford a <amount> purchase", "is it ok to spend <amount> this month",
    "can i pay <amount> rent",
  ],
  save_tips: [
    "how can i save money", "where can i cut costs", "tips to save", "help me save <amount> a month", "how do i save more",
    "where can i spend less", "reduce my expenses", "how to save <amount>", "what should i cut", "make a savings plan",
  ],
  budget: [
    "am i over budget", "budget status", "how is my budget", "which budgets are exceeded", "budget for <category>",
    "am i within my budget", "how much budget is left", "remaining budget",
  ],
  goals: [
    "how are my goals", "will i reach my savings goal", "goal progress", "when will i reach my goal", "am i on track",
    "savings goals status", "how long until my goal",
  ],
  unusual: [
    "anything unusual", "any alerts", "strange transactions", "double charges", "suspicious payments",
    "anything i should know", "warnings", "odd spending", "duplicate payments", "insights",
  ],
  balance: [
    "what is my balance", "how much money do i have", "current balance", "account balance", "how much is on my account",
    "balance now", "what is my latest balance",
  ],
  count: [
    "how many transactions", "number of payments", "how many times did i pay <merchant>", "how many purchases in <month>",
    "count transactions", "how often did i go to <merchant>",
  ],
  help: ["help", "what can you do", "what can i ask", "examples", "how does this work", "hello", "hi"],
} satisfies Record<string, string[]>;

export type Intent = keyof typeof INTENT_PHRASES;

export const INTENT_LABELS: Record<Intent, string> = {
  spend: "Spending",
  income: "Income",
  net: "Net flow",
  top_categories: "Top categories",
  top_merchants: "Top merchants",
  largest: "Largest payments",
  compare: "Comparison",
  subscriptions: "Subscriptions",
  forecast: "Forecast",
  afford: "Affordability",
  save_tips: "Savings plan",
  budget: "Budget",
  goals: "Goals",
  unusual: "Alerts",
  balance: "Balance",
  count: "Count",
  help: "Help",
};

/** Example questions, written in the ledger currency. */
export function exampleQuestions(): string[] {
  const symbol = currencySymbol();
  const amount = (value: number) => `${symbol}${(value * currencyScale()).toLocaleString("en-US")}`;
  return [
    "How much did I spend on dining last month?",
    "Where does my money go?",
    "What subscriptions do I have?",
    `Can I afford ${amount(300)} this month?`,
    `Help me save ${amount(100)} a month`,
    "Compare this month with last month",
    "Anything unusual?",
    "What will next month look like?",
  ];
}
