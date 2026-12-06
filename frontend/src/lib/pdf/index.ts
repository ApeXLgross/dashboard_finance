import { extractLines } from "./extract";
import { parseStatement, type ParseResult } from "./parse";

export { StatementError } from "./extract";
export type { ParseResult } from "./parse";

/** Reads a PDF statement in the browser and returns the recognized transactions. */
export async function readStatement(file: File, password?: string): Promise<ParseResult & { pages: number }> {
  const { lines, pages } = await extractLines(await file.arrayBuffer(), password);
  return { ...parseStatement(lines, { sourceFile: file.name }), pages };
}
