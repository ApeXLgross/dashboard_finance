import type { PlanState, Transaction } from "../../types";
import { CATEGORIES } from "../../types";
import { byCategory, isExpense, isIncome, median, monthOf, monthsIn, sortRows, sum, totals } from "../aggregate";
import { displayName, merchantKey } from "../categorize";
import { completedMonths, forecastNextMonth, projectMonthEnd } from "../forecast";
import { currencyScale, dayLabel, money, monthName, roundStep } from "../format";
import { buildInsights, monthlyEquivalent, type Recurring } from "../insights";
import { budgetProgress, goalStatuses, previousMonth } from "../plan";
import { exampleQuestions, INTENT_PHRASES, type Intent } from "./intents";
import { predictNB, trainNB, type NBModel } from "./naiveBayes";

export interface Entities {
  categories: string[];
  months: string[];
  amount?: number;
  count?: number;
  merchant?: { key: string; name: string };
}

export interface Answer {
  intent: Intent;
  confidence: number;
  entities: Entities;
  text: string;
  bullets?: string[];
  rows?: Transaction[];
  uncertain?: boolean;
}

export interface AskContext {
  rows: Transaction[];
  plan: PlanState;
  recurring: Recurring[];
  today: string;
}

const CATEGORY_SYNONYMS: Record<string, string[]> = {
  Groceries: ["groceries", "grocery", "supermarket", "supermarkets", "food shopping", "lebensmittel"],
  Dining: ["dining", "restaurant", "restaurants", "eating out", "takeaway", "take away", "delivery", "cafe", "cafes", "coffee", "lunch", "dinner", "mensa"],
  Housing: ["housing", "rent", "apartment", "flat", "miete"],
  Transport: ["transport", "transportation", "train", "trains", "bus", "travel", "commute", "fuel", "petrol", "car", "taxi"],
  Health: ["health", "doctor", "pharmacy", "medicine", "gym", "fitness"],
  Shopping: ["shopping", "clothes", "clothing", "electronics", "online shopping"],
  Entertainment: ["entertainment", "fun", "movies", "cinema", "streaming", "games", "gaming"],
  Bills: ["bills", "bill", "utilities", "phone", "mobile", "internet", "insurance", "electricity"],
  Other: ["other"],
};

const MONTH_WORDS: [RegExp, number][] = [
  [/^(jan|january|januar)$/, 1], [/^(feb|february|februar)$/, 2], [/^(march|märz|maerz)$/, 3], [/^(apr|april)$/, 4],
  [/^(may|mai)$/, 5], [/^(jun|june|juni)$/, 6], [/^(jul|july|juli)$/, 7], [/^(aug|august)$/, 8],
  [/^(sep|sept|september)$/, 9], [/^(oct|october|oktober)$/, 10], [/^(nov|november)$/, 11], [/^(dec|december|dezember)$/, 12],
];

/** Generic words that must not identify a merchant on their own. */
const MERCHANT_STOP = new Set(["markt", "store", "filiale", "shop", "center", "city", "demo", "payment", "transfer", "the", "and", "monthly", "contract", "membership"]);

const CURRENCY_WORD = /^(€|eur|money|euros|¥|円|yen|jpy|\$|usd|dollar|dollars|£|gbp|chf)$/;

export function tokenize(text: string): string[] {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/<(\w+)>/g, " ph_$1 ")
    .replace(/([€¥$£円])/g, " $1 ")
    .replace(/(\d)k\b/g, "$1000")
    .replace(/[^a-z0-9äöüß_€¥$£円.,\s-]/g, " ")
    .split(/\s+/)
    .map((token) => token.replace(/^[.,-]+|[.,-]+$/g, ""))
    .filter(Boolean);
}

const withBigrams = (tokens: string[]) => [...tokens, ...tokens.slice(1).map((token, i) => `${tokens[i]}__${token}`)];

export function trainIntentModel(): NBModel {
  return trainNB(Object.entries(INTENT_PHRASES).flatMap(([label, phrases]) =>
    phrases.map((phrase) => ({ label, tokens: withBigrams(tokenize(phrase)) }))));
}

const monthNumber = (word: string) => {
  for (const [pattern, month] of MONTH_WORDS) if (pattern.test(word)) return month;
  return null;
};

