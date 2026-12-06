import type { CategorySource, Transaction } from "../../types";
import { merchantKey, ruleCategory } from "../categorize";
import { currencyScale } from "../format";
import { mergeNB, predictNB, trainNB, type NBModel } from "./naiveBayes";

/** Merchant key → category the user chose. Always wins over the model. */
export type MerchantMemory = Record<string, string>;

export interface Suggestion {
  category: string;
  source: CategorySource;
  confidence: number;
}

/** Suggestions below this confidence are flagged for review. */
export const REVIEW_THRESHOLD = 0.6;

function amountBucket(amount: number): string {
  const value = Math.abs(amount) / currencyScale();
  return value < 10 ? "amt:xs" : value < 30 ? "amt:s" : value < 100 ? "amt:m" : value < 400 ? "amt:l" : "amt:xl";
}

const CJK_RUN = /[぀-ヿ㐀-鿿]+/g;

/**
 * Features of a description: words and word pairs (Latin script), character bigrams for Japanese
 * (which has no spaces between words), an amount-size bucket, and the sign.
 */
export function features(description: string, amount: number): string[] {
  const words = description
    .toLowerCase()
    .replace(/[0-9]+/g, " ")
    .replace(/[^a-zäöüß&\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 1);
  const pairs = words.slice(1).map((word, i) => `${words[i]}_${word}`);
  const cjk: string[] = [];
  for (const run of description.normalize("NFKC").match(CJK_RUN) || []) {
    if (run.length <= 6) cjk.push(`jp:${run}`);
    for (let i = 0; i < run.length - 1; i += 1) cjk.push(`jp2:${run.slice(i, i + 2)}`);
  }
  return [...words, ...pairs, ...cjk, amountBucket(amount), amount < 0 ? "sign:neg" : "sign:pos"];
}

/** Rows the user corrected count three times; income, transfers and uncategorized rows are not learned from. */
function weightOf(row: Transaction): number {
  if (!row.category || row.category === "Uncategorized" || row.category === "Income" || row.amount >= 0 || row.type === "transfer") return 0;
  return row.categorySource === "user" || row.categorySource === "memory" ? 3 : 1;
}

export function train(rows: Transaction[], imported?: NBModel | null): NBModel {
  const local = trainNB(rows.map((row) => ({ label: String(row.category), tokens: features(row.description, row.amount), weight: weightOf(row) })));
  return imported ? mergeNB(local, imported) : local;
}

export function predict(model: NBModel, description: string, amount: number): [string, number][] {
  return model.classes.length < 2 || model.documents < 4 ? [] : predictNB(model, features(description, amount));
}

/** Merchant memory → learned model (if confident) → keyword rules → Uncategorized (no weak guesses). */
export function suggest(row: Transaction, model: NBModel, memory: MerchantMemory): Suggestion {
  if (row.amount > 0) return { category: "Income", source: "rule", confidence: 1 };
  const remembered = memory[merchantKey(row.description)];
  if (remembered) return { category: remembered, source: "memory", confidence: 0.99 };
  const [best] = predict(model, row.description, row.amount);
  if (best && best[1] >= REVIEW_THRESHOLD) return { category: best[0], source: "learned", confidence: best[1] };
  const rule = ruleCategory(row.description, row.amount);
  if (rule !== "Uncategorized") return { category: rule, source: "rule", confidence: 0.7 };
  // A guess below the threshold (e.g. 32%) is wrong too often to show as the category.
  return { category: "Uncategorized", source: "rule", confidence: best ? best[1] : 0 };
}

export function categorizeRows<T extends Transaction>(rows: T[], model: NBModel, memory: MerchantMemory): T[] {
  return rows.map((row) => {
    const result = suggest(row, model, memory);
    return {
      ...row,
      category: result.category,
      categorySource: result.source,
      confidence: Number(result.confidence.toFixed(2)),
      // Only real problems found by the statement reader are flagged (balance check failed, +/− sign
      // guessed, possible duplicate). A missing category is not an error and is not flagged.
      ...(row.needsReview ? { needsReview: true } : { needsReview: undefined }),
    };
  });
}
