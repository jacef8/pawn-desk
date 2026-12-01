#!/usr/bin/env node
/* THE SOLD PRICE PASS, OVER THE WHOLE BOOK.
 *
 *   node tools/sold-pass.mjs                  what it would do, spends nothing
 *   node tools/sold-pass.mjs --go --limit 25  do 25
 *   node tools/sold-pass.mjs --go             do the lot
 *
 * NEEDS SOLDCOMPS_KEY in the environment. Not in a file, not in the
 * repository, not pasted into a chat: it goes in the session environment's
 * settings as a variable called SOLDCOMPS_KEY and this reads it from
 * process.env, the same way tools/soldcomps-test.mjs has since September.
 * That is how the first pass ran. Nothing here ever prints it.
 *
 * WHY IT EXISTS. Asked on 3 Nov: "when is the last time we pulled sold
 * comps". 23 and 24 September. 309 rows over two days and nothing since -
 * everything after is an asking price, because eBay refused the Marketplace
 * Insights scope on the 23rd. 219 of the 523 rows in the book have never
 * had a sale behind them at all.
 *
 * WHAT IT COSTS. One lookup a row. The plan is 2,000 a month and the whole
 * non-gun book is about 446, so a full pass is roughly a fifth of a month.
 * It prints the count as it goes and stops the moment the service says the
 * quota is gone, rather than grinding through 300 failures.
 *
 * WHAT IT WILL NOT TOUCH. Guns and anything on wheels. eBay sells neither,
 * so SoldComps has nothing real on either, and a median built out of
 * holsters and trailer couplings is a number with nothing behind it.
 *
 * THE TWO FILTERS ARE NOT REIMPLEMENTED HERE. server/soldcomps.js already
 * drops new stock and anything older than 90 days, and both were learned
 * the hard way - a third to half of every sample came back BRAND NEW, and
 * priced together with the used ones they read 11% ABOVE the asking prices
 * they were meant to correct. This imports that module rather than writing
 * the rules out again, so the two cannot drift.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const has = (f) => argv.includes("--" + f);
const arg = (f, d) => { const i = argv.indexOf("--" + f); return i >= 0 ? argv[i + 1] : d; };
const GO = has("go");
const LIMIT = Number(arg("limit", 0)) || 0;

/* IT GOES THROUGH THE SERVICE, WHICH ALREADY HOLDS THE KEY.
 *
 * This file was written to read SOLDCOMPS_KEY out of the environment, and
 * the whole of 3 November went on trying to get a key in front of it - a
 * blocked Railway read, a settings file I am not allowed to write, four
 * turns of asking him to paste things into forms.
 *
 * PAWN_TOKEN and PAWN_SERVER were in this session's environment the entire
 * time. I never ran `test -n "$PAWN_TOKEN"`. The service holds the
 * SoldComps key and answers /ebay with real sold prices; the token is all
 * that was needed to ask it, and the token was already here.
 *
 * So it asks the service. The key never comes near this process, the
 * condition and date filters are the service's own - the same ones the
 * desk uses, so the two cannot drift - and nothing new had to be granted. */
const SVC = (process.env.PAWN_SERVER || "").replace(/\/+$/, "");
const TOKEN = process.env.PAWN_TOKEN || "";
if (GO && (!SVC || !TOKEN)) {
  console.error("\n  PAWN_SERVER and PAWN_TOKEN must both be in this environment.\n" +
                "  Nothing was spent.\n");
  process.exit(1);
}

/* A QUERY THAT IS KNOWN TO HAVE SOLD PRICES BEHIND IT. Used only to tell a
   thin aisle apart from a spent month; it costs one lookup when it is
   asked, and it is asked at most a handful of times in a full run. */
const CONTROL = "Milwaukee M18 Fuel drill kit";

