/**
 * Reads the text of a PDF with pdf.js, entirely in the browser (no server, works offline).
 *
 * The legacy build is used so older iPad/iPhone Safari versions are supported. CMaps (needed for
 * Japanese fonts that are not embedded) are served from ./pdfjs/cmaps/ and cached for offline use.
 */
import type { PdfLine, PdfToken } from "./parse";

export class StatementError extends Error {
  constructor(message: string, readonly code: "password" | "wrong-password" | "not-pdf" | "no-text" | "damaged" | "too-large") {
    super(message);
  }
}

export const MAX_PDF_BYTES = 30 * 1024 * 1024;

type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let pdfjsPromise: Promise<PdfJs> | null = null;

function loadPdfJs(): Promise<PdfJs> {
  pdfjsPromise ||= Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return pdfjs;
  });
  return pdfjsPromise;
}

interface TextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
}

const CJK = /[぀-ヿ㐀-鿿ｦ-ﾟ]/;

/** Groups positioned text items into lines (by baseline) and lines into word tokens (by gaps). */
export function itemsToLines(items: TextItem[], page: number): PdfLine[] {
  const pieces = items
    .filter((item) => item.str && item.str.trim() && Array.isArray(item.transform))
    .map((item) => {
      const [, , c, d, x, y] = item.transform;
      const size = Math.hypot(c, d) || item.height || 10;
      return { str: item.str, x, y, width: item.width || size * item.str.length * 0.5, size };
    })
    .sort((a, b) => b.y - a.y || a.x - b.x);

  const rows: { y: number; size: number; items: typeof pieces }[] = [];
  for (const piece of pieces) {
    const row = rows.find((candidate) => Math.abs(candidate.y - piece.y) <= Math.max(candidate.size, piece.size) * 0.45);
    if (row) row.items.push(piece);
    else rows.push({ y: piece.y, size: piece.size, items: [piece] });
  }

  return rows
    .sort((a, b) => b.y - a.y)
    .map((row) => {
      const tokens: PdfToken[] = [];
      let lastChar = "";
      for (const item of row.items.sort((a, b) => a.x - b.x)) {
        const charWidth = item.width / Math.max(item.str.length, 1);
        const parts = item.str.split(/(\s+)/);
        let offset = 0;
        let spaceBefore = false;
        for (const part of parts) {
          const x0 = item.x + offset * charWidth;
          offset += part.length;
          if (!part.trim()) {
            spaceBefore = true; // a real space in the text always separates words
            continue;
          }
          const x1 = x0 + part.length * charWidth;
          const previous = tokens.at(-1);
          const gap = previous ? x0 - previous.x1 : Infinity;
          const cjkJoin = CJK.test(lastChar) && CJK.test(part[0]);
          const threshold = item.size * (cjkJoin ? 0.6 : 0.2);
          if (previous && !spaceBefore && gap < threshold) {
            previous.text += part;
            previous.x1 = x1;
          } else {
            tokens.push({ text: part, x0, x1 });
          }
          lastChar = part.at(-1) || "";
          spaceBefore = false;
        }
      }
      return { page, y: row.y, tokens };
    })
    .filter((line) => line.tokens.length);
}

export async function extractLines(data: ArrayBuffer, password?: string): Promise<{ lines: PdfLine[]; pages: number }> {
  if (data.byteLength > MAX_PDF_BYTES) throw new StatementError("This PDF is larger than 30 MB.", "too-large");
  const head = new TextDecoder().decode(new Uint8Array(data.slice(0, 1024)));
  if (!head.includes("%PDF")) throw new StatementError("This file is not a PDF.", "not-pdf");

  const pdfjs = await loadPdfJs();
  const base = new URL("pdfjs/", document.baseURI).href;
  const task = pdfjs.getDocument({
    data: new Uint8Array(data),
    password,
    cMapUrl: `${base}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${base}standard_fonts/`,
    useSystemFonts: false,
    disableFontFace: true,
  });
  let doc;
  try {
    doc = await task.promise;
  } catch (error) {
    await task.destroy().catch(() => undefined);
    const name = (error as { name?: string }).name;
    if (name === "PasswordException") {
      const wrong = (error as { code?: number }).code === 2;
      throw new StatementError(wrong ? "That password is not correct." : "This PDF is protected with a password.", wrong ? "wrong-password" : "password");
    }
    throw new StatementError(`The PDF could not be opened: ${(error as Error).message || "damaged file"}.`, "damaged");
  }
  try {
    const lines: PdfLine[] = [];
    for (let number = 1; number <= doc.numPages; number += 1) {
      const page = await doc.getPage(number);
      const content = await page.getTextContent();
      lines.push(...itemsToLines(content.items as TextItem[], number));
      page.cleanup();
    }
    if (!lines.length) {
      throw new StatementError("This PDF contains no text — it is probably a scanned image. Download the statement as a digital PDF from online banking instead.", "no-text");
    }
    return { lines, pages: doc.numPages };
  } finally {
    // pdf.js 6: the loading task owns the document and its worker (PDFDocumentProxy has no destroy()).
    await task.destroy().catch(() => undefined);
  }
}
