import { cpSync, mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "vite";

// The extension's build: its pages (the toolbar popup, settings, the bill, and the background page) as one
// ordinary multi-page build, and the script that runs on YouTube as a single file of its own — Firefox loads
// a content script as a plain script, not a module, so it can't share chunks with the pages. Then the manifest
// and icon beside them. `dist/` is what Firefox loads, and what gets zipped to be signed.

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = `${root}dist`;

rmSync(dist, { recursive: true, force: true });

await build({
  root: `${root}src/pages`,
  base: "./",
  logLevel: "warn",
  configFile: false,
  build: {
    outDir: dist,
    emptyOutDir: false,
    // Readable in about:debugging, and what Mozilla's reviewers read if they ever look.
    minify: false,
    rollupOptions: {
      input: {
        popup: `${root}src/pages/popup.html`,
        options: `${root}src/pages/options.html`,
        bill: `${root}src/pages/bill.html`,
        background: `${root}src/pages/background.html`,
      },
    },
  },
});

await build({
  root,
  logLevel: "warn",
  configFile: false,
  build: {
    outDir: dist,
    emptyOutDir: false,
    minify: false,
    lib: { entry: `${root}src/content/index.ts`, formats: ["iife"], name: "boardContent", fileName: () => "content.js" },
  },
});

mkdirSync(dist, { recursive: true });
cpSync(`${root}static`, dist, { recursive: true });
