/**
 * Turns the text lines of a bank or card statement into transactions.
 *
 * Pure functions only (no pdf.js), so the logic is unit-tested with synthetic lines.
 * Supports European statements — German/Spanish "1.234,56", French "1 234,56", English "1,234.56",
 * month names in English, German, Spanish and French — and Japanese statements:
 * yen amounts without decimals, 令和/平成 era dates, YYYY年M月D日, half-width katakana, and passbooks
 * that put withdrawals (お支払金額) and deposits (お預り金額) in separate unsigned columns.
 */
import type { Transaction } from "../../types";
import { ruleCategory } from "../categorize";
import type { CurrencyCode } from "../format";

export interface PdfToken {
  text: string;
  /** Left and right edge in PDF units. */
  x0: number;
  x1: number;
}

export interface PdfLine {
  page: number;
  y: number;
  tokens: PdfToken[];
}

export type NumberStyle = "comma" | "dot" | "integer";
export type Language = "ja" | "latin";

export interface ParseOptions {
  sourceFile?: string;
  /** Used for dates without a year when the statement has no full date. */
  today?: Date;
}

export interface ParseResult {
  transactions: Transaction[];
  currency: CurrencyCode | null;
  language: Language;
  numberStyle: NumberStyle;
  /** True when amounts carry no sign and debit/credit was inferred from columns, balances or keywords. */
  unsigned: boolean;
  /** True for credit-card statements, where positive amounts are charges. */
  card: boolean;
  /** PDF pages on which transactions were found (summary and legal pages are skipped). */
  foundOnPages: number[];
  warnings: string[];
}

/** "8", "8–34" or "8–34, 36": where in the PDF the transactions were found. */
export function describePages(pages: number[]): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const ranges: string[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j += 1;
    ranges.push(i === j ? `${sorted[i]}` : `${sorted[i]}–${sorted[j]}`);
    i = j;
  }
  return ranges.join(", ");
}

// ---------------------------------------------------------------- text helpers

const CJK = /[぀-ヿ㐀-鿿]/;
const CJK_GLOBAL = /[぀-ヿ㐀-鿿]/g;

/** NFKC turns full-width digits/letters into ASCII and half-width katakana (ｶｰﾄﾞ) into カード. */
export function normalizeText(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[−‒–—―﹣]/g, "-")
    .replace(/ /g, " ");
}

const UMLAUT_FIXES: [string, string][] = [
  ["�berweisung", "Überweisung"], ["�bertrag", "Übertrag"], ["t�bing", "tübing"], ["m�nchen", "münchen"],
  ["geb�hr", "gebühr"], ["b�cker", "bäcker"], ["k�ln", "köln"], ["n�rnberg", "nürnberg"], ["stra�e", "straße"],
];

/** Some German bank PDFs embed fonts without a Unicode map for umlauts (U+FFFD). Same repair as the Python importer. */
export function repairUmlauts(text: string): string {
  if (!text.includes("�")) return text;
  let result = text;
  for (const [broken, fixed] of UMLAUT_FIXES) {
    result = result.replace(new RegExp(broken.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), (original) => {
      if (original === original.toUpperCase()) return fixed.toUpperCase();
      if (original[0] === original[0].toUpperCase() || fixed[0] === fixed[0].toUpperCase()) return fixed[0].toUpperCase() + fixed.slice(1);
      return fixed;
    });
  }
  return result.replace(/(?<![A-Za-zÄÖÜäöüß])�/g, "Ü").replace(/�/g, "ü");
}

const BIC_RE = /\b[A-Z]{6}[A-Z0-9]{2}XXX\b|\b[A-Z]{6}(?:[0-9][A-Z0-9]|[A-Z][0-9])(?:[A-Z0-9]{3})?\b/g;
const IBAN_RE = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g;
const TRAILING_CURRENCY_RE = /\s+(EUR|€|JPY|円|¥)\s*$/i;

export function cleanDescription(text: string, language: Language): string {
  let result = repairUmlauts(text).replace(IBAN_RE, "").replace(BIC_RE, "").replace(TRAILING_CURRENCY_RE, "");
  if (language === "ja") result = result.replace(/[¥円]/g, " ").replace(/^[*※・\s]+/, "");
  return result.split(/\s+/).filter(Boolean).join(" ").replace(/^[\s\-/]+|[\s\-/]+$/g, "");
}