/** Finds months, categories, amounts, counts and merchants, and replaces them by placeholders. */
export function extractEntities(question: string, rows: Transaction[]): { entities: Entities; tokens: string[] } {
  const words = tokenize(question);
  const padded = ` ${words.join(" ")} `;
  const months = monthsIn(rows);
  const latest = months.at(-1) || "";
  const entities: Entities = { categories: [], months: [] };
  const slots = [...words];

  if (/\b(this|current) month\b/.test(padded) && latest) entities.months.push(latest);
  if (/\b(last|previous|past) month\b/.test(padded) && latest) entities.months.push(previousMonth(latest));
  words.forEach((word, index) => {
    if (/^(\d{4})-(\d{2})$/.test(word)) {
      entities.months.push(word);
      slots[index] = "ph_month";
      return;
    }
    const month = monthNumber(word);
    if (!month || (word === "may" && words[index + 1] === "i")) return;
    const year = /^(19|20)\d{2}$/.test(words[index + 1] || "") ? words[index + 1] : null;
    let key: string;
    if (year) {
      key = `${year}-${String(month).padStart(2, "0")}`;
      slots[index + 1] = "";
    } else {
      key = months.filter((item) => Number(item.slice(5, 7)) === month).at(-1) || `${(latest || "2026").slice(0, 4)}-${String(month).padStart(2, "0")}`;
    }
    entities.months.push(key);
    slots[index] = "ph_month";
  });
  for (let i = 0; i < slots.length - 1; i += 1) {
    if (/^(this|current|last|previous|past)$/.test(slots[i]) && slots[i + 1] === "month") {
      slots[i] = "ph_month";
      slots[i + 1] = "";
    }
  }

  const top = padded.match(/\btop (\d{1,2})\b/) || padded.match(/\b(\d{1,2}) (biggest|largest|highest|top)\b/);
  if (top) entities.count = Number(top[1]);
  words.forEach((word, index) => {
    if (entities.amount != null) return;
    const grouped = /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(word);
    if (!grouped && !/^\d+([.,]\d{1,2})?$/.test(word)) return;
    const value = Number(grouped ? word.replace(/,/g, "") : word.replace(",", "."));
    const hasCurrency = CURRENCY_WORD.test(words[index - 1] || "") || CURRENCY_WORD.test(words[index + 1] || "");
    const isYear = /^(19|20)\d{2}$/.test(word) && slots[index - 1] === "ph_month";
    const isCount = entities.count != null && value === entities.count;
    if ((hasCurrency || (!isYear && !isCount)) && slots[index] !== "") {
      entities.amount = value;
      slots[index] = "ph_amount";
    } else if (isCount) {
      slots[index] = "ph_number";
    }
  });

  for (const category of CATEGORIES) {
    if (category === "Uncategorized" || category === "Income") continue;
    const phrase = [category.toLowerCase(), ...(CATEGORY_SYNONYMS[category] || [])]
      .sort((a, b) => b.length - a.length)
      .find((candidate) => padded.includes(` ${candidate} `));
    if (!phrase) continue;
    entities.categories.push(category);
    const parts = phrase.split(" ");
    for (let i = 0; i <= slots.length - parts.length; i += 1) {
      if (parts.every((part, offset) => slots[i + offset] === part)) {
        slots[i] = "ph_category";
        for (let j = 1; j < parts.length; j += 1) slots[i + j] = "";
      }
    }
  }

  const names: Record<string, string> = {};
  for (const row of rows) {
    const key = merchantKey(row.description);
    if (key) names[key] = displayName(row.description);
  }
  let best: { key: string; score: number } | null = null;
  for (const key of Object.keys(names)) {
    const parts = key.split(" ").filter((part) => part.length >= 3 && !MERCHANT_STOP.has(part));
    const score = parts.filter((part) => slots.includes(part)).length;
    if (score && parts.some((part) => part.length >= 4 && slots.includes(part)) && (!best || score > best.score)) best = { key, score };
  }
  if (best) {
    entities.merchant = { key: best.key, name: names[best.key] };
    const parts = new Set(best.key.split(" "));
    slots.forEach((slot, index) => { if (parts.has(slot)) slots[index] = "ph_merchant"; });
  }

  entities.months = [...new Set(entities.months)];
  return { entities, tokens: slots.filter(Boolean) };
}

