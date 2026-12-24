/* ONE BOOK, TWO COPIES, KEPT IDENTICAL.
 *
 * prices.json is fetched on every page load. prices-fallback.json is the
 * offline copy the service worker keeps. app.js still carries MODEL_PRICES
 * because the harvest and a handful of tools still read that file.
 *
 *   node tools/sync-book.mjs           # rewrite fallback + app.js from prices.json
 *   node tools/sync-book.mjs --check   # report drift, change nothing
 *
 * Exits non-zero when --check finds drift, so it can gate a commit.        */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const APP = join(ROOT, "app.js"), PJ = join(ROOT, "prices.json");
const FALLBACK = join(ROOT, "prices-fallback.json");
const check = process.argv.includes("--check");

const book = JSON.parse(readFileSync(PJ, "utf8"));
const rows = book.rows;
if (!Array.isArray(rows) || !rows.length) {
  console.error("prices.json has no rows — refusing to touch the fallback.");
  process.exit(2);
}
const bad = rows.filter(r => !(Array.isArray(r) && r.length >= 9 &&
  typeof r[0] === "string" && typeof r[2] === "string" &&
  typeof r[3] === "number" && typeof r[4] === "number" &&
  r[3] > 0 && r[4] >= r[3] && r[4] < 1000000));
if (bad.length) {
  console.error(`${bad.length} row(s) in prices.json would be rejected by the app; fix them first.`);
  console.error("  first: " + JSON.stringify(bad[0]).slice(0, 140));
  process.exit(2);
}

const fallbackText = JSON.stringify({
  updated: book.updated || "",
  note: "Offline copy of prices.json. The live desk fetches prices.json first.",
  rows
});

let fallbackNow = "";
try { fallbackNow = readFileSync(FALLBACK, "utf8"); } catch (e) { fallbackNow = ""; }

const src = readFileSync(APP, "utf8");
const i = src.indexOf("let MODEL_PRICES=[");
const j = src.indexOf("\n];", i);
if (i < 0 || j < 0) { console.error("Could not find MODEL_PRICES in app.js."); process.exit(2); }

const body = rows.map(r => " " + JSON.stringify(r, null, 0)).join(",\n");
const nextApp = src.slice(0, i) + "let MODEL_PRICES=[\n" + body + "\n];" + src.slice(j + 3);

const fallbackDrift = fallbackNow !== fallbackText;
const appDrift = nextApp !== src;

if (!fallbackDrift && !appDrift) {
  console.log(`in sync — book, fallback and app.js carry ${rows.length} rows.`);
  process.exit(0);
}
if (check) {
  if (fallbackDrift) console.error("DRIFT: prices-fallback.json does not match prices.json.");
  if (appDrift) {
    const had = (src.slice(i, j).match(/^\s*\["/gm) || []).length;
    console.error(`DRIFT: app.js carries ${had} rows, prices.json ${rows.length}.`);
  }
  console.error("Run: node tools/sync-book.mjs");
  process.exit(1);
}
if (fallbackDrift) writeFileSync(FALLBACK, fallbackText);
if (appDrift) writeFileSync(APP, nextApp);
console.log(`fallback and app.js rewritten from prices.json — ${rows.length} rows.`);