// ---------------------------------------------------------------- dates

export interface DateHit {
  iso: string;
  start: number;
  end: number;
}

interface DateContext {
  language: Language;
  /** Year and month of the latest full date in the document, for dates without a year. */
  refYear: number;
  refMonth: number;
}

function makeDate(year: number, month: number, day: number): string | null {
  if (!(year >= 1990 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31)) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const ERA_BASE: Record<string, number> = { R: 2018, r: 2018, 令和: 2018, H: 1988, h: 1988, 平成: 1988 };

/** Two-digit years: Japanese statements usually mean the Reiwa year (R8 = 2026), otherwise 20xx. */
function expandYear(value: string, ctx: DateContext): number {
  const year = Number(value);
  if (value.length === 4) return year;
  if (ctx.language === "ja") return year <= ctx.refYear - 2018 + 1 ? 2018 + year : 2000 + year;
  return year <= 68 ? 2000 + year : 1900 + year;
}

const P_KANJI = /(令和|平成|[RH])?\s*(\d{1,4}|元)\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g;
const P_ERA = /(?<![A-Za-z0-9])([RHrh])\s?(\d{1,2})[./-](\d{1,2})[./-](\d{1,2})(?!\d)/g;
const P_YMD = /(?<![\d.,])(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?![\d,])/g;
const P_DMY = /(?<!\d)(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})(?!\d)/g;
const MONTH_NAMES: [RegExp, number][] = [
  [/^(jan|january|januar|janv|janvier|ene|enero)$/, 1], [/^(feb|february|februar|fév|fev|févr|fevr|février|fevrier|febrero)$/, 2],
  [/^(mar|march|märz|maerz|mars|marzo|mär)$/, 3], [/^(apr|april|avr|avril|abr|abril)$/, 4], [/^(may|mai|mayo)$/, 5],
  [/^(jun|june|juni|juin|junio)$/, 6], [/^(jul|july|juli|juil|juillet|julio)$/, 7], [/^(aug|august|août|aout|ago|agosto)$/, 8],
  [/^(sep|sept|september|septembre|septiembre|set)$/, 9], [/^(oct|october|oktober|okt|octobre|octubre)$/, 10],
  [/^(nov|november|novembre|noviembre)$/, 11], [/^(dec|december|dezember|dez|déc|dec|décembre|decembre|dic|diciembre)$/, 12],
];
const monthFromName = (word: string) => MONTH_NAMES.find(([pattern]) => pattern.test(word.toLowerCase()))?.[1] ?? null;
/** "15 Nov 2026", "15. November 2026", "15 de noviembre de 2026", "1er déc. 2026", "15-Nov-26". */
const P_TEXT_MONTH = /(?<![\dA-Za-zÀ-ÿ])(\d{1,2})(?:er|\.)?[\s-]*(?:de\s+)?([A-Za-zÀ-ÿ]{3,10})\.?(?:[\s-]*(?:de\s+)?(\d{4}|\d{2}))?(?![\dA-Za-zÀ-ÿ])/g;
/** Month first, as on US, Australian and Revolut statements: "Jul 1, 2026", "December 11th 2026". */
const P_MONTH_FIRST = /(?<![\dA-Za-zÀ-ÿ])([A-Za-zÀ-ÿ]{3,10})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?!\d)/g;
const P_MD_JA = /^\s*(\d{1,2})\s*(?:[/.-]|月\s*)(\d{1,2})(?:\s*日)?(?![\d/.,-])/;
const P_DM_LATIN = /^\s*(\d{1,2})(?:\.(\d{1,2})\.|\/(\d{1,2}))(?![\d/.,])/;

function collect(text: string, pattern: RegExp, convert: (m: RegExpExecArray) => string | null): DateHit[] {
  const hits: DateHit[] = [];
  pattern.lastIndex = 0;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const iso = convert(match);
    if (iso) hits.push({ iso, start: match.index, end: match.index + match[0].length });
  }
  return hits;
}

