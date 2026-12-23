#!/usr/bin/env node
/* Harvest keys are ref|name, and several real ones run past 64 characters.
 *
 * store.js used to drop any row whose id was longer than 64. The Instant
 * Pot class key is 71. Those findings priced on one device and never
 * arrived on the other, with nothing in the reply saying a row had been
 * refused. This holds the longer keys, and still refuses an empty id. */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "pdstore-"));
const { syncMerge } = await import("../server/store.js");

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ok    " + m); } else { fail++; console.log("  FAIL  " + m); } };

const long = "Pressure cooker — Instant Pot class|Pressure cooker — Instant Pot class";
ok(long.length > 64, `the Instant Pot harvest key is ${long.length} characters, past the old 64 cap`);

const zelda = "Video game — Nintendo title|The Legend of Zelda Tears of the Kingdom";
ok(zelda.length > 64, `  and Zelda Tears of the Kingdom is ${zelda.length}`);

console.log("\n  harvest keys longer than 64 characters still sync\n");

let r = await syncMerge("harvest", [
  { id: long, ts: 10, name: "Pressure cooker — Instant Pot class", lo: 40, hi: 70 },
  { id: zelda, ts: 11, name: "The Legend of Zelda Tears of the Kingdom", lo: 30, hi: 45 },
  { id: "p1|Stihl MS 170", ts: 12, name: "Stihl MS 170", lo: 80, hi: 120 },
  { id: "", ts: 13, name: "empty" },
], 0);

ok(r.ok === true, "the sync itself succeeds");
const ids = (r.rows || []).map((x) => x.id);
ok(ids.includes(long), "the 71-character Instant Pot key is kept");
ok(ids.includes(zelda), "  and the Zelda key too");
ok(ids.includes("p1|Stihl MS 170"), "  a short key still lands beside them");
ok(!ids.includes(""), "  an empty id is still refused");
ok(r.held === 3, `  three rows held, not five — ${r.held}`);

r = await syncMerge("harvest", [], 0);
ok((r.rows || []).some((x) => x.id === long && x.lo === 40),
   "a later pull still hands the long key back");

const tooLong = "x".repeat(161);
r = await syncMerge("harvest", [{ id: tooLong, ts: 20, name: "too long" }], 0);
ok(!(r.rows || []).some((x) => x.id === tooLong),
   "an id past 160 is still refused, so the cap is a cap");

console.log(`\n  ${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