export function classify(question: string, rows: Transaction[], model: NBModel) {
  const { entities, tokens } = extractEntities(question, rows);
  const ranked = predictNB(model, withBigrams(tokens));
  const [intent, confidence] = ranked[0] || ["help", 0];
  return { intent: intent as Intent, confidence, entities, ranked };
}

const pct = (value: number) => `${Math.round(value * 100)}%`;
const FLEXIBLE = ["Dining", "Shopping", "Entertainment", "Other", "Uncategorized"];
type Reply = Pick<Answer, "text" | "bullets" | "rows">;

function scope(rows: Transaction[], entities: Entities, defaultLatest: boolean) {
  const latest = monthsIn(rows).at(-1);
  const months = entities.months.length ? entities.months : defaultLatest && latest ? [latest] : [];
  let scoped = months.length ? rows.filter((row) => months.includes(monthOf(row))) : rows;
  if (entities.categories.length) scoped = scoped.filter((row) => entities.categories.includes(String(row.category || "Uncategorized")));
  if (entities.merchant) scoped = scoped.filter((row) => merchantKey(row.description) === entities.merchant!.key);
  const label = months.length ? months.map(monthName).join(" + ") : "all imported months";
  return { scoped, months, label };
}

const subject = (entities: Entities) =>
  entities.merchant ? ` at ${entities.merchant.name}` : entities.categories.length ? ` on ${entities.categories.join(" and ")}` : "";

function typicalMonth(rows: Transaction[], predicate: (row: Transaction) => boolean) {
  return median(completedMonths(rows).map((month) => sum(rows.filter((row) => monthOf(row) === month && predicate(row)).map((row) => Math.abs(row.amount)))));
}

function spend(context: AskContext, entities: Entities): Reply {
  const { scoped, label } = scope(context.rows, entities, true);
  const expenses = scoped.filter(isExpense);
  const total = sum(expenses.map((row) => Math.abs(row.amount)));
  const typical = typicalMonth(context.rows, (row) => isExpense(row)
    && (!entities.categories.length || entities.categories.includes(String(row.category || "Uncategorized")))
    && (!entities.merchant || merchantKey(row.description) === entities.merchant.key));
  const comparison = typical > 0 && entities.months.length <= 1
    ? ` That is ${total > typical ? `${pct(total / typical - 1)} more` : total < typical ? `${pct(1 - total / typical)} less` : "about the same as"}${total === typical ? "" : " than"} your typical month (${money.format(typical)}).`
    : "";
  return {
    text: `You spent ${money.format(total)}${subject(entities)} in ${label} across ${expenses.length} transaction${expenses.length === 1 ? "" : "s"}.${comparison}`,
    rows: sortRows(expenses).reverse().slice(0, 12),
  };
}

function income(context: AskContext, entities: Entities): Reply {
  const { scoped, label } = scope(context.rows, { ...entities, categories: [] }, true);
  const received = scoped.filter(isIncome);
  const total = sum(received.map((row) => row.amount));
  const largest = [...received].sort((a, b) => b.amount - a.amount)[0];
  return {
    text: `You received ${money.format(total)} in ${label}${largest ? `. The largest payment was ${displayName(largest.description)} (${money.format(largest.amount)})` : ""}.`,
    rows: sortRows(received).reverse(),
  };
}

function net(context: AskContext, entities: Entities): Reply {
  const { scoped, label } = scope(context.rows, { ...entities, categories: [] }, true);
  const result = totals(scoped);
  const rate = result.income > 0 ? result.net / result.income : 0;
  return {
    text: result.net >= 0
      ? `Yes — in ${label} you kept ${money.format(result.net)} (${pct(rate)} of income). Income ${money.format(result.income)}, expenses ${money.format(result.expenses)}.`
      : `In ${label} you spent ${money.format(-result.net)} more than you earned. Income ${money.format(result.income)}, expenses ${money.format(result.expenses)}.`,
    bullets: result.transfers ? [`Transfers between your own accounts (${money.format(result.transfers)}) are not counted as spending.`] : undefined,
  };
}

function topCategories(context: AskContext, entities: Entities): Reply {
  const { scoped, label } = scope(context.rows, { ...entities, categories: [] }, false);
  const groups = byCategory(scoped);
  const total = sum(groups.map(([, value]) => value)) || 1;
  if (!groups.length) return { text: `There is no spending in ${label}.` };
  return {
    text: `In ${label} most money went to ${groups[0][0]} (${pct(groups[0][1] / total)} of spending).`,
    bullets: groups.slice(0, entities.count || 5).map(([name, value]) => `${name}: ${money.format(value)} · ${pct(value / total)}`),
  };
}

