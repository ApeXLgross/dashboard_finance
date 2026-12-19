import { describe, expect, it } from "vitest";
import { displayName, merchantKey, ruleCategory } from "../categorize";
import { itemsToLines } from "./extract";
import { describePages, findDates, parseMoney, parseStatement, type PdfLine } from "./parse";

// All statements below are fictional fixtures.
const CHAR = 5;

/** Builds a line from cells placed at x positions, splitting words like the pdf.js extractor does. */
function line(cells: [string, number][], y = 0, page = 1): PdfLine {
  const tokens = cells.flatMap(([text, x]) => {
    const out: { text: string; x0: number; x1: number }[] = [];
    let offset = 0;
    for (const part of text.split(/(\s+)/)) {
      if (part.trim()) out.push({ text: part, x0: x + offset * CHAR, x1: x + (offset + part.length) * CHAR });
      offset += part.length;
    }
    return out;
  });
  return { page, y, tokens };
}

const today = new Date(2026, 11, 6);

describe("money and dates", () => {
  it("parses the main number formats", () => {
    expect(parseMoney("-1.234,56", "comma")).toEqual({ value: 1234.56, negative: true });
    expect(parseMoney("23,45-", "comma")).toEqual({ value: 23.45, negative: true });
    expect(parseMoney("1,234.50", "dot")).toEqual({ value: 1234.5, negative: false });
    expect(parseMoney("¥12,345", "integer")).toEqual({ value: 12345, negative: false });
    expect(parseMoney("△3,000", "integer")).toEqual({ value: 3000, negative: true });
    expect(parseMoney("1,500円", "integer")).toEqual({ value: 1500, negative: false });
    expect(parseMoney("4711", "comma")).toBeNull();
  });

  it("understands Japanese, era and month-name dates", () => {
    const ja = { language: "ja" as const, refYear: 2026, refMonth: 11 };
    const latin = { language: "latin" as const, refYear: 2026, refMonth: 11 };
    expect(findDates("2026年11月5日 振込", ja)[0].iso).toBe("2026-11-05");
    expect(findDates("令和8年11月5日", ja)[0].iso).toBe("2026-11-05");
    expect(findDates("R08.11.05 カード", ja)[0].iso).toBe("2026-11-05");
    expect(findDates("08-11-05 カード", ja)[0].iso).toBe("2026-11-05");
    expect(findDates("2026/11/05", ja)[0].iso).toBe("2026-11-05");
    expect(findDates("05.11.2026 REWE", latin)[0].iso).toBe("2026-11-05");
    expect(findDates("15 nov. 2026 Carrefour", latin)[0].iso).toBe("2026-11-15");
    expect(findDates("3 de noviembre de 2026 Mercadona", latin)[0].iso).toBe("2026-11-03");
    expect(findDates("1er déc. 2026 SNCF", latin)[0].iso).toBe("2026-12-01");
  });
});

describe("German statement", () => {
  it("reads signed amounts and balances", () => {
    const result = parseStatement([
      line([["Buchungstag Vorgang Betrag Saldo", 40]], 700),
      line([["03.11.2026", 40], ["Lastschrift REWE Markt", 110], ["-23,45", 380], ["1.976,55", 460]], 680),
      line([["05.11.2026", 40], ["Gutschrift Example Employer GmbH", 110], ["2.000,00", 380], ["3.976,55", 460]], 660),
    ], { today });
    expect(result.language).toBe("latin");
    expect(result.numberStyle).toBe("comma");
    expect(result.transactions.map((row) => [row.date, row.amount, row.balance])).toEqual([
      ["2026-11-03", -23.45, 1976.55],
      ["2026-11-05", 2000, 3976.55],
    ]);
    expect(result.transactions[0].description).toBe("Lastschrift REWE Markt");
    expect(result.unsigned).toBe(false);
  });
});

