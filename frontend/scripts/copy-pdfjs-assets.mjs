// Copies the pdf.js files that are loaded at runtime (character maps for Japanese/CJK fonts and the
// standard fonts) into public/pdfjs, so they are deployed with the app and cached for offline use.
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "node_modules", "pdfjs-dist");
const target = join(root, "public", "pdfjs");
if (!existsSync(source)) {
  console.error("pdfjs-dist is not installed. Run npm install first.");
  process.exit(1);
}
mkdirSync(target, { recursive: true });
for (const folder of ["cmaps", "standard_fonts"]) cpSync(join(source, folder), join(target, folder), { recursive: true });
console.log("pdf.js runtime files copied to public/pdfjs/");