function topMerchants(context: AskContext, entities: Entities): Reply {
  const { scoped, label } = scope(context.rows, { ...entities, merchant: undefined }, false);
  const groups: Record<string, { name: string; amount: number; count: number }> = {};
  for (const row of scoped.filter(isExpense)) {
    const key = merchantKey(row.description) || row.description;
    groups[key] ||= { name: displayName(row.description), amount: 0, count: 0 };
    groups[key].amount += Math.abs(row.amount);
    groups[key].count += 1;
  }
  const top = Object.values(groups).sort((a, b) => b.amount - a.amount).slice(0, entities.count || 5);
  if (!top.length) return { text: `There is no spending in ${label}.` };
  return {
    text: `Your top merchant in ${label} is ${top[0].name} with ${money.format(top[0].amount)}.`,
    bullets: top.map((item) => `${item.name}: ${money.format(item.amount)} · ${item.count}×`),
  };
}

function largest(context: AskContext, entities: Entities): Reply {
  const { scoped, label } = scope(context.rows, entities, false);
  const top = scoped.filter(isExpense).sort((a, b) => a.amount - b.amount).slice(0, entities.count || 5);
  if (!top.length) return { text: `No expenses found in ${label}.` };
  return {
    text: `The largest payment${subject(entities)} in ${label} was ${displayName(top[0].description)}: ${money.format(Math.abs(top[0].amount))} on ${dayLabel(top[0].date)}.`,
    rows: top,
  };
}

function compare(context: AskContext, entities: Entities): Reply {
  const latest = monthsIn(context.rows).at(-1);
  if (!latest) return { text: "Import at least two months to compare them." };
  const [before, after] = entities.months.length >= 2
    ? [...entities.months].sort().slice(-2)
    : entities.months.length === 1 ? [previousMonth(entities.months[0]), entities.months[0]] : [previousMonth(latest), latest];
  const rowsOf = (month: string) => context.rows.filter((row) => monthOf(row) === month
    && (!entities.categories.length || entities.categories.includes(String(row.category || "Uncategorized"))));
  const a = totals(rowsOf(before));
  const b = totals(rowsOf(after));
  if (!a.count) return { text: `There is no data for ${monthName(before)} to compare with.` };
  const change = b.expenses - a.expenses;
  const catsA = Object.fromEntries(byCategory(rowsOf(before)));
  const catsB = Object.fromEntries(byCategory(rowsOf(after)));
  const changes = [...new Set([...Object.keys(catsA), ...Object.keys(catsB)])]
    .map((name): [string, number] => [name, (catsB[name] || 0) - (catsA[name] || 0)])
    .sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))
    .slice(0, 4);
  return {
    text: `${subject(entities) ? `Spending${subject(entities)}` : "Spending"} went ${change >= 0 ? "up" : "down"} by ${money.format(Math.abs(change))} from ${monthName(before)} (${money.format(a.expenses)}) to ${monthName(after)} (${money.format(b.expenses)}).${after === latest ? " The latest month may still be incomplete." : ""}`,
    bullets: changes.map(([name, value]) => `${name}: ${value >= 0 ? "+" : "−"}${money.format(Math.abs(value))}`),
  };
}

function subscriptions(context: AskContext): Reply {
  const items = context.recurring.filter((item) => item.kind === "expense");
  if (!items.length) return { text: "No recurring payments detected yet. They appear after the same payment shows up in at least two periods." };
  const monthly = sum(items.map((item) => Math.abs(monthlyEquivalent(item))));
  return {
    text: `I found ${items.length} recurring payments costing about ${money.format(monthly)} per month.`,
    bullets: items.map((item) => `${item.name}: ${money.format(Math.abs(item.lastAmount))} ${item.cadence}, next around ${dayLabel(item.nextDate)}${item.priceChange ? ` (price changed from ${money.format(Math.abs(item.priceChange.from))})` : ""}`),
  };
}

