/* The merge can push straight to main now, so the thing that decides
   whether a run is sane has to be tested like anything else that reaches
   the counter. Builds fake findings against the REAL prices.json and
   checks the breaker stops what it should and passes what it should. */
import { readFileSync, writeFileSync, copyFileSync, existsSync, unlinkSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { ELEC_PART } from "../server/ebay.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PRICES = join(ROOT, "prices.json");
const TMP = mkdtempSync(join(tmpdir(), "pdmerge-"));
const pj = JSON.parse(readFileSync(PRICES, "utf8"));
const SAFE = join(TMP, "prices.original.json");
copyFileSync(PRICES, SAFE);
/* A merge writes tools/price-changes.md. Snapshot it BEFORE anything runs -
   snapshotting later catches a report one of these tests just wrote, and
   the fixture gets left in the repo. */
const REPORT = join(ROOT, "tools/price-changes.md");
const reportBefore = existsSync(REPORT) ? readFileSync(REPORT, "utf8") : null;
const restoreReport = () => {
  if (reportBefore === null) { if (existsSync(REPORT)) unlinkSync(REPORT); }
  else writeFileSync(REPORT, reportBefore);
};
/* AND RESTORE IT NO MATTER HOW THIS ENDS. There were three restoreReport()
   calls, placed after the three blocks that were known to merge, and a
   block added later merged again and restored nothing - so running the
   suite left tools/price-changes.md overwritten with a fixture and the
   real 24 Sep record gone from the working tree. It showed up as 226
   deleted lines in an unrelated commit. A test does not get to edit a
   record the shop keeps; on exit, by any path, the file goes back. */
process.on("exit", restoreReport);

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ok    " + m); } else { fail++; console.log("  FAIL  " + m); } };

const BLIND = new Set(["g1","g2","g3","g4","g5","g6","g7","g8","g9","g10","r1","r2","r3",
  "e1","p1","p2","p3","p4","p5","p6","p7","h9","t5","t6","t7","a2","a3","a4","a6","a7",
  "f1","f2","f3","f4","f5","f6","j3"]);
const BLIND_NAME = /\b(shotgun|rifle|pistol|revolver|muzzleloader|ar-?15|ak-?pattern|sks|atv|utv|side-?by-?side|golf cart|dirt bike|four wheeler|riding mower|zero-?turn|push mower)\b/i;
const mergeable = () => pj.rows.filter((r) => {
  const ref = String(r[1]).split("|")[0];
  return !BLIND.has(ref) && !BLIND_NAME.test(r[2]) && !BLIND_NAME.test(ref)
    && r[3] > 0 && r[4] / r[3] < 3;
});
function findings(mult, count, from = 0) {
  const f = {};
  mergeable().slice(from, from + count).forEach((r) => {
    const m = typeof mult === "function" ? mult(r) : mult;
    f[r[1] + "|" + r[2]] = { id: r[0], ref: r[1], name: r[2],
      lo: Math.max(1, Math.round(r[3] * m)), hi: Math.max(1, Math.round(r[4] * m)),
      n: 12, conf: r[5], date: "2026-01-01", src: "https://www.ebay.com", note: "test" };
  });
  const p = join(TMP, "f" + Math.random().toString(36).slice(2) + ".json");
  writeFileSync(p, JSON.stringify({ found: f }));
  return p;
}
function run(out, extra = []) {
  try {
    const stdout = execFileSync(process.execPath, [join(ROOT, "tools/harvest.js"), "--merge", "--out", out, ...extra],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return { code: 0, out: stdout };
  } catch (e) { return { code: e.status, out: String(e.stdout || "") + String(e.stderr || "") }; }
}
const untouched = () => readFileSync(PRICES, "utf8") === readFileSync(SAFE, "utf8");
const restore = () => { copyFileSync(SAFE, PRICES); const b = PRICES + ".bak"; if (existsSync(b)) unlinkSync(b); };

console.log("\nthe merge circuit breaker\n");

let r = run(findings(0.45, 30));
ok(r.code === 2, "a run that halves 30 rows is stopped");
ok(untouched(), "  and prices.json is not written");
restore();

/* A row collapsing to a fifth of its OWN last measured price. The band
   now checks a model against its own row rather than its category's base
   - a Martin D-28 at $2,600 is not mad, it is a Martin - so a collapse
   like this is caught by the band and that one row is held while the rest
   of the run goes through. Which mechanism catches it matters less than
   the two things that must always be true: the bad figure is not written,
   and the run says so out loud. */
r = run(findings(0.2, 4));
ok(/held back as wild/.test(r.out) || r.code === 2,
   "a single row falling to a fifth is refused — "
   + (r.code === 2 ? "the breaker stopped the run" : (r.out.match(/\d+ held back as wild/) || [""])[0]));
ok(!JSON.parse(readFileSync(PRICES, "utf8")).rows
     .some((row, i) => i < 4 && row[3] === Math.max(1, Math.round(pj.rows[i][3] * 0.2))),
   "  and the collapsed figure is not written");
restore();

/* This used to assert that one row quadrupling halts the whole run, and it
   did - because the model lane trusted a `wild` flag written at lookup
   time, and a synthetic finding carries none, so a mad row sailed past the
   band and was caught further down by the circuit breaker. The band is
   recomputed on both lanes now, which is what the file's own header always
   said it did, so the mad row is held back by name and the good rows
   beside it still merge. That is the stronger outcome, not the weaker one:
   nothing bad is written either way, and one bad row no longer costs a
   whole run. The breaker still guards what it is for - many rows moving
   together - which the test above this one covers. */
r = run(findings(4, 3));
ok(r.code === 2 || /held back as wild/.test(r.out),
   "a single row quadrupling is refused too — "
   + (r.code === 2 ? "the breaker stopped the run" : "the band held it"));
ok(!JSON.parse(readFileSync(PRICES, "utf8")).rows
     .some((row) => mergeable().slice(0, 3).some((src) => src[0] === row[0] && row[3] === Math.round(src[3] * 4))),
   "  and the quadrupled figure is not written");
restore();

r = run(findings(1.03, 30));
ok(r.code === 0, "a run that moves 30 rows by 3% goes through");
ok(!untouched(), "  and prices.json is written");
restore();

r = run(findings(0.45, 30), ["--force"]);
ok(r.code === 0, "--force merges what the breaker objected to");
restore();

r = run(findings((x) => 1.03, 30));
ok(/rows/.test(r.out), "the merge still reports what it did");
restore();

console.log("\nthe change report\n");

/* a realistic week: small drift on most, two big movers, one new row */
const mixed = {};
mergeable().slice(0, 20).forEach((r, i) => {
  const m = i < 2 ? 1.34 : 1 + ((i % 7) - 3) / 100;
  mixed[r[1] + "|" + r[2]] = { id: r[0], ref: r[1], name: r[2],
    lo: Math.round(r[3] * m), hi: Math.round(r[4] * m),
    n: i < 2 ? 9 : 20, conf: r[5], date: "2026-01-01", basis: "asking",
    src: "https://www.ebay.com", note: "t" };
});
mixed["h1|Zzz Test Scope"] = { ref: "h1", name: "Zzz Test Scope", lo: 100, hi: 150, n: 14,
  conf: "m", date: "2026-01-01", basis: "asking", note: "t" };
const mixedPath = join(TMP, "mixed.json");
writeFileSync(mixedPath, JSON.stringify({ found: mixed }));

r = run(mixedPath);
ok(r.code === 0, "a mixed week merges");
const rep = existsSync(REPORT) ? readFileSync(REPORT, "utf8") : "";
ok(/^# Price changes/m.test(rep), "  a report is written");
ok(/Worth a look/.test(rep), "  it has a 'worth a look' section");
ok(/\*\*\+34%\*\*/.test(rep), "  the 34% movers are called out as big");
ok(/## Ordinary drift/.test(rep), "  small drift is listed separately");
ok(/Zzz Test Scope/.test(rep), "  a new row is reported as new");
ok(/asking/.test(rep), "  it says the prices are asks");
const lookIdx = rep.indexOf("Worth a look"), driftIdx = rep.indexOf("Ordinary drift");
ok(lookIdx > 0 && driftIdx > lookIdx, "  the big movers come before the small ones");
restore();
restoreReport();

ok(untouched(), "prices.json is back exactly as it started");
ok(existsSync(REPORT) === (reportBefore !== null), "the test leaves no report behind");
/* A PRICE-BOOK ROW CANNOT TRAVEL AS A MODEL ROW.
   The one-offs are the generic kind of thing - "Wheelbarrow", "Grease gun"
   - and their names carry no model number. Both routes a measured price
   normally takes to the counter, mpAuto and harvFind, refuse to pin
   without a token containing a DIGIT, because a model number is the one
   part of a name that cannot be coincidence. So harvesting these into the
   model list would have paid for 166 lookups and thrown every one away.
   They travel in prices.json's "book" map instead. */
console.log("\n  a one-off lands in the book map, not the model list");
{
  const tmp = join(tmpdir(), "bookmerge-" + Date.now() + ".json");
  const before = JSON.parse(readFileSync(PRICES, "utf8"));
  writeFileSync(tmp, JSON.stringify({ updated: "2026-09-23", found: {
    "Wheelbarrow|Wheelbarrow": { ref: "Wheelbarrow", name: "Wheelbarrow",
      lo: 55, hi: 85, n: 14, conf: "m", date: "2026-09-23", basis: "sold" },
    "Leupold VX-Freedom|x": { ref: "h1", name: "Leupold VX-Freedom",
      lo: 160, hi: 230, n: 9, conf: "m", date: "2026-09-23", basis: "sold" },
  }}));
  let out = "";
  try { out = execFileSync("node", [join(ROOT, "tools/harvest.js"), "--merge", "--out", tmp],
                           { cwd: ROOT, encoding: "utf8" }); } catch (e) { out = String(e.stdout || e); }
  const after = JSON.parse(readFileSync(PRICES, "utf8"));
  ok(after.book && after.book["Wheelbarrow"] === 70,
     "the wheelbarrow lands in the book map at the mid of 55-85 — " + JSON.stringify(after.book));
  ok(after.rows.length === before.rows.length,
     "  and adds no row to the model list — " + before.rows.length + " → " + after.rows.length);
  ok(!after.rows.some(r => r[2] === "Wheelbarrow"),
     "  there is no 'Wheelbarrow' row among the models");
  const shot = after.rows.find(r => r[2] === "Leupold VX-Freedom");
  ok(shot && shot[3] === 160 && shot[4] === 230,
     "  while an ordinary model row still goes where it always did — " + (shot ? shot[3] + "-" + shot[4] : "MISSING"));
  const report = readFileSync(join(ROOT, "tools/price-changes.md"), "utf8");
  ok(/One-off rows/.test(report) && /Wheelbarrow/.test(report),
     "  and the change report gives the one-offs their own section");
  /* put everything back */
  writeFileSync(PRICES, JSON.stringify(before, null, 0));
  try { unlinkSync(PRICES + ".bak"); } catch (e) {}
  try { unlinkSync(tmp); } catch (e) {}
  const restored = JSON.parse(readFileSync(PRICES, "utf8"));
  /* This used to assert prices.json carried NO book map at all, which was
     only true while no one-off had ever been priced. The electronics
     harvest gave real figures to "Wireless earbuds", "Monitor - 27in" and
     the rest, so an absent book map is no longer the resting state - and an
     assertion that only holds on an empty shelf tests nothing. Compare it
     with what was there before the block instead. */
  ok(JSON.stringify(restored.book || null) === JSON.stringify(before.book || null)
     && restored.rows.length === before.rows.length,
     "prices.json is back exactly as it started");
}

/* A DRY RUN OF ALL 166 ONE-OFFS FOUND TWO HOLES. Both are here so they
   stay shut.
   The band that refuses an absurd row was computed during the LOOKUP, and
   the merge simply trusted the flag in the findings file. A merge can be
   run against a file from another day, another branch, or a version of
   this script from before the price book had a band at all - which is how
   a fabricated run put a $600 e-bike in at $2,583. The merge is the last
   gate before the counter, so it checks for itself now. */
console.log("\n  the merge re-checks the band itself");
{
  const tmp = join(TMP, "bookwild.json");
  /* no `wild` flag on either - exactly what an older findings file looks like */
  writeFileSync(tmp, JSON.stringify({ updated: "2026-09-23", found: {
    "E-bike|E-bike":   { ref: "E-bike", name: "E-bike", lo: 2100, hi: 3100,
                         n: 12, conf: "m", date: "2026-09-23", basis: "sold" },
    "Blender|Blender": { ref: "Blender", name: "Blender", lo: 26, hi: 38,
                         n: 11, conf: "m", date: "2026-09-23", basis: "sold" },
  }}));
  let out = "";
  try { out = execFileSync(process.execPath, [join(ROOT, "tools/harvest.js"), "--merge", "--out", tmp],
                           { cwd: ROOT, encoding: "utf8" }); } catch (e) { out = String(e.stdout || e); }
  const bk = JSON.parse(readFileSync(PRICES, "utf8")).book || {};
  ok(bk["E-bike"] === undefined,
     "a $600 e-bike coming back at $2,600 is refused, flag or no flag — " + JSON.stringify(bk["E-bike"]));
  ok(bk["Blender"] === 32, "  while a sane row beside it still lands — " + JSON.stringify(bk["Blender"]));
}

/* The book figure is the median, not the midpoint of a skewed band.
   Portable AC came back $200-$749 with median $224; (lo+hi)/2 wrote $475. */
console.log("\n  a one-off book figure is the median");
{
  const tmp = join(TMP, "bookmed.json");
  writeFileSync(tmp, JSON.stringify({ updated: "2026-12-23", found: {
    "Blender|Blender": { ref: "Blender", name: "Blender", lo: 26, hi: 38, med: 29,
                         n: 11, conf: "m", date: "2026-12-23", basis: "sold" },
  }}));
  let out = "";
  try { out = execFileSync(process.execPath, [join(ROOT, "tools/harvest.js"), "--merge", "--out", tmp],
                           { cwd: ROOT, encoding: "utf8" }); } catch (e) { out = String(e.stdout || e); }
  const bk = JSON.parse(readFileSync(PRICES, "utf8")).book || {};
  ok(bk["Blender"] === 29, "median 29 is stored, not the midpoint 32 — " + JSON.stringify(bk["Blender"]));
  restore(); restoreReport();
}

console.log("\n  a spread of 3.0 or wider is held back");
{
  const tmp = join(TMP, "spread.json");
  const before = JSON.parse(readFileSync(PRICES, "utf8"));
  const charge = before.rows.find(r => r[2] === "JBL Charge 5");
  writeFileSync(tmp, JSON.stringify({ updated: "2026-12-23", found: {
    "e6|JBL Charge 5": { ref: "e6", name: "JBL Charge 5", lo: 60, hi: 300, med: 100,
                         n: 14, conf: "h", date: "2026-12-23", basis: "sold" },
    "e6|JBL Charge 4": { ref: "e6", name: "JBL Charge 4", lo: 45, hi: 65, med: 55,
                         n: 25, conf: "h", date: "2026-12-23", basis: "sold" },
  }}));
  let out = "";
  try { out = execFileSync(process.execPath, [join(ROOT, "tools/harvest.js"), "--merge", "--out", tmp],
                           { cwd: ROOT, encoding: "utf8" }); } catch (e) { out = String(e.stdout || e); }
  const after = JSON.parse(readFileSync(PRICES, "utf8"));
  const chargeAfter = after.rows.find(r => r[2] === "JBL Charge 5");
  const charge4 = after.rows.find(r => r[2] === "JBL Charge 4");
  ok(charge && chargeAfter && chargeAfter[3] === charge[3] && chargeAfter[4] === charge[4],
     "Charge 5 at $60-$300 (spread 5.0) is not written — " + (chargeAfter ? chargeAfter[3] + "-" + chargeAfter[4] : "MISSING"));
  ok(/held back as mixed|mixed/.test(out), "  and the merge says the search was mixed");
  ok(charge4 && charge4[3] === 45 && charge4[4] === 65,
     "  while Charge 4 at $45-$65 still lands — " + (charge4 ? charge4[3] + "-" + charge4[4] : "MISSING"));
  restore(); restoreReport();
}

console.log("\n  sibling names update together");
{
  const tmp = join(TMP, "sib.json");
  writeFileSync(tmp, JSON.stringify({ updated: "2026-12-23", found: {
    "e5|PlayStation 5 disc": { ref: "e5", name: "PlayStation 5 disc", lo: 410, hi: 450, med: 430,
                               n: 12, conf: "h", date: "2026-12-23", basis: "sold",
                               note: "12 eBay sales in the last 90 days" },
    "Gaming laptop|Lenovo Legion 5 15": { ref: "Gaming laptop", name: "Lenovo Legion 5 15",
                               lo: 470, hi: 520, med: 500, n: 8, conf: "h", date: "2026-12-23", basis: "sold",
                               note: "8 eBay sales in the last 90 days" },
    "h4|Spypoint Flex": { ref: "h4", name: "Spypoint Flex", lo: 40, hi: 55, med: 48,
                               n: 6, conf: "m", date: "2026-12-23", basis: "sold",
                               note: "6 eBay sales in the last 90 days" },
  }}));
  try { execFileSync(process.execPath, [join(ROOT, "tools/harvest.js"), "--merge", "--out", tmp],
                     { cwd: ROOT, encoding: "utf8" }); } catch (e) {}
  const after = JSON.parse(readFileSync(PRICES, "utf8"));
  const ps5 = after.rows.filter(r => /playstation 5 \(?disc\)?/i.test(r[2]));
  const legion = after.rows.filter(r => r[2] === "Lenovo Legion 5 15");
  const flex = after.rows.filter(r => /^spypoint flex( \(base\))?$/i.test(r[2]));
  ok(ps5.length >= 2 && ps5.every(r => r[3] === 410 && r[4] === 450),
     "PlayStation 5 disc and PlayStation 5 (disc) both take the new band — " + ps5.map(r => r[2] + " " + r[3] + "-" + r[4]).join("; "));
  ok(legion.length >= 2 && legion.every(r => r[3] === 470 && r[4] === 520),
     "  both Legion 5 15 rows take the same band — " + legion.map(r => r[1] + " " + r[3] + "-" + r[4]).join("; "));
  ok(flex.length === 1 && flex[0][2] === "Spypoint Flex (base)" && flex[0][3] === 40,
     "  Spypoint Flex updates the existing (base) row and does not add a second — " + flex.map(r => r[2]).join(", "));
  restore(); restoreReport();
}

/* The one-offs were rewritten in their own lane and never reached the
   breaker's list, so a run could rewrite 153 price-book rows - four of them
   past 4x - and exit 0 having seen nothing. They reach the counter through
   the same screens as every other price. */
console.log("\n  the breaker counts the one-offs");
{
  const APP = readFileSync(join(ROOT, "app.js"), "utf8");
  const i = APP.indexOf("const PRICEBOOK=["), j = APP.indexOf("[", i);
  let d = 0, end = j;
  for (let k = j; k < APP.length; k++) {
    if (APP[k] === "[") d++;
    else if (APP[k] === "]" && --d === 0) { end = k; break; }
  }
  const PB = new Function("return " + APP.slice(j, end + 1))();
  /* every one-off jumping about 80% - the shape of a broken search, not a market */
  const found = {};
  for (const e of PB) {
    const mid = e[1] * 1.8;
    found[e[0] + "|" + e[0]] = { ref: e[0], name: e[0], lo: Math.round(mid * 0.9),
      hi: Math.round(mid * 1.1), n: 12, conf: "m", date: "2026-09-23", basis: "sold" };
  }
  const tmp = join(TMP, "bookbreak.json");
  writeFileSync(tmp, JSON.stringify({ updated: "2026-09-23", found }));
  /* "Nothing was written" used to mean "prices.json has no book map", which
     held only while no one-off had ever been priced. It carries real ones
     now, so the check is that the refusal left the map exactly as it
     found it. */
  const bookBefore = JSON.stringify(JSON.parse(readFileSync(PRICES, "utf8")).book || null);
  let code = 0, out = "";
  try { out = execFileSync(process.execPath, [join(ROOT, "tools/harvest.js"), "--merge", "--out", tmp],
                           { cwd: ROOT, encoding: "utf8" }); }
  catch (e) { code = e.status; out = String(e.stdout || "") + String(e.stderr || ""); }
  ok(code === 2, "a run where every one-off jumps 80% is refused — exit " + code);
  ok(/moved more than 60%/.test(out), "  and it says why — " + (out.match(/.*moved more than 60%.*/) || [""])[0].trim());
  ok(JSON.stringify(JSON.parse(readFileSync(PRICES, "utf8")).book || null) === bookBefore,
     "  and nothing was written");
  restore(); restoreReport();
}

/* A TELEVISION IS NOT A TELEVISION STAND.
   The parts vocabulary was all small-engine - carburettors, sprockets,
   deck belts - because outdoor power is where it was first measured, and
   nothing extended it when electronics arrived. An LG C2, a $700 set,
   came back as eight parts at $30-$140 and one real TV at $350, and none
   of the parts were recognised; it was reported as "eBay can't price a
   television". These nineteen titles are real, pulled off the live search
   on 23 Sep, and they include the traps: a real laptop says "Screen
   Defect", "SCREEN ISSUE" and "NO LCD", and a real television says "w/
   Stand" where a part says "TV Stand". Matching bare "screen", "lcd" or
   "panel" would throw the machines away with the parts. */
console.log("\n  the parts filter knows an electronics part when it sees one");
{
  const ITEMS = [
    'Samsung TU7000 55" LED 1080p FHD Flat Screen TV w/ Stand - Black',
    'Samsung UN55TU7000FXZA 55in LED 4K 2160p Smart TV, Black HDMI USB',
    '55" Class TU7000 Crystal UHD 4K Smart TV',
    'Samsung 55" TU7000 4K UHD Smart TV (Model UN55TU7000FXZA) With Remote And Feet',
    '55\u201d LG C2 OLED TV',
    'Apple MacBook Air M1 13in Laptop 8GB RAM 128GB SSD Silver (2020)',
    'Apple MacBook Air 13in M1 2020 [8GB/256GB] Space Gray - Screen Defect - READ',
    'Dell XPS 9320 Core i7-1260P 3.76GHz 32GB RAM NO HDD NO OS NO LCD',
    'Dell XPS 13 9310 Core i7-1165G7 2.8GHz 16GB RAM NO SSD 13.4" UHD+ Touch READ',
    'Dell XPS 9320 13.4" i7-1270p 16GB 1TB SCREEN ISSUE',
    'Minn Kota Endura C2 Trolling Motor 34 lbs Thrust 12V Transom Mount',
    'Minn Kota Endura C2 30 trolling motor with battery, charger, case',
    'The Minn Kota Endura 30 lb thrust trolling motor Tested And Working',
    'GoPro HERO11 Black Action Camera and Max Lens Mod',
    'GoPro 8 black Hero Waterproof Camera & Accessories',
    'MINN KOTA ENDURA C2 55 36\" TRANSOM MOUNT 1352255',
    'Minn Kota 1352240 Trolling Motor Endura C2 40 lbs thrust',
    'USED/CLEAN 5-SPEED MINN KOTA BOAT MOTOR/ENDURA C2 GREAT/12VOLT',
    /* The traps. A generator with a "Good Battery" is a generator; a
       camera sold "w/ Battery/Multi Battery Charger/Case" is a camera;
       "Camera, Battery, SD Card" is a camera. Only a loose OEM battery
       is a battery. */
    'Honda EU2200i Gas Powered Generator/ Inverter',
    'Honda EU3000iS 3000W Inverter Gasoline Generator Good Battery Free',
    'GoPro HERO11 Black w/ Battery/Multi Battery Charger/Case - Excellent',
    'GoPro Mission 1 PRO (Camera, Battery, SD Card)',
  ];
  const PARTS_T = [
    'LG OLED55C2AUA TV Stand Base W/Screws (UP 3)',
    'LG OLED55C2PUA/PUB Main Board (No Issues)',
    'LG OLED 55" & 65" TV STAND FOR MODELS OLED65C2PUA & OLED55C2PUA W/SCREWS',
    'LG OLED55C2 OLED65C2 OLED48C3 TV Stand Base Plate MAM660004Pre-Owned',
    'LG  OLED55C2PUA OLED55C3PUA  T-CON BOARD  6870C-0908B  6972B',
    'LG OLED55/65C2 Stand Base for 65" TV Black Silver MAM660004',
    'LG OLED 55/65C2 Base Front Stand MAM660004 Titanium Gray - No Screws',
    'LG OLED 55/65 C2  Stand Base (OEM)  - No Screws',
    'LG OLED65C2PUA LOUDSPEAKER Speakers Set Left and Right',
    /* Outdoor power and the water: a trimmer's control handle, a
       throttle rod, a trolling motor's control box, its propeller, its
       main wire. These were filed as "asking prices, thin market" - a
       $400 Stihl FS 131 reading $15-$36 - when they are simply not the
       machine. */
    'Stihl FS131 FS111 FS91 OEM Control Handle',
    'Genuine Used Stihl FS 91 FS 111 FS 131  Throttle Rod And Linkage',
    'Used Minn Kota Endura C2 50lb Head Control Box',
    'Minn Kota Endura C2 30 Lb Thrust Trolling Motor - Blade Propeller',
    'Minn Kota Endura C2 40 36" Main Wire For Model 1352240',
    'Genuine Used Stihl FS 91 FS 111 FS 131 Clutch Assembly',
    'Minn Kota Endura 50lb Tiller Handle',
    'Minn Kota Endura C2 30lb thrust - top and bottom Control cover',
    /* Generators and cameras: the pollution is a parallel cable kit, a
       fuel valve, a cooling fan, a wheel kit, an ECU, a control panel,
       a loose camera battery. */
    'Honda Parallel Cable Kit 08E93-Z37-001AH EU2200i EU2000i Generator',
    '2025 Honda EU2200I Fuel Valve Switch',
    'Honda EU2200I 2,200w Portable Inverter Generator FAN',
    'All-Terrain Wheel Kit for Honda Generator EU3000is Solid Never Flat',
    'Honda EU3000IS Generator Cdi Ecu Ecm Computer',
    'Honda EU3000IS 3000IS Generator OEM Control Panel - Nice! - Ready',
    'GoPro SPJB1B OEM Battery HERO8 HERO7 HERO6 HERO5 Black 1220mAh Tested',
  ];
  const keptItems = ITEMS.filter(t => !ELEC_PART.test(t));
  const caughtParts = PARTS_T.filter(t => ELEC_PART.test(t));
  ok(keptItems.length === ITEMS.length,
     "every real television and laptop survives — " + keptItems.length + "/" + ITEMS.length
     + (keptItems.length === ITEMS.length ? "" : ", LOST: "
        + ITEMS.filter(t => ELEC_PART.test(t)).join(" | ")));
  ok(caughtParts.length === PARTS_T.length,
     "  and every stand, board and speaker set is caught — " + caughtParts.length + "/" + PARTS_T.length
     + (caughtParts.length === PARTS_T.length ? "" : ", MISSED: "
        + PARTS_T.filter(t => !ELEC_PART.test(t)).join(" | ")));
  ok(!ELEC_PART.test("Dell XPS 9320 13.4\" i7 16GB 1TB SCREEN ISSUE")
     && !ELEC_PART.test("MacBook Air M1 - Screen Defect - READ"),
     "  a broken screen is still a laptop, not a screen");
}

ok(untouched(), "prices.json is back exactly as it started after the one-off tests");
ok(existsSync(REPORT) === (reportBefore !== null), "  and no report is left behind");

/* THE EXPENSIVE PATH HAS TO BE ASKED FOR.
   --via claude searches the open web on Opus 5, one call per pass per
   target. A run on 21 Sep cost $43.77 against a banner that had estimated
   $0.02 a lookup. Nothing between the flag and the bill. It now refuses to
   start without a target limit and a dollar budget, neither defaulted -
   a path that spends money should not be reachable by forgetting a flag. */
console.log("\n  the money path refuses an unbounded run");
{
  /* THE QUEUE IS MADE UP HERE, NOT READ FROM THE REAL ONE.
     These used to run against tools/harvest.json, so they only held while
     the real backlog was big. Once every item had a price the queue was
     empty, four of them went red, and a red check stops the weekly update.
     That was the state of the code on Monday 28 Dec. An empty memory file makes every
     item outstanding on any day.
     And the token is taken away: with a short real queue, the "--go" below
     was not refused, and with a live token it would have bought lookups. */
  const EMPTY = join(TMP, "empty-memory.json");
  writeFileSync(EMPTY, JSON.stringify({ found: {} }));
  const env = {...process.env, PAWN_TOKEN: "", PAWN_SERVER: "http://127.0.0.1:9"};
  const run = (args) => {
    try { return {code: 0, out: execFileSync(process.execPath,
      [join(ROOT, "tools/harvest.js"), ...args, "--out", EMPTY], {cwd: ROOT, encoding: "utf8", env})}; }
    catch (e) { return {code: e.status, out: String(e.stdout || "") + String(e.stderr || "")}; }
  };
  const bare   = run(["--via", "claude", "--go"]);
  const noSpend= run(["--via", "claude", "--limit", "5", "--go"]);
  const noLimit= run(["--via", "claude", "--spend", "2", "--go"]);
  ok(bare.code === 2 && /--limit/.test(bare.out) && /--spend/.test(bare.out),
     "--via claude --go alone is refused, and says what it needs");
  ok(noSpend.code === 2 && /--spend/.test(noSpend.out), "  a limit without a budget is still refused");
  ok(noLimit.code === 2 && /--limit/.test(noLimit.out), "  a budget without a limit is still refused");
  ok(/43\.77/.test(bare.out), "  and it names what the unguarded run actually cost");

  /* A dry run must stay free whatever the flags say. */
  const dry = run(["--via", "claude", "--limit", "5", "--spend", "2"]);
  ok(dry.code === 0 && /Nothing was searched and nothing was spent/.test(dry.out),
     "without --go it is still a dry run, spending nothing");
  ok(/\$0\.12|about \$1\.20/.test(dry.out),
     "  the estimate is the measured $0.12 a lookup, not the old $0.02 — "
     + (dry.out.match(/Rough cost.*/) || [""])[0].trim());

  /* and the free path must not have been dragged into the gate */
  const free = run(["--limit", "3"]);
  ok(free.code === 0 && /SoldComps quota/.test(free.out),
     "the eBay path still needs no flags; the cost is SoldComps quota");

  /* AND THE FREE PATH IS NOT ACTUALLY FREE.
     eBay's API costs nothing, but every lookup goes through SoldComps -
     2,000 requests a month on the $9 plan, shared with the desk's own live
     lookups. On 24 Sep the backlog was 418 targets: 836 requests, 42% of
     the month, reachable by typing --go and nothing else. The weekly
     Routine runs unattended and pushes to main, so "the model will read
     the manual and cap it" is not a control. This is. */
  const big = run(["--go"]);
  ok(big.code === 2 && /targets are outstanding/.test(big.out),
     "a big unbounded --go on the free path is refused too");
  ok(/--limit 150/.test(big.out) && /--all/.test(big.out),
     "  and it names both ways to say the size out loud");
  ok(/% of the 2,000 a month/.test(big.out),
     "  and says what the run would cost as a share of the month");
  /* The two guards must not answer each other's question: --via claude is
     a money question and has to get the money answer. */
  ok(/--spend/.test(bare.out) && !/% of the 2,000 a month/.test(bare.out),
     "  the money path still gets the money refusal, not the quota one");
}


/* WHAT IT USED TO BE WORTH.
   A book row holds ONE price and a re-harvest overwrites it, so the desk
   has never been able to say whether a thing is falling or flat - and
   those are different loans. A 60-day ticket on a phone shedding 5% a
   month is not the bet a drill is. The gold page already reasons this way:
   a loan prices off the LOWER of spot and the 90-day average, so a peak
   cannot size a ticket that outlives it. Goods deserve the same and have
   never had the data to do it with.
   Recording costs no lookups. It is worth nothing today and everything in
   three months, which is why it starts now. */
console.log("\n  the book remembers what a thing used to be worth");
{
  const harv = readFileSync(join(ROOT, "tools/harvest.js"), "utf8");
  ok(/-history\.json/.test(harv), "a merge writes the history file");
  ok(/last\[1\] === r\[3\] && last\[2\] === r\[4\]/.test(harv),
     "  one entry per CHANGE, not one per run");
  ok(/at\.length > 24/.test(harv), "  and it is bounded, not a growing file forever");
  ok(/String\(OUT\)\.replace/.test(harv),
     "  and it follows --out, so a test merge cannot write the real history");
  ok(/at\.sort\(/.test(harv),
     "  a row carrying an older date than what is already there still sorts in");

  const hp = join(ROOT, "tools/harvest-history.json");
  ok(existsSync(hp), "the history exists, seeded from git");
  if (existsSync(hp)) {
    const H = JSON.parse(readFileSync(hp, "utf8")).rows || {};
    const n = Object.keys(H).length;
    const moved = Object.values(H).filter((v) => v.length > 1).length;
    ok(n > 400, `  covering ${n} rows`);
    ok(moved > 10, `  ${moved} of which have actually moved at least once`);
    /* every point is [date, lo, hi, basis] and dates run forwards */
    const bad = [];
    for (const [k, v] of Object.entries(H)) {
      for (const e of v)
        if (!Array.isArray(e) || e.length !== 4 || !/^\d{4}-\d{2}-\d{2}$/.test(String(e[0])))
          { bad.push(k); break; }
      for (let i = 1; i < v.length; i++)
        if (String(v[i][0]) < String(v[i-1][0])) { bad.push(k + " (out of order)"); break; }
    }
    ok(!bad.length, "  every point is [date, lo, hi, basis] and in order" +
       (bad.length ? " — bad: " + bad.slice(0,3).join(", ") : ""));
  }

  /* the app must not be made to download it */
  const idx = readFileSync(join(ROOT, "index.html"), "utf8");
  const sw  = readFileSync(join(ROOT, "sw.js"), "utf8");
  /* Names the file rather than matching any "-history.json": the rule is
     about the HARVEST history, which is megabytes of item prices and has no
     business on a phone. metals-history.json is a different thing - 22KB of
     daily gold and silver fixings that the gold page's guard reads - and it
     is shipped on purpose. A loose regex quietly claimed both. */
  ok(!/harvest-history\.json/.test(idx) && !/harvest-history\.json/.test(sw),
     "  and the counter never downloads it — it lives in tools/, not the app");
}

/* THE HARVEST WAS BUDGETED TO EAT THE WHOLE PLAN.
   970 targets on one 28-day rule is a full sweep every 28 days, up to
   1,942 lookups against 2,000 a month - so the counter, which is what the
   tool is FOR, got whatever was left. Usually nothing.
   Two changes. A ceiling on what the harvest may spend in a month, because
   SoldComps counts every lookup the same and there is no way to reserve
   half the plan at their end. And intervals by shelf, because used prices
   do not drift, they STEP: a drill sits flat until the next model ships,
   while a phone steps every September. */
console.log("\n  the harvest lives inside an allowance, and prices by shelf");
{
  const harv = readFileSync(join(ROOT, "tools/harvest.js"), "utf8");

  /* The NUMBER is a business decision and moves - 900 while the shop is
     open, 1,900 on 26 Sep while it is not and there are 205 targets that
     have never been priced. What must not move is that there IS a ceiling
     and that it leaves something behind for the counter. */
  const cap = Number((harv.match(/arg\("cap",\s*(\d+)\)/) || [])[1]);
  ok(/MONTH_CAP/.test(harv) && cap > 0 && cap < 2000,
     "the harvest has a monthly ceiling, not the whole plan \u2014 " + cap + " of 2,000");

  /* KEEPING THE BOOK TRUE COMES BEFORE MAKING IT BIGGER.
     One queue sorted oldest-first put every never-priced row at the very
     front, because ageOf() returns Infinity for a row with no date - a side
     effect of the sort, not a decision. Jace caught it: "there's an
     infinite number of things that have never been checked, you could
     theoretically never get through those and get to the rechecks." And it
     gets worse as the seed list grows, which is the plan for it.
     A stale row is a number the desk states with confidence and lends
     against. An unpriced row shows an estimate and says so in orange. The
     confident wrong number is the dangerous one, so it goes first. */
  ok(/const recheck = todo\.filter/.test(harv) && /const fresh\s+= todo\.filter\(isNew\)/.test(harv)
     && /todo = recheck\.concat\(fresh\)/.test(harv),
     "re-checks are queued ahead of never-priced rows, not behind them");
  ok(!/^todo\.sort\(/m.test(harv),
     "  and the single oldest-first sort that caused it is gone");
  ok(/process\.exit\(4\)/.test(harv),
     "  and stops on it with its own exit code");
  ok(/spentThisRun\+\+/.test(harv),
     "  counting every request, not every success");
  ok(/spend: s/.test(harv) || /spend: /.test(harv),
     "  and the ledger is written to the state file so it survives the run");

  ok(/STALE_BY_TIER/.test(harv) && /fast: 30/.test(harv) && /slow: 180/.test(harv),
     "intervals are per shelf, not one number for 970 targets");
  ok(/TIER_OF/.test(harv) && /e: "fast"/.test(harv) && /t: "slow"/.test(harv),
     "  electronics move fast, tools do not");

  ok(/PRICE_EVENTS/.test(harv) && /iPhone/.test(harv),
     "a release calendar pulls the affected aisles forward");
  ok(/dueForEvent/.test(harv) && /age >= 21/.test(harv),
     "  a month before the event, but not from cold - last week's price is still last week's");

  /* the state file must survive a round trip with the ledger in it.
     IT IS IN THE REPOSITORY NOW, since 20 Dec. It used to be ignored by
     git and this block skipped when it was missing, which is how nobody
     noticed that a fresh clone - every cloud run - started with no memory:
     0 of 1,032 priced, 0 lookups used, the same first 150 bought every
     Monday. So a missing file is a failure, not a skip. */
  let st = null;
  try { st = JSON.parse(readFileSync(join(ROOT, "tools/harvest.json"), "utf8")); } catch (e) {}
  ok(!!st, "the harvest's memory, tools/harvest.json, is here and parses");
  ok(!/^tools\/harvest\.json\s*$/m.test(readFileSync(join(ROOT, ".gitignore"), "utf8")),
     "  and git is not told to ignore it, so a fresh clone gets it");
  if (st) {
    ok(st.found && Object.keys(st.found).length > 100,
       "the state file still carries its findings — " + Object.keys(st.found || {}).length + " rows");
    ok(st.spend && typeof st.spend === "object",
       "  and the spend ledger beside them");
    const mem = Object.values(st.found || {}).filter((f) => f && f.memory);
    ok(mem.every((f) => f.n === 0 && f.lo === undefined && f.hi === undefined && f.date),
       "  rows kept only as memory carry a date and no price — " + mem.length + " of them");
  }

  /* the bug that hid itself: spend assigned before it was declared, the
     assignment threw, and the catch ate it - found loaded, spend did not */
  const decl = harv.indexOf("let spend = {}");
  const use  = harv.indexOf("spend = st.spend");
  ok(decl > 0 && decl < use,
     "  spend is declared before the loader writes it, not after");
  ok(!/catch \(e\) \{\} \}/.test(harv.slice(0, harv.indexOf("spend = st.spend") + 300)),
     "  and a state file that will not parse is not swallowed");
}

/* TWO WAYS A QUIET SOLDCOMPS TURNS A GOOD RUN INTO A BAD BOOK.
   On 25 Sep SoldComps mailed Jace to say the month's lookups were gone.
   The harvest had no idea. The service answers a spent quota by falling
   back to eBay ASKING prices and saying why in a warning - and the run
   printed that warning once, then carried on harvesting asks for every
   remaining target and merging them straight over sold rows. Asks read
   high, so it would have moved hundreds of numbers the wrong way, and
   quietly: the figures look perfectly plausible.

   Two guards, because they fail differently. The first stops the RUN when
   the reason is about the whole month (quota spent, key rejected) rather
   than about one model ("only 2 used sales in 90 days" is fine, carry on).
   The second is the rule that should hold whatever the reason: an asking
   price may not overwrite a row that was built from real sales. That row
   ages instead, and says when it was last checked. */
console.log("\n  a quiet SoldComps cannot quietly rewrite the book");
{
  const harv = readFileSync(join(ROOT, "tools/harvest.js"), "utf8");

  ok(/quota spent\|key rejected/.test(harv),
     "the run stops on a month-wide failure, not just a model-wide one");
  ok(/process\.exit\(3\)/.test(harv),
     "  and exits non-zero so a Routine cannot mistake it for a clean run");
  ok(/only 2 used sales|one model|about ONE model/i.test(harv),
     "  while a thin single model is still allowed to carry on");

  /* the deeper rule */
  ok(/prevWasSold/.test(harv),
     "an asking price may not overwrite a row built from sales");
  ok(/heldAsk/.test(harv) && /Kept the sale, refused the ask/.test(harv),
     "  and what it refused is reported, not swallowed");

  /* it must still be ABLE to update a sold row with better sold data */
  const i = harv.indexOf("prevWasSold");
  const seg = harv.slice(i, i + 400);
  ok(/!== "sold"/.test(seg),
     "  a sold finding still replaces a sold row \u2014 the guard is about basis, not age");
}

/* ONE BLIND LIST, NOT TWO.
   The desk refuses to price 21 refs; the harvester kept its own hand-made
   set and knew about 2 of them. 185 seed targets sat in aisles the counter
   will not quote anyway - up to 370 lookups a sweep, 18% of the month,
   spent to hand nobody a number. Same shape as the two price books drifting
   171 rows apart, same answer: one list, read by both. */
console.log("\n  the harvester reads the desk's blind list rather than keeping its own");
{
  const app  = readFileSync(join(ROOT, "app.js"), "utf8");
  const harv = readFileSync(join(ROOT, "tools/harvest.js"), "utf8");

  const i = app.indexOf("const EBAY_CANNOT_ITEM={");
  const j = app.indexOf("\n};", i);
  const deskRefs = [...app.slice(i, j).matchAll(/^\s*([a-z]\d+):"/gm)].map(m => m[1]);
  ok(deskRefs.length > 15, `the desk blinds ${deskRefs.length} refs`);

  ok(/EBAY_CANNOT_ITEM/.test(harv) && /readFileSync\(join\(ROOT, "app\.js"\)/.test(harv),
     "  the harvester reads them out of app.js at startup");
  ok(!/new Set\(\["g1"[^)]*"p4","p5"\]\)/.test(harv),
     "  and no longer carries a second hand-kept copy of them");

  /* The saws are the reason this was looked at, so name them. */
  ["p1", "p2", "p3"].forEach((r) =>
    ok(deskRefs.includes(r), `  ${r} is on the desk's list, so the harvest skips it too`));

  /* Firearms are a legal question, not a shipping one, and live in the
     other object - they must survive the change. */
  ok(/ALWAYS_BLIND = \["g1"/.test(harv) && /"g10"/.test(harv),
     "  and firearms stay blind whatever app.js says");
}


/* A FRESH SOLD MERGE HAS TO MOVE THE DATE, OR THE DESK TREATS IT AS STALE.
   MP_STALE_DAYS is 45. A merge that rewrites the band and leaves September
   on the row is a harvest that never happened, as far as the counter is
   concerned. The finding's date is what goes on the row. */
console.log("\n  a merge writes the finding's date onto the row");
{
  /* A unique name, not Switch Lite: that one is three source rows folded
     at read time, and a finding keyed on e5 updates one of the three. */
  const row = mergeable().find((r) => pj.rows.filter((x) => x[2] === r[2]).length === 1);
  const today = new Date().toISOString().slice(0, 10);
  const ref = String(row[1]).split("|")[0];
  const tmp = join(TMP, "dated.json");
  writeFileSync(tmp, JSON.stringify({ found: {
    [ref + "|" + row[2]]: { id: row[0], ref, name: row[2],
      lo: row[3], hi: row[4], n: 12, conf: "h", date: today,
      basis: "sold", src: "https://www.ebay.com", note: "12 eBay sales in the last 90 days" },
  }}));
  r = run(tmp);
  ok(r.code === 0, "a same-band sold merge goes through — exit " + r.code);
  const after = JSON.parse(readFileSync(PRICES, "utf8"));
  const hit = after.rows.find((x) => x[0] === row[0])
    || after.rows.find((x) => x[2] === row[2] && x[6] === today);
  ok(hit && hit[6] === today, `  ${row[2]} is dated ${hit && hit[6]}, not ${row[6]}`);
  ok(after.rows.filter((x) => x[2] === row[2]).length === pj.rows.filter((x) => x[2] === row[2]).length,
     "  and the merge updated the existing row rather than adding a second one");
  restore(); restoreReport();
}

console.log("\n  the harvest asks SoldComps, and stops if the key is missing");
{
  const harv = readFileSync(join(ROOT, "tools/harvest.js"), "utf8");
  ok(/via:\s*"soldcomps"/.test(harv), "lookups ask for SoldComps only, not the asking-price fallback");
  ok(/soldSource !== "soldcomps"/.test(harv), "  and --go reads /limits before spending a lookup");
  ok(/Claude web search was not used as a stand-in/.test(harv),
     "  a missing key is a stop, not a quiet fall-through to web search");
}

/* TWO COPIES OF THE PRICE BOOK, AND THEY HAD DRIFTED 171 ROWS APART.
   prices.json is fetched on every load; app.js carries the same rows as
   a fallback for a device that cannot reach it. The 23 Sep harvest wrote
   146 new rows into prices.json and never touched app.js, so the copy a
   disconnected tablet would fall back on was half a book behind - and
   quoting an Acer Aspire 5 at $327-660 when the measured figure is
   $272-391.

   Nothing noticed, because the fallback only fires on a first load with
   no network, which is the one case nobody tests by hand. So it gets
   tested here instead: the two must be byte-identical. */
{
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const i = src.indexOf("let MODEL_PRICES=[");
  const j = src.indexOf("\n];", i);
  let inApp = null, why = "";
  try { inApp = eval(src.slice(i + "let MODEL_PRICES=".length, j + 2)); }
  catch (e) { why = String(e.message || e); }
  const pj = JSON.parse(fs.readFileSync(new URL("../prices.json", import.meta.url), "utf8")).rows;
  ok(!!inApp, "the app.js fallback price list parses" + (inApp ? "" : " \u2014 " + why));
  ok(inApp && inApp.length === pj.length,
     `both books carry the same number of rows \u2014 app.js ${inApp ? inApp.length : "?"}, prices.json ${pj.length}`);
  const diff = [];
  if (inApp) for (let k = 0; k < Math.min(inApp.length, pj.length); k++)
    if (JSON.stringify(inApp[k]) !== JSON.stringify(pj[k])) diff.push(`${pj[k][0]} ${pj[k][2]}`);
  ok(!!inApp && !diff.length,
     diff.length ? `${diff.length} rows differ: ${diff.slice(0,4).join(", ")}${diff.length>4?" \u2026":""}`
                 : `and every row matches exactly, all ${pj.length} of them`);
}

console.log(`\n  ${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
