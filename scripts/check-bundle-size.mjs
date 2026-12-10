// Fails when the JavaScript a language page loads exceeds the budget.
// Counts every script the prerendered /en/ page references (entry and
// modulepreload), gzip-compressed, as a first visit would download it.
import { readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";

// 70 KB is a hard ceiling. The owner raised it from 60 KB on 2026-12-10 so the
// web app could carry DoneAt 4.0's full iPhone motion (pour, swell, rolling
// digits, the full-day moment) without splitting the Now page or cutting
// motion. New features must fit under it; they may not raise it again on
// the same grounds.
const BUDGET = 70 * 1024;
const html = await readFile(new URL("../build/en/index.html", import.meta.url), "utf8");
const scripts = new Set(
  [...html.matchAll(/(?:href|src)="([^"]+\.js)"/g), ...html.matchAll(/import\("([^"]+\.js)"\)/g)].map(
    (m) => m[1].replace(/^(\.\.\/)+|^\//, ""),
  ),
);
let total = 0;
for (const path of scripts) {
  const bytes = gzipSync(await readFile(new URL(`../build/${path}`, import.meta.url))).length;
  total += bytes;
  console.log(`${(bytes / 1024).toFixed(1).padStart(6)} KB  ${path}`);
}
console.log(`${(total / 1024).toFixed(1).padStart(6)} KB  total (budget ${BUDGET / 1024} KB gzip)`);
if (scripts.size === 0) throw new Error("No scripts found in build/en/index.html");
if (total > BUDGET) {
  console.error("JavaScript budget exceeded.");
  process.exit(1);
}