function forecast(context: AskContext): Reply {
  const next = forecastNextMonth(context.rows, context.recurring);
  const end = projectMonthEnd(context.rows, context.recurring, context.plan.savingsTarget);
  if (!next || !end) return { text: "Import at least one statement to create a forecast." };
  const bullets = [
    `${monthName(next.month)}: income ≈ ${money.format(next.income)}, expenses ≈ ${money.format(next.expenses)}, net ≈ ${money.format(next.net)} (range ${money.format(next.low)} to ${money.format(next.high)}).`,
    ...end.upcoming.slice(0, 5).map((item) => `Still due ${dayLabel(item.date)}: ${item.name} ${money.format(item.amount)}`),
  ];
  return {
    text: `${end.projectedBalance == null
      ? `${monthName(end.month)} should end with a net flow near ${money.format(end.projectedNet)}.`
      : `Your balance should end ${monthName(end.month)} near ${money.format(end.projectedBalance)} (±${money.format(end.band)}).`} You can spend about ${money.format(end.safePerDay)} per day for the remaining ${end.daysLeft} days.`,
    bullets,
  };
}

function afford(context: AskContext, entities: Entities): Reply {
  if (entities.amount == null) return { text: `Tell me the amount, for example “${exampleQuestions()[3]}”` };
  const end = projectMonthEnd(context.rows, context.recurring, context.plan.savingsTarget);
  const next = forecastNextMonth(context.rows, context.recurring);
  if (!end || !next) return { text: "Import statements first so I can check your budget." };
  const free = end.safePerDay * end.daysLeft;
  const surplus = Math.max(0, next.net - context.plan.savingsTarget);
  const amount = entities.amount;
  if (free >= amount) {
    return { text: `Yes. After expected bills${context.plan.savingsTarget ? " and your savings target" : ""} you have about ${money.format(free)} free this month. Spending ${money.format(amount)} leaves ${money.format(free - amount)} for the remaining ${end.daysLeft} days.` };
  }
  if (free + surplus >= amount) {
    return { text: `Not comfortably this month (about ${money.format(free)} free), but next month's expected surplus of ${money.format(surplus)} would cover it. Waiting until ${monthName(next.month)} is safer.` };
  }
  const months = surplus > 0 ? Math.ceil((amount - free) / surplus) : null;
  return {
    text: months
      ? `Probably not right now. With your typical surplus of ${money.format(surplus)} per month, saving ${money.format(amount)} would take about ${months} month${months === 1 ? "" : "s"}.`
      : "Not at the moment — your expected expenses are higher than your income. Ask “How can I save money?” for a plan.",
  };
}

function saveTips(context: AskContext, entities: Entities): Reply {
  const months = completedMonths(context.rows);
  const step = roundStep();
  const cuts = FLEXIBLE
    .map((category): [string, number] => [category, median(months.map((month) => sum(context.rows
      .filter((row) => isExpense(row) && monthOf(row) === month && (row.category || "Uncategorized") === category)
      .map((row) => Math.abs(row.amount)))))])
    .filter(([, value]) => value >= 20 * currencyScale())
    .sort((a, b) => b[1] - a[1])
    .map(([category, value]): [string, number, number] => [category, Math.max(step, Math.round((value * 0.2) / step) * step), value]);
  const small = context.recurring.filter((item) => item.kind === "expense" && Math.abs(item.lastAmount) < 60 * currencyScale()
    && !/rent|miete|insurance|versicherung|家賃|保険/i.test(item.name));
  const smallMonthly = sum(small.map((item) => Math.abs(monthlyEquivalent(item))));
  const steps: string[] = [];
  let saved = 0;
  for (const [category, cut, typical] of cuts) {
    if (entities.amount != null && saved >= entities.amount) break;
    steps.push(`Cut ${category} by ${money.format(cut)} (from about ${money.format(typical)} to ${money.format(typical - cut)} per month)`);
    saved += cut;
  }
  if (small.length && (entities.amount == null || saved < entities.amount)) {
    steps.push(`Review ${small.length} subscriptions worth ${money.format(smallMonthly)}/month: ${small.slice(0, 4).map((item) => item.name).join(", ")}`);
    saved += smallMonthly;
  }
  if (!steps.length) return { text: "Your flexible spending is already low. The biggest lever left is your fixed costs (rent, contracts)." };
  return {
    text: entities.amount == null
      ? `You could free up about ${money.format(saved)} per month:`
      : saved >= entities.amount
        ? `Here is a plan to save ${money.format(entities.amount)} per month:`
        : `These steps save about ${money.format(saved)} per month — ${money.format(entities.amount - saved)} short of ${money.format(entities.amount)}, so fixed costs would need to change too:`,
    bullets: [...steps, "Open the Savings planner to keep fixed costs constant and optimize the rest."],
  };
}

