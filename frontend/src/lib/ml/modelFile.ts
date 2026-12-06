import type { MerchantMemory } from "./classifier";
import { isNBModel, type NBModel } from "./naiveBayes";

/** Everything Ledgerly learned, as plain JSON (counts and words only — loading it never runs code). */
export interface LedgerlyModelFile {
  format: "ledgerly-model";
  version: 1;
  createdAt: string;
  categoryModel: NBModel;
  intentModel: NBModel;
  merchantMemory: MerchantMemory;
  stats: { categoryExamples: number; categories: string[]; merchants: number; intents: number };
}

export function createModelFile(categoryModel: NBModel, intentModel: NBModel, merchantMemory: MerchantMemory): LedgerlyModelFile {
  return {
    format: "ledgerly-model",
    version: 1,
    createdAt: new Date().toISOString(),
    categoryModel,
    intentModel,
    merchantMemory,
    stats: {
      categoryExamples: Math.round(categoryModel.documents),
      categories: categoryModel.classes,
      merchants: Object.keys(merchantMemory).length,
      intents: intentModel.classes.length,
    },
  };
}

export function parseModelFile(text: string): LedgerlyModelFile {
  let data: LedgerlyModelFile;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  if (data?.format !== "ledgerly-model" || data.version !== 1) throw new Error("This is not a Ledgerly model file.");
  if (!isNBModel(data.categoryModel) || !isNBModel(data.intentModel)) throw new Error("The model file is damaged.");
  const raw = data.merchantMemory && typeof data.merchantMemory === "object" ? data.merchantMemory : {};
  const merchantMemory = Object.fromEntries(Object.entries(raw).filter(([key, value]) => typeof key === "string" && typeof value === "string"));
  return { ...data, merchantMemory };
}