describe("Revolut-style statement (month-first dates, AU$ amounts, five number columns)", () => {
  const header = [
    line([["Custom Statement", 380]], 790, 1),
    line([["Opening balance", 300], ["AU$2.00", 520]], 700, 1),
    line([["Date", 40], ["Description", 124], ["Category", 257], ["Balance", 385], ["Fees", 537]], 760, 2),
  ];
  const row = (date: string, description: string, category: string, cells: string[], y: number) =>
    line([[date, 40], [description, 124], [category, 257], ...cells.map((cell, i): [string, number] => [cell, [342, 385, 428, 471, 523][i]])], y, 2);
  const result = parseStatement([
    ...header,
    row("Jul 1, 2026", "Top-up by *1234", "Top up", ["AU$25.00", "AU$27.00", "AU$0.00", "AU$0.00", "AU$0.00"], 740),
    row("Jul 1, 2026", "Example Cafe", "Merchant", ["-AU$7.00", "AU$20.00", "AU$0.00", "AU$0.00", "AU$0.00"], 720),
    row("Jul 2, 2026", "Spare change", "Others", ["-AU$1.00", "AU$19.00", "AU$0.00", "AU$0.09", "AU$0.00"], 700),
    // Amount column shows only a dash: the amount follows from the balance change.
    row("Jul 2, 2026", "Example Shop", "Merchant", ["-", "AU$15.00", "AU$0.00", "AU$0.00", "AU$0.00"], 680),
    // Dash and unchanged balance: nothing moved.
    row("Jul 3, 2026", "Declined Shop", "Merchant", ["-", "AU$15.00", "AU$0.00", "AU$0.00", "AU$0.00"], 660),
    row("Jul 3, 2026", "Top-up by *1234", "Top up", ["AU$1.00", "AU$16.00", "AU$0.00", "AU$0.00", "AU$0.00"], 640),
    // Same amount and balance as the earlier row, but a real second booking.
    row("Jul 3, 2026", "Spare change", "Others", ["-AU$1.00", "AU$15.00", "AU$0.00", "AU$0.09", "AU$0.00"], 620),
    row("Jul 3, 2026", "Spare change", "Others", ["-AU$1.00", "AU$14.00", "AU$0.00", "AU$0.09", "AU$0.00"], 600),
  ], { today });

  it("reads dates, amounts, balances and currency", () => {
    expect(result.currency).toBe("AUD");
    expect(result.transactions.map((t) => [t.date, t.description, t.amount, t.balance])).toEqual([
      ["2026-07-01", "Example Cafe", -7, 20],
      ["2026-07-01", "Top-up by *1234", 25, 27],
      ["2026-07-02", "Example Shop", -4, 15],
      ["2026-07-02", "Spare change", -1, 19],
      ["2026-07-03", "Spare change", -1, 15],
      ["2026-07-03", "Spare change", -1, 14],
      ["2026-07-03", "Top-up by *1234", 1, 16],
    ]);
    expect(result.transactions.some((t) => t.needsReview)).toBe(false);
  });

  it("reports the pages that hold transactions", () => {
    expect(result.foundOnPages).toEqual([2]);
    expect(describePages([8, 9, 10, 12, 20, 21])).toBe("8–10, 12, 20–21");
  });

  it("parses month-first dates and dollar prefixes", () => {
    const latin = { language: "latin" as const, refYear: 2026, refMonth: 12 };
    expect(findDates("Dec 11, 2026 Generated", latin)[0].iso).toBe("2026-12-11");
    expect(findDates("September 3rd 2026", latin)[0].iso).toBe("2026-09-03");
    expect(parseMoney("-AU$27.00", "dot")).toEqual({ value: 27, negative: true });
    expect(parseMoney("US$1,250.00", "dot")).toEqual({ value: 1250, negative: false });
  });
});

