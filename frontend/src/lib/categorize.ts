import type { Settings, Transaction, TransactionType } from "../types";

/**
 * Keyword rules. Shared by import suggestions, budgets and the classifier fallback.
 * Covers German, English, Spanish, French and Japanese merchants and booking texts.
 * Japanese has no word boundaries, so those keywords are plain substrings.
 */
const RULES: [RegExp, string][] = [
  [/aldi|aktiv markt|rewe|edeka|lidl|penny|netto|kaufland|\bdm\b|rossmann|supermarkt|grocery|groceries|mercadona|carrefour|alcampo|eroski|consum|ahorramas|hipercor|supermercado|auchan|leclerc|intermarch|monoprix|franprix|super u\b|picard|biocoop|セブン.?イレブン|ファミリーマート|ファミマ|ローソン|ミニストップ|デイリーヤマザキ|イオン|西友|イトーヨーカドー|まいばすけっと|業務スーパー|スーパー|成城石井|マルエツ|ヤオコー|オーケー/, "Groceries"],
  [/regionalverkehr|deutsche bahn|\bdb\b|\brab\b|bvg|\bbus\b|\bbahn\b|train|ticket|tankstelle|aral|shell|uber(?! eats)|bolt|tier|flixbus|renfe|cabify|blablacar|repsol|cepsa|gasolinera|peaje|autopista|sncf|ratp|navigo|totalenergies|péage|\bjr\b|旅客鉄道|東京メトロ|都営|suica|スイカ|pasmo|パスモ|icoca|鉄道|電鉄|バス(?!ケ)|タクシー|eneos|エネオス|出光|駐車|高速道路/, "Transport"],
  [/\baok\b|\btk\b|krankenkasse|apotheke|arzt|doctor|health|pharmacy|zahnarzt|farmacia|médico|medico|clínica|clinica|dentista|sanitas|adeslas|pharmacie|médecin|medecin|dentiste|mutuelle|\bcpam\b|病院|医院|クリニック|薬局|調剤|ドラッグ|マツモトキヨシ|ウエルシア|スギ薬局|ツルハ|歯科/, "Health"],
  [/studierendenwerk|studentenwerk|miete|\brent\b|wohnung|landlord|hausverwaltung|housing|alquiler|hipoteca|comunidad de propietarios|loyer|syndic|家賃|管理費|共益費|賃料|不動産|ヤチン|カンリヒ/, "Housing"],
  [/drillisch|telekom|vodafone|\bo2\b|telefon|mobilfunk|mobile|internet|versicherung|insurance|stadtwerke|strom|rundfunk|gez|\bsim\b|movistar|orange|jazztel|\bdigi\b|iberdrola|endesa|naturgy|seguro|impuesto|\bsfr\b|bouygues|free mobile|\bedf\b|engie|assurance|impôt|impot|電気|電力|ガス(?!ト)|水道|\bnhk\b|\bntt\b|ドコモ|docomo|ソフトバンク|softbank|kddi|楽天モバイル|ワイモバイル|保険|生命|損保|共済|住民税|携帯|デンキ|スイドウ|ケイタイ|ホケン|ドコモ|ソフトバンク/, "Bills"],
  [/restaurant|cafe|café|mensa|lieferando|uber eats|wolt|mcdonald|burger|pizza|bäckerei|baeckerei|starbucks|dining|cafetería|cafeteria|glovo|deliveroo|just eat|telepizza|boulangerie|brasserie|bistro|\bmcdo\b|マクドナルド|スターバックス|すき家|吉野家|松屋|ガスト|サイゼリヤ|王将|ドトール|タリーズ|コメダ|ケンタッキー|モスバーガー|食堂|レストラン|居酒屋|カフェ|出前館|ウーバーイーツ/, "Dining"],
  [/netflix|spotify|disney|prime video|youtube|steam|playstation|kino|cinema|theater|entertainment|\bcine\b|cinéma|映画|シネマ|カラオケ|任天堂|nintendo|ゲーム/, "Entertainment"],
  [/amazon|zalando|ikea|media markt|mediamarkt|saturn|h&m|primark|decathlon|otto|ebay|shopping|el corte ingl|\bzara\b|\bmango\b|\bfnac\b|leroy merlin|darty|cdiscount|aliexpress|shein|vinted|wallapop|アマゾン|楽天|ユニクロ|uniqlo|ニトリ|無印|ヨドバシ|ビックカメラ|ダイソー|メルカリ|zozo/, "Shopping"],
  // Last: plain bank transfers to people (rent and bills are caught by the rules above). They have no
  // merchant to recognise, so they are filed as Other instead of a weak guess.
  [/überweisung|ueberweisung|dauerauftrag|umbuchung|echtzeit-?überweisung|transferencia|traspaso|bizum|virement|prélèvement|prelevement|bank transfer|transfer to|faster payment|standing order|振込|振替|フリコミ|フリカエ/, "Other"],
];

