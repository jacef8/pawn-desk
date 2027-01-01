#!/usr/bin/env node
/* IS THE PRICE BOOK SAFE TO PUT IN FRONT OF THE COUNTER?
 *
 *   node tools/check-book.mjs
 *
 * Reads files only: no browser, no server, no lookups. It carries over the
 * price-book rules that check-pricing held, and points them at the files
 * the live app loads (js/catalog.js, prices.json, prices-fallback.json).
 */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOG, PRICEBOOK, EBAY_CANNOT_ITEM, EBAY_CANNOT, catForRef } from "../js/catalog.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => readFileSync(join(ROOT, f), "utf8");
let pass = 0, fail = 0;
const ok = (c, m, bad = []) => {
  if (c) { pass++; console.log("  ok    " + m); }
  else { fail++; console.log("  FAIL  " + m + (bad.length ? " — " + bad.length + ": " + bad.slice(0, 5).join(" | ") : "")); }
};
const none = (list, m) => ok(list.length === 0, m, list);

const book = JSON.parse(read("prices.json"));
const spare = JSON.parse(read("prices-fallback.json"));
const rows = book.rows;
const say = (r) => `${r[1]} ${r[2]} $${r[3]}-$${r[4]}`;
const head = (r) => String(r[1]).split("|")[0];
const known = new Set([...CATALOG.flatMap((c) => c.items.map((i) => i.id)), ...PRICEBOOK.map((e) => e[0])]);

console.log("\n  every row is one the app can show");
ok(rows.length >= 500, `${rows.length} rows, so the book did not empty out`);
none(rows.filter((r) => !(Array.isArray(r) && r.length >= 9 && typeof r[0] === "string" && typeof r[2] === "string" && r[2].trim()
  && Number.isFinite(r[3]) && Number.isFinite(r[4]) && r[3] > 0 && r[4] >= r[3] && r[4] < 1000000)).map((r) => JSON.stringify(r).slice(0, 80)),
  "every row has a name and a low that is not over its high");
none(rows.map((r) => r[0]).filter((id, i, a) => a.indexOf(id) !== i), "no two rows share an id");
none(rows.filter((r) => !known.has(head(r))).map(say), "every row belongs to a shelf the app has");
const soon = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
none(rows.filter((r) => !/^\d{4}-\d\d-\d\d$/.test(r[6]) || r[6] > soon).map((r) => r[2] + " " + r[6]), "every row has a real date, none in the future");
none(Object.entries(book.book || {}).filter(([k, v]) => !known.has(k) || !(Number.isFinite(v) && v > 0)).map(([k, v]) => k + " " + v),
  "every one-off price belongs to something the app lists");

console.log("\n  guns never come from eBay");
const guns = rows.filter((r) => catForRef(r[1]).id === "guns");
ok(guns.length > 0 && !!EBAY_CANNOT.guns, `${guns.length} gun rows, and the live app will not search eBay for one`);
none(guns.filter((r) => /ebay|soldcomps/i.test(String(r[7]) + " " + String(r[8]))).map(say), "  none of them carries an eBay price");

console.log("\n  the book does not quote what the app says it cannot price");
const ASKING = /asking prices? *- *no sold data|listings, asking/i;
none(rows.filter((r) => EBAY_CANNOT_ITEM[head(r)] && ASKING.test(String(r[8] || ""))).map(say),
  "no row rests on asking prices on a retired shelf");

console.log("\n  the update and the live app work from the same lists");
/* harvest.js and the other tools still read the old app.js. The counter
   loads js/catalog.js. A shelf retired in one and not the other is either
   money spent on nothing or a warning nobody sees. */
const old = read("app.js");
const lift = (name, open, shut) => {
  const from = old.indexOf("const " + name + "="), start = old.indexOf(open, from);
  let depth = 0, quote = "", k = start;
  for (; k < old.length; k++) {
    const ch = old[k];
    if (quote) { if (ch === "\\") k++; else if (ch === quote) quote = ""; continue; }
    if (ch === '"') quote = ch;
    else if (ch === open) depth++;
    else if (ch === shut && --depth === 0) break;
  }
  return new Function("return " + old.slice(start, k + 1))();
};
const oldBlind = Object.keys(lift("EBAY_CANNOT_ITEM", "{", "}")), blind = Object.keys(EBAY_CANNOT_ITEM);
none([...oldBlind.filter((r) => !blind.includes(r)).map((r) => r + " missing from js/catalog.js"),
      ...blind.filter((r) => !oldBlind.includes(r)).map((r) => r + " missing from app.js")],
  `both retire the same ${blind.length} shelves`);
ok(JSON.stringify(lift("PRICEBOOK", "[", "]")) === JSON.stringify(PRICEBOOK), `both hold the same ${PRICEBOOK.length} one-off items`);
const seeds = JSON.parse(read("tools/seed-models.json")).rows;
none(seeds.filter((s) => !known.has(s.ref)).map((s) => s.ref + " " + s.name), `all ${seeds.length} names on the update's list belong to a real shelf`);
none(seeds.map((s) => s.ref + "|" + s.name.toLowerCase()).filter((k, i, a) => a.indexOf(k) !== i), "  and none is listed twice");

console.log("\n  the offline copy matches");
ok(JSON.stringify(spare.rows) === JSON.stringify(rows) && spare.updated === book.updated,
  "prices-fallback.json holds the same rows as prices.json");

console.log(`\n  ${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
