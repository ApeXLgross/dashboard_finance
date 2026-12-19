/**
 * Money and date formatting.
 *
 * The ledger has one currency (Settings.currency). `setCurrency` is called by the app whenever the
 * setting changes, so every `money.format` call — in components and in library code — agrees.
 */

export const CURRENCIES = ["EUR", "JPY", "USD", "GBP", "CHF", "AUD", "NZD", "CAD"] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];
const LOCALES: Partial<Record<CurrencyCode, string>> = { EUR: "en-DE", JPY: "en-JP", AUD: "en-AU", NZD: "en-NZ", CAD: "en-CA" };

let currency: CurrencyCode = "EUR";
const formatters = new Map<string, Intl.NumberFormat>();

function formatter(short: boolean): Intl.NumberFormat {
  const key = `${currency}|${short}`;
  let result = formatters.get(key);
  if (!result) {
    // en-DE keeps the original euro look ("€1,234.56"); other currencies use their usual symbol.
    const locale = LOCALES[currency] ?? "en-US";
    result = new Intl.NumberFormat(locale, { style: "currency", currency, ...(short ? { maximumFractionDigits: 0 } : {}) });
    formatters.set(key, result);
  }
  return result;
}

export const isCurrency = (value: unknown): value is CurrencyCode => CURRENCIES.includes(value as CurrencyCode);

export function setCurrency(code: string | undefined) {
  currency = isCurrency(code) ? code : "EUR";
}

export const getCurrency = () => currency;

/** Formats an amount in the ledger currency, e.g. "€1,234.56" or "¥123,456". */
export const money = { format: (value: number) => formatter(false).format(value) };
/** Same without decimals, for axes and compact labels. */
export const moneyShort = { format: (value: number) => formatter(true).format(value) };

export const currencySymbol = () =>
  formatter(true).formatToParts(0).find((part) => part.type === "currency")?.value || currency;

/** Decimal places used by the currency (0 for yen). */
export const currencyDecimals = () => formatter(false).resolvedOptions().maximumFractionDigits ?? 2;

/**
 * Rough size of one euro in the ledger currency. Thresholds such as "ignore anomalies under 20"
 * are written for euros; multiplying by this keeps them meaningful for yen.
 */
export const currencyScale = () => (currency === "JPY" ? 100 : 1);

/** Rounds to a whole currency step: €5 for euros, ¥500 for yen. */
export const roundStep = (base = 5) => base * currencyScale();

export const monthName = (month: string) =>
  new Date(`${month}-01T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

export const monthShort = (month: string) =>
  new Date(`${month}-01T12:00:00`).toLocaleDateString("en-US", { month: "short" });

export const dayLabel = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { day: "numeric", month: "short" });

export const fullDate = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });

export const percent = (value: number) => `${Math.round(value * 100)}%`;

/** Today's date as YYYY-MM-DD in local time. */
export const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
