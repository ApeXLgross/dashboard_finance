/**
 * Multinomial Naive Bayes with Laplace smoothing.
 * The model holds only counts and tokens, so it can be stored and shared as plain JSON.
 */
export interface NBModel {
  classes: string[];
  /** Weighted number of training documents per class. */
  classDocs: Record<string, number>;
  /** Weighted token counts per class. */
  tokenCounts: Record<string, Record<string, number>>;
  /** Weighted total token count per class. */
  totals: Record<string, number>;
  vocabulary: string[];
  documents: number;
}

export interface NBExample {
  label: string;
  tokens: string[];
  /** Training weight; 0 skips the example. Defaults to 1. */
  weight?: number;
}

export function emptyNB(): NBModel {
  return { classes: [], classDocs: {}, tokenCounts: {}, totals: {}, vocabulary: [], documents: 0 };
}

export function trainNB(examples: NBExample[]): NBModel {
  const model = emptyNB();
  const vocabulary = new Set<string>();
  for (const { label, tokens, weight = 1 } of examples) {
    if (!weight) continue;
    model.classDocs[label] = (model.classDocs[label] || 0) + weight;
    model.documents += weight;
    const counts = (model.tokenCounts[label] ||= {});
    for (const token of tokens) {
      counts[token] = (counts[token] || 0) + weight;
      model.totals[label] = (model.totals[label] || 0) + weight;
      vocabulary.add(token);
    }
  }
  model.classes = Object.keys(model.classDocs);
  model.vocabulary = [...vocabulary];
  return model;
}

/** Adds the counts of two models, e.g. a loaded model file and locally learned data. */
export function mergeNB(a: NBModel, b: NBModel): NBModel {
  const model = emptyNB();
  const vocabulary = new Set([...a.vocabulary, ...b.vocabulary]);
  for (const source of [a, b]) {
    model.documents += source.documents;
    for (const [label, count] of Object.entries(source.classDocs)) model.classDocs[label] = (model.classDocs[label] || 0) + count;
    for (const [label, count] of Object.entries(source.totals)) model.totals[label] = (model.totals[label] || 0) + count;
    for (const [label, counts] of Object.entries(source.tokenCounts)) {
      const target = (model.tokenCounts[label] ||= {});
      for (const [token, count] of Object.entries(counts)) target[token] = (target[token] || 0) + count;
    }
  }
  model.classes = Object.keys(model.classDocs);
  model.vocabulary = [...vocabulary];
  return model;
}

/** Class probabilities for the given tokens, most likely first. */
export function predictNB(model: NBModel, tokens: string[]): [string, number][] {
  if (!model.classes.length || !model.documents) return [];
  const vocabularySize = model.vocabulary.length + 1;
  const scores = model.classes.map((label): [string, number] => {
    let score = Math.log(model.classDocs[label] / model.documents);
    const counts = model.tokenCounts[label] || {};
    const total = model.totals[label] || 0;
    for (const token of tokens) score += Math.log(((counts[token] || 0) + 1) / (total + vocabularySize));
    return [label, score];
  });
  const best = Math.max(...scores.map(([, score]) => score));
  const exp = scores.map(([label, score]): [string, number] => [label, Math.exp(score - best)]);
  const sum = exp.reduce((total, [, value]) => total + value, 0);
  return exp.map(([label, value]): [string, number] => [label, value / sum]).sort((a, b) => b[1] - a[1]);
}

export function isNBModel(value: unknown): value is NBModel {
  const model = value as NBModel;
  return Boolean(
    model && Array.isArray(model.classes) && Array.isArray(model.vocabulary) && typeof model.documents === "number"
    && model.tokenCounts && model.classDocs && model.totals,
  );
}