describe("Japanese passbook", () => {
  // Half-width katakana, unsigned amounts in お支払金額 / お預り金額 columns, Reiwa yy-mm-dd dates.
  const header = line([["年月日", 40], ["摘要", 120], ["お支払金額", 300], ["お預り金額", 380], ["差引残高", 460]], 700);

  it("assigns the sign from the column", () => {
    const result = parseStatement([
      header,
      line([["08-11-01", 40], ["ｶｰﾄﾞ", 120], ["10,000", 300]], 680),
      line([["08-11-25", 40], ["ｷﾕｳﾖ ｻﾝﾌﾟﾙｼﾖｳｼﾞ", 120], ["250,000", 380]], 660),
      line([["08-11-27", 40], ["ﾃﾞﾝｷﾘﾖｳｷﾝ", 120], ["8,240", 300], ["331,760", 460]], 640),
    ], { today });
    expect(result.language).toBe("ja");
    expect(result.currency).toBe("JPY");
    expect(result.numberStyle).toBe("integer");
    expect(result.unsigned).toBe(true);
    expect(result.transactions.map((row) => [row.date, row.amount])).toEqual([
      ["2026-11-01", -10000],
      ["2026-11-25", 250000],
      ["2026-11-27", -8240],
    ]);
    expect(result.transactions[0].description).toBe("カード");
    expect(result.transactions[2].balance).toBe(331760);
  });

  it("works out debit or credit from the balance when there are no column headings", () => {
    const result = parseStatement([
      line([["2026年10月31日", 40], ["前月繰越", 150], ["100,000", 460]], 700),
      line([["2026年11月3日", 40], ["セブン-イレブン", 150], ["560", 380], ["99,440", 460]], 680),
      line([["2026年11月10日", 40], ["振込 ヤマダ タロウ", 150], ["30,000", 380], ["129,440", 460]], 660),
    ], { today });
    expect(result.transactions.map((row) => row.amount)).toEqual([-560, 30000]);
    expect(result.transactions.every((row) => !row.needsReview)).toBe(true);
    expect(result.transactions[0].category).toBe("Groceries");
  });

  it("reads a card statement with month/day dates", () => {
    const result = parseStatement([
      line([["ご利用明細 2026年11月分", 40]], 720),
      line([["11/02", 40], ["ｽﾀｰﾊﾞｯｸｽ ｼﾌﾞﾔ", 100], ["¥680", 400]], 700),
      line([["11/15", 40], ["AMAZON.CO.JP", 100], ["¥3,280", 400]], 680),
    ], { today });
    expect(result.card).toBe(true);
    expect(result.transactions.map((row) => [row.date, row.amount])).toEqual([["2026-11-02", -680], ["2026-11-15", -3280]]);
    expect(ruleCategory(result.transactions[0].description, -680)).toBe("Dining");
  });
});

describe("card refunds", () => {
  it("turns a negative line on a card statement into a refund", () => {
    const result = parseStatement([
      line([["ご利用日", 40], ["ご利用店名", 120], ["ご利用金額", 400]], 720),
      line([["2026/11/20", 40], ["ユニクロ 新宿店", 120], ["¥7,990", 400]], 700),
      line([["2026/11/22", 40], ["返金 ユニクロ 新宿店", 120], ["-¥1,990", 400]], 680),
    ], { today });
    expect(result.transactions.map((row) => row.amount)).toEqual([-7990, 1990]);
  });
});

describe("French and Spanish statements", () => {
  it("joins space-separated thousands and uses Débit / Crédit columns", () => {
    const result = parseStatement([
      line([["Date", 40], ["Libellé", 110], ["Débit", 330], ["Crédit", 410], ["Solde", 490]], 700),
      line([["02/11/2026", 40], ["CB CARREFOUR MARKET", 110], ["54,20", 330]], 680),
      line([["05/11/2026", 40], ["VIR SEPA SALAIRE EXEMPLE SAS", 110], ["2", 395], ["450,00", 403]], 660),
    ], { today });
    expect(result.transactions.map((row) => row.amount)).toEqual([-54.2, 2450]);
    expect(displayName(result.transactions[0].description)).toBe("CARREFOUR MARKET");
    expect(result.transactions[0].category).toBe("Groceries");
  });

  it("reads Spanish month names and Cargo / Abono columns", () => {
    const result = parseStatement([
      line([["Fecha", 40], ["Concepto", 110], ["Cargo", 330], ["Abono", 410], ["Saldo", 490]], 700),
      line([["03 nov 2026", 40], ["Compra tarjeta MERCADONA", 110], ["1.045,30", 320], ["2.954,70", 480]], 680),
      line([["28 nov 2026", 40], ["Transferencia recibida Nómina", 110], ["1.800,00", 400], ["4.754,70", 480]], 660),
    ], { today });
    expect(result.transactions.map((row) => [row.date, row.amount, row.balance])).toEqual([
      ["2026-11-03", -1045.3, 2954.7],
      ["2026-11-28", 1800, 4754.7],
    ]);
    expect(merchantKey(result.transactions[0].description)).toBe("mercadona");
  });
});

describe("pdf.js text items", () => {
  it("groups items into lines and words, joining letter-spaced Japanese", () => {
    const item = (str: string, x: number, y: number, width: number) => ({ str, transform: [10, 0, 0, 10, x, y], width, height: 10 });
    const lines = itemsToLines([
      item("お", 40, 700, 10), item("支", 52, 700, 10), item("払", 64, 700, 10),
      item("REWE Markt", 40, 680, 50), item("-23,45", 200, 680.5, 30),
    ], 1);
    expect(lines).toHaveLength(2);
    expect(lines[0].tokens.map((token) => token.text)).toEqual(["お支払"]);
    expect(lines[1].tokens.map((token) => token.text)).toEqual(["REWE", "Markt", "-23,45"]);
  });
});