/** Every full date (with a year) in a line, in reading order. */
export function findDates(text: string, ctx: DateContext): DateHit[] {
  const ja = ctx.language === "ja";
  const dmy = collect(text, P_DMY, (m) => {
    const [a, b, c] = [Number(m[1]), Number(m[2]), m[3]];
    if (c.length === 3) return null;
    if (ja && c.length === 2) return makeDate(expandYear(m[1], ctx), b, Number(c)); // yy-mm-dd (passbook)
    const year = expandYear(c, ctx);
    if (ja) return a > 12 ? makeDate(year, b, a) : makeDate(year, a, b); // mm/dd/yyyy unless impossible
    return makeDate(year, b, a);
  });
  let hits = dmy;
  if (ja || !dmy.length) hits = [...hits, ...collect(text, P_YMD, (m) => makeDate(Number(m[1]), Number(m[2]), Number(m[3])))];
  if (!ja && !hits.length) {
    hits = collect(text, P_TEXT_MONTH, (m) => {
      const month = monthFromName(m[2]);
      return month && m[3] ? makeDate(expandYear(m[3], ctx), month, Number(m[1])) : null;
    });
  }
  if (!ja && !hits.length) {
    hits = collect(text, P_MONTH_FIRST, (m) => {
      const month = monthFromName(m[1]);
      return month ? makeDate(Number(m[3]), month, Number(m[2])) : null;
    });
  }
  if (ja) {
    hits = [
      ...hits,
      ...collect(text, P_ERA, (m) => makeDate(ERA_BASE[m[1]] + Number(m[2]), Number(m[3]), Number(m[4]))),
      ...collect(text, P_KANJI, (m) => {
        const yearValue = m[2] === "元" ? 1 : Number(m[2]);
        const year = m[1] ? ERA_BASE[m[1]] + yearValue : m[2].length === 4 ? yearValue : expandYear(m[2], ctx);
        return makeDate(year, Number(m[3]), Number(m[4]));
      }),
    ];
  }
  // Drop hits nested inside a longer hit (e.g. "26/11/15" inside an era date).
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  return hits.filter((hit, i) => !hits.some((other, j) => j !== i && other.start <= hit.start && other.end >= hit.end && (other.end - other.start) > (hit.end - hit.start)));
}

/** A date without a year at the start of the line ("11/15", "11月15日", "15.11."). */
export function findShortDate(text: string, ctx: DateContext): DateHit | null {
  let match: RegExpExecArray | null;
  let month: number | null;
  let day: number;
  if (ctx.language === "ja") {
    match = P_MD_JA.exec(text);
    if (!match) return null;
    [month, day] = [Number(match[1]), Number(match[2])];
  } else {
    match = P_DM_LATIN.exec(text);
    if (match) {
      [month, day] = [Number(match[2] || match[3]), Number(match[1])];
    } else {
      P_TEXT_MONTH.lastIndex = 0;
      match = P_TEXT_MONTH.exec(text);
      if (!match || match.index > 2 || match[3]) return null;
      [month, day] = [monthFromName(match[2]), Number(match[1])];
      if (!month) return null;
    }
  }
  const year = month > ctx.refMonth + 1 ? ctx.refYear - 1 : ctx.refYear;
  const iso = makeDate(year, month, day);
  return iso ? { iso, start: match.index, end: match.index + match[0].length } : null;
}

/**
 * French statements write 1 234,56 with a (narrow) space as thousands separator. PDF text then
 * arrives as two tokens; join them when they are close together and form one amount.
 */
export function joinSpacedThousands(tokens: PdfToken[]): PdfToken[] {
  const result: PdfToken[] = [];
  for (const token of tokens) {
    const previous = result.at(-1);
    if (previous && /^[-+]?\d{1,3}( \d{3})*$/.test(previous.text) && /^\d{3}([,.]\d{2})?-?$/.test(token.text)) {
      const digitWidth = (token.x1 - token.x0) / Math.max(token.text.length, 1);
      if (token.x0 - previous.x1 < digitWidth * 1.2) {
        previous.text = `${previous.text} ${token.text}`;
        previous.x1 = token.x1;
        continue;
      }
    }
    result.push({ ...token });
  }
  return result.map((token) => (/^[-+]?\d{1,3}( \d{3})+([,.]\d{2})?-?$/.test(token.text)
    ? { ...token, text: token.text.replace(/ /g, /\.\d{2}-?$/.test(token.text) ? "," : ".") }
    : token));
}

// ---------------------------------------------------------------- money