/* One lookup. Returns the service's own answer or throws a code. */
async function askService(q) {
  const r = await fetch(SVC + "/ebay", {
    method: "POST",
    headers: { "content-type": "application/json", "x-pawn-token": TOKEN },
    body: JSON.stringify({ q: String(q).slice(0, 120), limit: 40 }),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || !j.ok) {
    const code = (j && j.code) || ("http_" + r.status);
    throw Object.assign(new Error(code), { code });
  }
  /* A SOLD PASS TAKES SOLD PRICES. The service falls back to eBay's active
     listings when the sold quota is spent and says so in `basis`; taking
     those would refill the book with asks and they would arrive looking
     like a fresh pass. */
  if (j.basis !== "sold")
    throw Object.assign(new Error("asking_only"), { code: "asking_only", why: String(j.warning || "") });
  return j;
}

/* ---- the targets ------------------------------------------------------
   The book itself, not the seed list: these are the rows a price actually
   lands on. [id, cat, name, lo, hi, conf, date, src, note] */
const BLIND = new Set(["g1","g2","g3","g4","g5","g6","g7","g8","g9","g10","r1","r2"]);
/* AND THE 141 ROWS THAT CARRY A NAME WHERE THE ITEM ID SHOULD BE. Two of
   them are "SKS rifle" and "AK-pattern rifle"; eight more are "UTV /
   side-by-side" and "Golf cart". Every one of those went straight past the
   id check on the first dry run of this file, which is the only reason it
   was caught before a single lookup was spent. Same words the desk uses. */
const BLIND_WORDS = /\b(gun|guns|rifle|shotgun|pistol|revolver|firearm|carbine|muzzleloader|ar-?15|ak-?(47|pattern)|sks)\b|\b(atv|utv|side.by.side|golf cart|four.wheeler|quad|go.kart|dirt bike|moped|scooter|motorcycle|trailer)\b/i;
const blind = (cat, name) => BLIND.has(String(cat || "")) ||
  (!/^[a-z]+[0-9]+[a-z]?$/.test(String(cat || "")) &&
   (BLIND_WORDS.test(String(cat || "")) || BLIND_WORDS.test(String(name || ""))));
const rows = JSON.parse(readFileSync(join(ROOT, "prices.json"), "utf8")).rows;

/* Which rows have ever had a sale behind them. Those that have not go
   first: a row priced off nothing is worth more than a row priced off a
   six-week-old sale. */
let everSold = new Set();
try {
  const h = JSON.parse(readFileSync(join(ROOT, "tools/harvest-history.json"), "utf8")).rows;
  for (const [key, evs] of Object.entries(h))
    if (evs.some((e) => e[3] === "sold")) everSold.add(key.toLowerCase());
} catch (e) {}
const histKey = (r) => (String(r[1]) + "|" + String(r[2])).toLowerCase();

const targets = rows
  .filter((r) => !blind(r[1], r[2]))
  .map((r) => ({ key: r[0], cat: r[1], name: r[2], lo: r[3], hi: r[4], date: r[6],
                 cold: !everSold.has(histKey(r)) }))
  .sort((a, b) => (b.cold - a.cold) || String(a.date).localeCompare(String(b.date)));

/* IT WRITES AS IT GOES, AND PICKS UP WHERE IT STOPPED.
   The first full run read 355 rows and the container was restarted before
   it wrote a thing: the CSV and the log were built once, at the end, so
   325 spent lookups existed only in the console. They were recovered by
   parsing the run's own printed lines, which worked and should never have
   been necessary.
   Every row now lands in a progress file the moment it is read, one JSON
   object a line, and a run reads that file first and skips what is already
   in it. A restart costs the row it was in the middle of. */
const PROG = join(process.cwd(), "sold-pass-progress.jsonl");
const done = new Map();
try {
  for (const line of readFileSync(PROG, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try { const r = JSON.parse(line); if (r && r.key) done.set(r.key, r); } catch (e) {}
  }
} catch (e) {}
const note = (r) => {
  try { writeFileSync(PROG, JSON.stringify(r) + "\n", { flag: "a" }); } catch (e) {}
};

const todo = LIMIT ? targets.slice(0, LIMIT) : targets;
const cold = todo.filter((t) => t.cold).length;

console.log(`\n  ${rows.length} rows in the book. ${rows.length - targets.length} are guns or on wheels and are skipped.`);
console.log(`  ${targets.length} can be priced. ${targets.filter((t) => t.cold).length} have never had a sale behind them.`);
console.log(`  This run: ${todo.length} rows, ${cold} of them cold, one lookup each.`);
if (done.size) console.log(`  ${done.size} already read in an earlier attempt and will be skipped.`);
console.log("");

if (!GO) {
  console.log("  Dry run. Nothing was spent and nothing was written.");
  console.log("  Add --go to do it, --limit 25 to do a few first.\n");
  todo.slice(0, 12).forEach((t) => console.log(`    ${t.cold ? "cold" : "    "}  ${t.key.padEnd(6)} ${t.name}`));
  if (todo.length > 12) console.log(`    ... and ${todo.length - 12} more`);
  console.log("");
  process.exit(0);
}

/* ---- the run ---------------------------------------------------------- */
const got = [], skipped = [];
let spent = 0, stop = "", askRun = 0;
/* anything already read in an earlier attempt goes straight back into the
   two lists, so the files this run writes are the whole pass and not just
   the tail of it */
for (const r of done.values()) (r.why ? skipped : got).push(r);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const q25 = (v, p) => { const i = (v.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
                        return Math.round(v[lo] + (v[hi] - v[lo]) * (i - lo)); };

for (let i = 0; i < todo.length; i++) {
  const t = todo[i];
  if (done.has(t.key)) continue;              /* read in an earlier attempt */
  let out = null;
  try {
    out = await askService(t.name);
    spent++;
  } catch (e) {
    const code = (e && e.code) || String(e && e.message || e);
    /* A SPENT QUOTA IS NOT A ROW THAT FAILED. Grinding on would turn one
       real answer into three hundred identical errors and make the log
       useless for seeing which rows are genuinely thin. */
    if (code === "soldcomps_quota" || code === "soldcomps_auth" || code === "bad_token") { stop = code; break; }
    /* ASKS ON ONE ROW ARE NOT THE QUOTA RUNNING OUT, and treating them as
       such stopped the first real run dead on its first target. A Honda
       EU3000iS had "only 2 used sales in 90 days", so the service fell back
       to asking prices for that row and this file read it as the end of the
       month and wrote a file of nothing. It is a skip.
       Several in a row IS the quota, because once it is gone every row
       comes back the same way - so eight consecutive ends the run rather
       than grinding through four hundred identical answers. */
    if (code === "asking_only") {
      askRun++;
      const why = (e && e.why) || "no sold prices, only asks";
      const row = { ...t, why };
      skipped.push(row); note(row);
      console.log(`  skip  ${t.key} ${t.name} — ${why}`);
      /* EIGHT IN A ROW IS AN AISLE, NOT A SPENT MONTH, and guessing cost
         375 rows. The first full run stopped at 52 of 427 on this counter:
         Husqvarna 450, Echo CS-400, CS-590, Stihl FS 56, FS 131, SRM-225,
         BR 800 - "0 used sales in 90 days" one after another. eBay barely
         has a used chainsaw market. The rows are ordered so that similar
         things sit together, so a thin aisle always arrives as a run.
         A control query settles it instead of a threshold. If something
         that definitely had sold prices an hour ago still has them, the
         month is fine and the run carries on; if it has gone to asks too,
         the quota really is gone and stopping is right. */
      if (askRun >= 8) {
        process.stdout.write("  ...eight running. Checking whether the month is spent: ");
        let alive = false;
        try { await askService(CONTROL); alive = true; } catch (e2) {}
        console.log(alive ? "no, still answering. Carrying on.\n" : "yes. Stopping.\n");
        spent++;
        if (!alive) { stop = "soldcomps_quota"; break; }
        askRun = 0;
      }
      continue;
    }
    const row = { ...t, why: code };
    skipped.push(row); note(row);
    console.log(`  skip  ${t.key} ${t.name} — ${code}`);
    continue;
  }

  askRun = 0;
  /* Parts, lots and the wrong model, dropped the same way the service
     drops them for the desk. */
  const comps = (out.comps || []).filter((c) => c.fit !== "part" && c.fit !== "lot" && c.fit !== "wrong");
  const vals = comps.map((c) => Math.round(c.price)).filter((n) => n > 0).sort((a, b) => a - b);
  if (vals.length < 4) {
    const row = { ...t, why: `only ${vals.length} used sale(s) in 90 days, need 4` };
    skipped.push(row); note(row);
    console.log(`  skip  ${t.key} ${t.name} — ${vals.length} sales`);
  } else {
    const lo = q25(vals, 0.25), hi = q25(vals, 0.75), med = q25(vals, 0.5);
    const was = (t.lo + t.hi) / 2, now = (lo + hi) / 2;
    const move = was > 0 ? Math.round((now - was) / was * 100) : 0;
    /* ONE NAME, MORE THAN ONE THING - the same rule the gun reader uses.
       A row whose middle half spans more than two to one is a family, not
       a price, and it is reported rather than applied. */
    const wide = lo > 0 && hi / lo > 2;
    const row = { ...t, newLo: lo, newHi: hi, med, n: vals.length, move, wide,
                  newStock: (out.skipped && out.skipped.newStock) || 0 };
    got.push(row); note(row);
    console.log(`  ${wide ? "WIDE" : "sold"}  ${t.key} ${t.name} — $${lo}-$${hi} off ${vals.length}` +
                ` (book $${t.lo}-$${t.hi}, ${move >= 0 ? "+" : ""}${move}%)` +
                (wide ? "   <-- held back" : ""));
  }
  if (i < todo.length - 1) await sleep(400);
}

/* ---- what it wrote ----------------------------------------------------- */
const today = new Date().toISOString().slice(0, 10);
const out = (ext) => join(process.cwd(), `sold-pass-${today}.${ext}`);
const firm = got.filter((g) => !g.wide), held = got.filter((g) => g.wide);
const esc = (s) => /[",\n]/.test(String(s)) ? '"' + String(s).replace(/"/g, '""') + '"' : String(s);

writeFileSync(out("csv"), ["Key,Item,Your low,Your high"]
  .concat(firm.map((g) => [g.key, g.name, g.newLo, g.newHi].map(esc).join(","))).join("\n") + "\n");

const L = [];
L.push(`# Sold prices read ${today}`, "");
L.push(`Read ${got.length} of ${todo.length}. Skipped ${skipped.length}. In the CSV: ${firm.length}.`,
       `Lookups spent: ${spent}.`, "");
L.push("These are SOLD PRICES. What the thing actually went for on eBay in the",
       "last 90 days, used condition only, through SoldComps. Not asking prices.", "");
if (stop) L.push(`## IT STOPPED EARLY — ${stop}`, "",
  stop === "soldcomps_quota"
    ? "The month's sold-price lookups are gone: a control query that had sales behind it an hour ago came back as asks too. What is below was read properly and can be applied; everything else keeps its old date."
    : "The key was refused. Nothing below this point was read.", "");
if (held.length) {
  L.push("## Held back — one name, more than one thing", "",
    "Wider than two to one, which no single used item is. Not in the CSV.", "",
    "| key | item | book | read | off how many | spread |", "|---|---|---|---|---|---|");
  held.forEach((g) => L.push(`| ${g.key} | ${g.name} | $${g.lo}-$${g.hi} | $${g.newLo}-$${g.newHi} | ${g.n} | ${(g.newHi / g.newLo).toFixed(1)}x |`));
  L.push("");
}
const big = firm.filter((g) => Math.abs(g.move) >= 25).sort((a, b) => Math.abs(b.move) - Math.abs(a.move));
if (big.length) {
  L.push("## Moved 25% or more — look at these first", "", "| key | item | book | read | off how many | move |", "|---|---|---|---|---|---|");
  big.forEach((g) => L.push(`| ${g.key} | ${g.name} | $${g.lo}-$${g.hi} | $${g.newLo}-$${g.newHi} | ${g.n} | ${g.move >= 0 ? "+" : ""}${g.move}% |`));
  L.push("");
}
L.push("## Everything read", "", "| key | item | book | read | off how many | new stock dropped | move |", "|---|---|---|---|---|---|---|");
got.forEach((g) => L.push(`| ${g.key} | ${g.name} | $${g.lo}-$${g.hi} | $${g.newLo}-$${g.newHi} | ${g.n} | ${g.newStock} | ${g.move >= 0 ? "+" : ""}${g.move}% |`));
L.push("");
if (skipped.length) {
  L.push("## Skipped, and why", "", "| key | item | why |", "|---|---|---|");
  skipped.forEach((s) => L.push(`| ${s.key} | ${s.name} | ${s.why} |`));
  L.push("");
}
writeFileSync(out("md"), L.join("\n"));

console.log(`\n  read ${got.length} of ${todo.length}, ${spent} lookups spent`);
console.log(`  ${out("csv")}`);
console.log(`  ${out("md")}`);
if (stop) console.log(`\n  STOPPED EARLY: ${stop}. Read the log before applying anything.`);
console.log("");
process.exit(stop ? 1 : 0);