export function ruleCategory(description: string, amount: number): string {
  if (amount > 0) return "Income";
  const text = description.normalize("NFKC").toLowerCase();
  for (const [pattern, category] of RULES) if (pattern.test(text)) return category;
  return "Uncategorized";
}

export function isOwnAccount(description: string, settings: Settings): boolean {
  const text = description.toLowerCase();
  return settings.ownAccounts.some((name) => name.trim() && text.includes(name.trim().toLowerCase()));
}

/** Explicit type wins; otherwise own-account matches are transfers, then the amount sign decides. */
export function transactionType(row: Transaction, settings: Settings): TransactionType {
  if (row.type) return row.type;
  if (isOwnAccount(row.description, settings)) return "transfer";
  return row.amount >= 0 ? "income" : "expense";
}

/** Letters kept in merchant keys: Latin with German/French/Spanish accents, kana and kanji. */
const NOT_KEY_CHAR = /[^a-zäöüßàâæçéèêëîïôœùûÿñáíóú&\s぀-ヿ㐀-鿿]/g;

/**
 * Normalizes a bank description to a stable merchant key:
 * lower-case, strips IBANs, long reference numbers, dates, and punctuation, keeps the first 3 words.
 */
export function merchantKey(description: string): string {
  return description
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\b[a-z]{2}\d{2}[a-z0-9]{10,30}\b/g, " ")
    .replace(/\d{1,2}[./-]\d{1,2}([./-]\d{2,4})?/g, " ")
    .replace(/[0-9]+/g, " ")
    .replace(NOT_KEY_CHAR, " ")
    .split(/\s+/)
    .filter((word) => (word.length > 1 || /[㐀-鿿]/.test(word)) && !STOP_WORDS.has(word))
    .slice(0, 3)
    .join(" ")
    .trim();
}

const BOOKING_PREFIX = /^(sepa[- ])?(lastschrift|überweisung|ueberweisung|gutschrift|kartenzahlung|dauerauftrag|zahlung|basislastschrift|echtzeit-?überweisung)\b\s*(\(echtzeit\))?\s*/i;
const BOOKING_PREFIX_ES_FR = /^(compra (con )?tarjeta( en)?|pago (con )?tarjeta( en)?|compra en|transferencia( recibida| emitida| inmediata)?( de| a)?|recibo|adeudo( sepa)?|bizum( de| a)?|paiement( par)? carte( cb)?|carte( cb)?|cb|prlv( sepa)?|prélèvement( sepa)?|prelevement( sepa)?|vir( sepa)?( inst)?( recu| reçu| emis| émis)?( de)?|virement( sepa)?( recu| reçu| emis| émis)?( de)?|retrait dab)\b\s*/i;
const BOOKING_PREFIX_JA = /^(vデビット|デビット|カード|口座振替|振替|振込|自動引落|引落)[\s・:：]*/i;

/**
 * Human-friendly name for lists and charts: drops the booking type ("Lastschrift", "Compra tarjeta",
 * "PRLV SEPA", "カード") and long reference numbers. The full original description is kept for the detail view.
 */
export function displayName(description: string): string {
  const cleaned = description
    .replace(BOOKING_PREFIX, "")
    .replace(BOOKING_PREFIX_ES_FR, "")
    .replace(BOOKING_PREFIX_JA, "")
    .replace(/\b(end-to-end-ref|mandatsref|kundenref|gläubiger-id|glaeubiger-id|ref)\.?:.*$/i, "")
    .split(/\s+/)
    .filter((token) => !/\d{5,}/.test(token) && !/^[A-Z]{1,3}-?[A-Z0-9]*\d{4,}/i.test(token))
    .join(" ")
    .replace(/\/\/.*$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned || description;
}

const STOP_WORDS = new Set([
  "sepa", "lastschrift", "kartenzahlung", "zahlung", "gutschrift", "überweisung", "ueberweisung", "dauerauftrag",
  "visa", "debit", "card", "payment", "end", "ref", "mandat", "gmbh", "co", "kg", "ag", "se", "the", "und",
  "von", "an", "bei", "for", "to", "from", "eur", "folgenr", "verfalld",
  "compra", "tarjeta", "pago", "con", "en", "recibo", "adeudo", "transferencia", "bizum", "sa", "sl", "de", "la", "el",
  "cb", "carte", "paiement", "prlv", "prélèvement", "prelevement", "vir", "virement", "inst", "sas", "sarl", "du", "le", "les",
  "カード", "デビット", "振込", "振替", "口座振替", "引落", "自動引落",
]);
