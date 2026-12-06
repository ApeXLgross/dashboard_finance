import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/** Writes dist/sw.js with every built file in its precache list, so the whole app works offline. */
function offlineServiceWorker() {
  let outDir = "dist";
  return {
    name: "ledgerly-offline-service-worker",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const files = [];
      const walk = (dir) => {
        for (const name of readdirSync(dir)) {
          const path = join(dir, name);
          if (statSync(path).isDirectory()) walk(path);
          else if (!/\.(map)$/.test(name) && name !== "sw.js") files.push(path);
        }
      };
      walk(outDir);
      const hash = createHash("sha256");
      const urls = files.sort().map((path) => {
        hash.update(readFileSync(path));
        return `./${relative(outDir, path).split(sep).join("/")}`;
      });
      const template = readFileSync(new URL("./scripts/sw-template.js", import.meta.url), "utf8");
      writeFileSync(join(outDir, "sw.js"), template
        .replace("__VERSION__", hash.digest("hex").slice(0, 12))
        .replace("__PRECACHE__", JSON.stringify(["./", ...urls], null, 0)));
    },
  };
}

export default defineConfig({
  // Relative paths: the build runs from any folder or sub-path (GitHub Pages, Netlify, a USB stick…).
  base: "./",
  plugins: [react(), offlineServiceWorker()],
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 1600 },
  worker: { format: "es" },
});