export interface Money {
  value: number;
  /** A minus sign, △/▲, trailing "-", parentheses, or an S (Soll) marker. */
  negative: boolean;
}

const MONEY_PATTERNS: Record<NumberStyle, RegExp> = {
  comma: /^(?:\d{1,3}(?:[.']\d{3})*,\d{2}|\d+,\d{2}|\d+\.\d{2})$/,
  dot: /^(?:\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})$/,
  integer: /^(?:\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\d+(?:\.\d{2})?)$/,
};

const CURRENCY_TOKEN = /^(EUR|€|JPY|円|¥|USD|\$|GBP|£|CHF|AUD|NZD|CAD|[A-Z]{1,3}\$)$/i;

export function parseMoney(raw: string, style: NumberStyle): Money | null {
  let text = raw.trim();
  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  text = text.replace(/^(EUR|JPY|USD|GBP|CHF|AUD|NZD|CAD)\s*/i, "").replace(/\s*(EUR|JPY|USD|GBP|CHF|AUD|NZD|CAD|円)$/i, "");
  if (/^[-△▲]/.test(text)) {
    negative = true;
    text = text.slice(1);
  } else if (text.startsWith("+")) {
    text = text.slice(1);
  }
  // "€12.00", "$12.00" and dollar prefixes such as "AU$12.00", "A$", "US$", "NZ$", "CA$".
  text = text.replace(/^(?:[A-Z]{1,3}\$|[¥€$£])\s*/, "");
  if (/^[-△▲]/.test(text)) {
    negative = true;
    text = text.slice(1);
  }
  if (text.endsWith("-")) {
    negative = true;
    text = text.slice(0, -1);
  }
  if (!MONEY_PATTERNS[style].test(text)) return null;
  let normalized: string;
  if (style === "comma") normalized = text.includes(",") ? text.replace(/[.']/g, "").replace(",", ".") : text;
  else normalized = text.replace(/,/g, "");
  const value = Number(normalized);
  return Number.isFinite(value) ? { value, negative } : null;
}

// ---------------------------------------------------------------- document analysis

export function detectLanguage(lines: string[]): Language {
  const text = lines.join("");
  const cjk = (text.match(CJK_GLOBAL) || []).length;
  const latin = (text.match(/[A-Za-zÄÖÜäöüß]/g) || []).length;
  const yen = /[¥円]/.test(text);
  return (cjk >= 8 && cjk >= latin * 0.15) || (cjk >= 4 && yen) ? "ja" : "latin";
}

export function detectCurrency(text: string, language: Language): CurrencyCode | null {
  const counts: [CurrencyCode, number][] = [
    ["JPY", (text.match(/円|¥|JPY/g) || []).length],
    ["EUR", (text.match(/€|\bEUR\b/g) || []).length],
    ["AUD", (text.match(/\bAU?\$|\bAUD\b/g) || []).length],
    ["NZD", (text.match(/\bNZ\$|\bNZD\b/g) || []).length],
    ["CAD", (text.match(/\bCA?\$|\bCAD\b/g) || []).length],
    ["USD", (text.match(/(?<![A-Z])\$|\bUS\$|\bUSD\b/g) || []).length],
    ["GBP", (text.match(/£|\bGBP\b/g) || []).length],
    ["CHF", (text.match(/\bCHF\b/g) || []).length],
  ];
  counts.sort((a, b) => b[1] - a[1]);
  if (counts[0][1] > 0) return counts[0][0];
  return language === "ja" ? "JPY" : null;
}

export function detectNumberStyle(tokens: string[], language: Language): NumberStyle {
  let comma = 0;
  let dot = 0;
  let integer = 0;
  for (const raw of tokens) {
    const token = raw.replace(/^[-+△▲(¥€$£]+|[-)円]+$/g, "");
    if (/^\d{1,3}(\.\d{3})*,\d{2}$/.test(token)) comma += 1;
    else if (/^\d{1,3}(,\d{3})*\.\d{2}$/.test(token)) dot += 1;
    else if (/^\d{1,3}(,\d{3})+$/.test(token)) integer += 1;
  }
  if (comma > dot && comma >= integer) return "comma";
  if (dot > 0 && dot >= integer) return "dot";
  if (integer > 0 || language === "ja") return "integer";
  return "comma";
}

// ---------------------------------------------------------------- columns

const WITHDRAWAL_WORDS = ["お支払金額", "お引出金額", "お引出し", "お引出", "支払金額", "引出金額", "出金金額", "払戻金額", "お支払", "出金", "引出", "支払",
  "withdrawals", "withdrawal", "debits", "debit", "paidout", "soll", "belastung", "ausgang",
  "cargos", "cargo", "adeudos", "débits", "débit", "sorties", "dépenses"];
const DEPOSIT_WORDS = ["お預り金額", "お預入金額", "預入金額", "入金金額", "お預り", "お預入", "預入", "入金",
  "deposits", "deposit", "credits", "credit", "paidin", "haben", "eingang",
  "abonos", "abono", "ingresos", "crédits", "crédit", "entrées", "recettes"];
const BALANCE_WORDS = ["差引残高", "残高", "kontostand", "saldo", "solde", "balance"];

export interface Columns {
  withdrawal: number;
  deposit: number;
  balance: number | null;
}

/** Locates the debit/credit/balance column headings and returns their horizontal centers. */
export function detectColumns(tokens: PdfToken[]): Columns | null {
  const compact: string[] = [];
  const owner: number[] = [];
  const starts = new Set<number>();
  const ends = new Set<number>();
  tokens.forEach((token, index) => {
    const chars = [...normalizeText(token.text).toLowerCase().replace(/\s+/g, "")];
    if (!chars.length) return;
    starts.add(compact.length);
    for (const char of chars) {
      compact.push(char);
      owner.push(index);
    }
    ends.add(compact.length);
  });
  const text = compact.join("");
  const taken = new Set<number>();
  const locate = (words: string[]): number | null => {
    for (const word of words) {
      let from = 0;
      for (let at = text.indexOf(word, from); at >= 0; at = text.indexOf(word, from)) {
        from = at + 1;
        // Latin words must be whole tokens ("abono", not the "abonos" in "Abono Saldo").
        if (!CJK.test(word) && (!starts.has(at) || !ends.has(at + word.length))) continue;
        let overlaps = false;
        for (let i = at; i < at + word.length; i += 1) if (taken.has(i)) overlaps = true;
        if (overlaps) continue;
        const span = owner.slice(at, at + word.length);
        for (let i = at; i < at + word.length; i += 1) taken.add(i);
        const first = tokens[span[0]];
        const last = tokens[span[span.length - 1]];
        return (first.x0 + last.x1) / 2;
      }
    }
    return null;
  };
  // Longest, most specific words first; deposit words checked before the shorter withdrawal ones overlap.
  const withdrawal = locate(WITHDRAWAL_WORDS);
  const deposit = locate(DEPOSIT_WORDS);
  if (withdrawal == null || deposit == null || Math.abs(withdrawal - deposit) < 20) return null;
  return { withdrawal, deposit, balance: locate(BALANCE_WORDS) };
}

function assignColumn(x: number, columns: Columns): "withdrawal" | "deposit" | "balance" | null {
  const centers = [["withdrawal", columns.withdrawal], ["deposit", columns.deposit], ...(columns.balance != null ? [["balance", columns.balance]] : [])] as [string, number][];
  const sorted = centers.map(([, center]) => center).sort((a, b) => a - b);
  const minGap = Math.min(...sorted.slice(1).map((center, i) => center - sorted[i]));
  const [name, center] = centers.reduce((best, item) => (Math.abs(item[1] - x) < Math.abs(best[1] - x) ? item : best));
  return Math.abs(center - x) <= Math.max(40, minGap * 0.9) ? (name as "withdrawal" | "deposit" | "balance") : null;
}

// ---------------------------------------------------------------- statement parsing

const SUMMARY_JA = /繰越|前回残高|今回残高|前月残高|合計|小計|残高計|お取引はありません|ご請求金額|お支払合計/;
const SUMMARY_LATIN = /^(alter|neuer) kontostand|kontostand (am|vom)|anfangssaldo|endsaldo|opening balance|closing balance|balance (brought|carried) forward|previous balance|new balance|^saldo (anterior|inicial|final|a fecha)|^total (de )?(movimientos|cargos|abonos)|^(ancien|nouveau) solde|^solde (précédent|precedent|initial|final|au|créditeur au|débiteur au)|^total des (opérations|operations|mouvements)/i;
const OPENING = /繰越|前回残高|前月残高|前月繰越|alter kontostand|anfangssaldo|opening balance|brought forward|previous balance|saldo anterior|saldo inicial|ancien solde|solde (précédent|precedent|initial)/i;
/** Card statements list charges as positive numbers and refunds as negative ones. */
const CARD_HINT = /ご利用明細|ご利用金額|ご請求金額|カードご利用|利用明細書|credit card statement|card statement|kreditkartenabrechnung|kreditkarte abrechnung|relevé de (votre )?carte|releve de carte|extracto de (la )?tarjeta|liquidación de tarjeta/i;
const INCOME_HINT = /キユウヨ|キュウヨ|シヨウヨ|ショウヨ|リソク|給与|給料|賞与|ボーナス|利息|入金|預入|お預り|返金|還付|配当|年金|払戻|キャッシュバック|salary|payroll|interest|refund|deposit|cashback|gehalt|lohn|gutschrift|erstattung|nómina|nomina|abono|ingreso|transferencia recibida|devolución|devolucion|intereses|salaire|virement reçu|vir recu|remboursement|intérêts|interets/i;

interface RawRow {
  date: string;
  description: string;
  money: (Money & { x: number; empty?: boolean })[];
  columns: Columns | null;
  index: number;
  page: number;
}

function lineText(line: PdfLine) {
  return line.tokens.map((token) => token.text).join(" ").replace(/\s+/g, " ").trim();
}

const isDateToken = (text: string, ctx: DateContext) => {
  const hits = findDates(text, ctx);
  return hits.length === 1 && hits[0].start === 0 && hits[0].end === text.length;
};

export function parseStatement(rawLines: PdfLine[], options: ParseOptions = {}): ParseResult {
  const lines = rawLines.map((line) => ({
    ...line,
    tokens: joinSpacedThousands(line.tokens.map((token) => ({ ...token, text: normalizeText(token.text).trim() })).filter((token) => token.text)),
  }));
  const texts = lines.map(lineText);
  const language = detectLanguage(texts);
  const currency = detectCurrency(texts.join("\n"), language);
  const numberStyle = detectNumberStyle(lines.flatMap((line) => line.tokens.map((token) => token.text)), language);
  const warnings: string[] = [];

  // Reference month for dates without a year: the latest full date in the document.
  const today = options.today ?? new Date();
  const baseCtx: DateContext = { language, refYear: today.getFullYear(), refMonth: today.getMonth() + 1 };
  const allFull = texts.flatMap((text) => findDates(text, baseCtx)).map((hit) => hit.iso).sort();
  const latest = allFull.at(-1);
  const ctx: DateContext = latest ? { language, refYear: Number(latest.slice(0, 4)), refMonth: Number(latest.slice(5, 7)) } : baseCtx;

  const rows: RawRow[] = [];
  let columns: Columns | null = null;
  let opening: number | null = null;
  /** Left edge of a "Category" column (e.g. Revolut), whose words are not part of the description. */
  let categoryX: number | null = null;
  // Rows end in up to six numbers (Revolut: money in/out, balance, tax, other taxes, fees).
  // Yen statements stay at four, because a number in the description would also read as an amount.
  const maxAmounts = numberStyle === "integer" ? 4 : 6;

  lines.forEach((line, index) => {
    const text = texts[index];
    if (!text) return;
    const fullDates = findDates(text, ctx);
    const short = fullDates.length ? null : findShortDate(text, ctx);
    const firstDate = fullDates[0] || short;

    if (!firstDate) {
      const found = detectColumns(line.tokens);
      if (found) columns = found;
      const words = line.tokens.map((token) => token.text.toLowerCase());
      if (words.includes("description")) {
        const category = line.tokens.find((token) => token.text.toLowerCase() === "category");
        categoryX = category ? category.x0 : null;
      }
      return;
    }
    // A date far into the line (e.g. "Kontostand am 31.10.") is not a booking date.
    if (language === "ja" && firstDate.start > 12) return;

    // Walk from the end: amounts, currency tokens, S/H markers and value dates.
    const money: RawRow["money"] = [];
    let cut = line.tokens.length;
    let pendingNegative = false;
    for (let i = line.tokens.length - 1; i >= 0 && money.length < maxAmounts; i -= 1) {
      const token = line.tokens[i];
      const value = token.text.trim();
      if (CURRENCY_TOKEN.test(value) || /^[*※]$/.test(value)) { cut = i; continue; }
      if (/^[SH]$/.test(value) && language === "latin") { pendingNegative = value === "S"; cut = i; continue; }
      if (i > 0 && isDateToken(value, ctx) && money.length === 0) { cut = i; continue; }
      if (/^[-–]$/.test(value) && money.length) {
        const next = line.tokens[i + 1];
        if (next && next.x0 - token.x1 < Math.max(4, (token.x1 - token.x0) * 2) && !money[0].negative) {
          money[0].negative = true; // "- 25.00": a minus sign printed as its own piece of text
        } else {
          // A dash alone in the amount column (Revolut): the amount is not printed, but the balance
          // after it is — the amount is worked out from the balance change in reconcileBalances().
          money.unshift({ value: 0, negative: false, empty: true, x: (token.x0 + token.x1) / 2 });
        }
        cut = i;
        continue;
      }
      const parsed = parseMoney(value, numberStyle);
      if (!parsed) break;
      money.unshift({ ...parsed, negative: parsed.negative || pendingNegative, x: (token.x0 + token.x1) / 2 });
      pendingNegative = false;
      cut = i;
    }
    let descriptionText = line.tokens.slice(0, cut)
      .filter((token, i) => i === 0 || categoryX == null || token.x0 < categoryX - 4)
      .map((token) => token.text).join(" ");

    // Fallback (European statements): amounts anywhere after the date, like the original Python importer.
    if (!money.length && numberStyle !== "integer") {
      for (const token of line.tokens) {
        if (isDateToken(token.text, ctx)) continue;
        const parsed = parseMoney(token.text, numberStyle);
        if (parsed) money.push({ ...parsed, x: (token.x0 + token.x1) / 2 });
      }
    }
    if (!money.length) return;

    // Remove dates and, for European formats, any remaining amounts from the description.
    for (const hit of [...findDates(descriptionText, ctx)].reverse()) descriptionText = `${descriptionText.slice(0, hit.start)} ${descriptionText.slice(hit.end)}`;
    if (short) descriptionText = descriptionText.replace(language === "ja" ? P_MD_JA : P_DM_LATIN, " ").replace(language === "ja" ? /^$/ : /^\s*\d{1,2}(?:er|\.)?\s*[A-Za-zÀ-ÿ]{3,10}\.?/, " ");
    if (numberStyle !== "integer") {
      descriptionText = descriptionText.split(/\s+/).filter((word) => !parseMoney(word, numberStyle)).join(" ");
    }
    const description = cleanDescription(descriptionText, language);

    const isSummary = (language === "ja" ? SUMMARY_JA : SUMMARY_LATIN).test(description);
    if (isSummary) {
      if (OPENING.test(description)) opening = money.at(-1)!.negative ? -money.at(-1)!.value : money.at(-1)!.value;
      return;
    }
    if (description.length < 2) return;
    rows.push({ date: firstDate.iso, description, money, columns, index, page: line.page });
  });

  // Card statements: charges are positive, refunds negative — the opposite of an account statement.
  const noBalances = rows.every((row) => row.money.length < 2 && !row.columns);
  const positiveShare = rows.length ? rows.filter((row) => !row.money[0].negative).length / rows.length : 0;
  const card = !rows.some((row) => row.columns) && (CARD_HINT.test(texts.join(" ")) || (language === "ja" && noBalances && positiveShare >= 0.7));
  // Account statements without any minus sign (common in Japan) list debits and credits as positive numbers.
  const unsigned = !card && !rows.some((row) => row.money.some((item) => item.negative)) && (language === "ja" || rows.some((row) => row.columns));

  // Statements listed newest first are reversed so balances can be checked in booking order.
  const dates = rows.map((row) => row.date);
  const descending = dates.filter((date, i) => i && date < dates[i - 1]).length > dates.filter((date, i) => i && date > dates[i - 1]).length;
  if (descending) rows.reverse();

  const seen = new Set<string>();
  let lastFingerprint = "";
  const transactions: (Transaction & { _candidates: number[]; _fromBalance?: boolean })[] = [];
  for (const row of rows) {
    const signed = row.money.map((item) => (item.negative ? -item.value : item.value));
    let amount: number | null = null;
    let balance: number | null = null;
    let decided = false;

    if (row.columns) {
      let withdrawal = 0;
      let deposit = 0;
      let used = false;
      let columnBalance: number | null = null;
      for (let i = 0; i < row.money.length; i += 1) {
        const column = assignColumn(row.money[i].x, row.columns);
        if (column === "withdrawal") { withdrawal += row.money[i].value; used = true; }
        else if (column === "deposit") { deposit += row.money[i].value; used = true; }
        else if (column === "balance") columnBalance = signed[i];
      }
      if (used) {
        amount = deposit - withdrawal;
        balance = columnBalance;
        decided = true;
      }
    }
    if (amount == null && card) {
      amount = -signed[0];
      decided = true;
    }
    if (amount == null) {
      amount = signed[0];
      if (signed.length > 1) balance = numberStyle === "integer" ? signed[signed.length - 1] : signed[1];
      if (unsigned && !row.money[0].negative) {
        amount = INCOME_HINT.test(row.description) ? Math.abs(amount) : -Math.abs(amount);
      } else {
        decided = true;
      }
    }

    const fingerprint = `${row.date}|${row.description.toLowerCase()}|${amount}|${balance}`;
    const repeated = seen.has(fingerprint);
    // With a balance, an identical line right after the original is the same booking printed twice
    // (e.g. at a page break). Further apart it is a real second booking that happens to end on the
    // same balance (spend 1, top up 1, spend 1 again).
    if (repeated && balance != null && fingerprint === lastFingerprint) continue;
    seen.add(fingerprint);
    lastFingerprint = fingerprint;
    // Without a balance it may be a genuine second payment — keep it, but ask the user.
    if (repeated && balance == null) decided = false;
    transactions.push({
      date: row.date,
      description: row.description,
      amount,
      balance,
      category: ruleCategory(row.description, amount),
      ...(options.sourceFile ? { sourceFile: options.sourceFile } : {}),
      ...(!decided ? { needsReview: true } : {}),
      _candidates: signed.map(Math.abs),
      ...(row.money[0].empty ? { _fromBalance: true } : {}),
    });
  }

  reconcileBalances(transactions, opening);
  // A dash row whose balance did not change moved no money (e.g. a declined payment).
  const result = transactions
    .filter((row) => !(row._fromBalance && row.amount === 0))
    .map(({ _candidates, _fromBalance, ...row }) => row);
  if (card) warnings.push("Read as a card statement: charges are expenses and refunds are income.");
  if (unsigned) warnings.push("Amounts in this statement have no +/− sign. Debits and credits were worked out from columns and balances — rows marked Review need a quick check.");
  if (!result.length) warnings.push("No transactions were recognized in this PDF.");
  return {
    transactions: result.sort((a, b) => a.date.localeCompare(b.date) || a.description.toLowerCase().localeCompare(b.description.toLowerCase())),
    currency, language, numberStyle, unsigned, card, warnings,
    foundOnPages: [...new Set(rows.map((row) => row.page))].sort((a, b) => a - b),
  };
}

/**
 * Checks previous balance + amount = balance in booking order. When the difference matches one of
 * the numbers on the line, it becomes the amount (fixing a missing or wrong sign); rows that still
 * do not add up are marked for review.
 */
export function reconcileBalances(rows: (Transaction & { _candidates?: number[]; _fromBalance?: boolean })[], opening: number | null = null) {
  let previous: number | null = opening;
  for (const row of rows) {
    const balance = row.balance;
    if (previous != null && balance != null) {
      const difference = Math.round((balance - previous) * 100) / 100;
      if (row._fromBalance) {
        // The amount was not printed: the balance change is the amount.
        row.amount = difference;
        row.category = ruleCategory(row.description, difference);
        delete row.needsReview;
      } else if (Math.abs(difference - row.amount) > 0.01) {
        if ((row._candidates || [Math.abs(row.amount)]).some((value) => Math.abs(value - Math.abs(difference)) <= 0.01)) {
          row.amount = difference;
          row.category = ruleCategory(row.description, difference);
          delete row.needsReview;
        } else {
          row.needsReview = true;
        }
      } else {
        delete row.needsReview;
      }
    }
    if (balance != null) previous = balance;
  }
  return rows;
}

export const hasJapanese = (text: string) => CJK.test(text);