function budget(context: AskContext, entities: Entities): Reply {
  const latest = monthsIn(context.rows).at(-1);
  if (!context.plan.budgets.length || !latest) {
    return { text: "You have not set category budgets yet. Open Plan → Budget and press “Use suggestions” to start from your typical spending." };
  }
  const progress = budgetProgress(context.rows, context.plan.budgets, latest, context.plan.rollover)
    .filter((item) => !entities.categories.length || entities.categories.includes(item.category))
    .sort((a, b) => b.ratio - a.ratio);
  const over = progress.filter((item) => item.status === "over");
  return {
    text: over.length ? `${over.length} budget${over.length === 1 ? " is" : "s are"} exceeded in ${monthName(latest)}.` : `All budgets are within their limits in ${monthName(latest)}.`,
    bullets: progress.map((item) => `${item.category}: ${money.format(item.spent)} of ${money.format(item.limit + item.carried)} (${pct(Math.min(item.ratio, 9.99))})`),
  };
}

function goals(context: AskContext): Reply {
  if (!context.plan.goals.length) return { text: "You have no savings goals yet. Add one in Plan → Goals or in the Savings planner." };
  const next = forecastNextMonth(context.rows, context.recurring);
  const statuses = goalStatuses(context.plan.goals, next?.net ?? 0, context.today);
  const labels = { done: "reached", "on-track": "on track", tight: "tight", "off-track": "off track" };
  return {
    text: `Based on an expected monthly surplus of ${money.format(next?.net ?? 0)}:`,
    bullets: statuses.map((item) => `${item.goal.name}: ${labels[item.health]} — needs ${money.format(item.requiredMonthly)}/month${item.monthsToReach != null && item.health !== "done" ? `, about ${Math.ceil(item.monthsToReach)} months at the current pace` : ""}`),
  };
}

function unusual(context: AskContext): Reply {
  const found = buildInsights(context.rows, context.recurring);
  if (!found.length) return { text: "Nothing unusual in the latest month. No duplicate charges, outliers, or price changes were found." };
  return {
    text: `I found ${found.length} thing${found.length === 1 ? "" : "s"} worth a look:`,
    bullets: found.slice(0, 6).map((item) => `${item.title} — ${item.detail}`),
    rows: found.flatMap((item) => item.rows).slice(0, 10),
  };
}

function balance(context: AskContext): Reply {
  const last = sortRows(context.rows).reverse().find((row) => row.balance != null);
  return last
    ? { text: `Your latest known balance is ${money.format(Number(last.balance))} (after ${displayName(last.description)} on ${dayLabel(last.date)}).` }
    : { text: "Your statements did not include balances, so I cannot tell the account balance." };
}

function count(context: AskContext, entities: Entities): Reply {
  const { scoped, label } = scope(context.rows, entities, !entities.merchant);
  return {
    text: `There ${scoped.length === 1 ? "is" : "are"} ${scoped.length} transaction${scoped.length === 1 ? "" : "s"}${subject(entities)} in ${label}.`,
    rows: sortRows(scoped).reverse().slice(0, 12),
  };
}

const help = (): Reply => ({ text: "I answer questions about your imported transactions — offline, on this device. Try:", bullets: exampleQuestions() });

const HANDLERS: Record<Intent, (context: AskContext, entities: Entities) => Reply> = {
  spend, income, net, top_categories: topCategories, top_merchants: topMerchants, largest, compare, subscriptions, forecast,
  afford, save_tips: saveTips, budget, goals, unusual, balance, count, help,
};

export function ask(question: string, context: AskContext, model: NBModel): Answer {
  if (!context.rows.length) {
    return {
      intent: "help", confidence: 1, entities: { categories: [], months: [] },
      text: "Import a statement (or load demo data on the Data tab) and I can answer questions about it.",
    };
  }
  const { intent, confidence, entities } = classify(question, context.rows, model);
  if (confidence < 0.3) {
    return { intent: "help", confidence, entities, uncertain: true, text: "I am not sure what you mean. I understand questions like:", bullets: exampleQuestions().slice(0, 5) };
  }
  return { intent, confidence, entities, ...HANDLERS[intent](context, entities) };
}
