#!/usr/bin/env node
/* WHERE THE HARVEST GETS ITS NUMBERS, AND WHETHER THEY ARE SALES.
 *
 *   python3 -m http.server 8099 &
 *   node tools/check-harvest.mjs
 *
 * Asked at the counter on 3 Nov: "when is the last time we pulled sold
 * comps". The answer was 23 and 24 September, 309 rows over two days, and
 * nothing since. Everything after that - the 610-item harvest on the 22nd,
 * the 67 gun rows on 13 Oct - is an ASKING price.
 *
 * Reading the harvest to find out why turned up the reason. It never asked
 * the service for a price at all. It asked Claude, with web search, twice a
 * target, and the first of those two passes asks in so many words for
 * "completed, sold eBay listings - the price it actually went for". A
 * search engine cannot see eBay's completed listings. So every row it
 * produced was an ask with the word sold next to it, and the day a model
 * was handed an eBay login wall instead of listings it filled the gap in
 * with a Ruger LCP at $350 and an LCP II at $450, neither of which existed.
 *
 * Meanwhile /ebay answers with SoldComps, which is bought and paid for,
 * returns real sold prices, and costs no Anthropic money. /limits on the
 * live service says soldSource "soldcomps", sold true. It had been sitting
 * there unused since September while the harvest spent model money to get
 * worse answers.
 *
 * So this suite holds four things:
 *
 *   1. the harvest asks /ebay for SoldComps sold prices, and never pays
 *      for a Claude web search - that search invents sold prices
 *   2. asking prices, a thin sample, or a dead service do not fall through
 *      to that search either
 *   3. it never asks eBay, or Claude, about a gun or a four-wheeler
 *   4. a missing SoldComps key stops the run and says so
 */
import {createRequire} from "node:module";
import {execSync} from "node:child_process";
const req = createRequire(import.meta.url);
let chromium = null;
const tries = [process.env.PW_MODULE, "playwright"];
try { tries.push(execSync("npm root -g", {encoding:"utf8"}).trim() + "/playwright"); } catch (e) {}
for (const m of tries.filter(Boolean)) { try { ({chromium} = req(m)); break; } catch (e) {} }
if (!chromium) { console.error("playwright not found - set PW_MODULE."); process.exit(2); }

const BASE = process.env.PD_BASE || "http://127.0.0.1:8099";
const EXE  = process.env.PW_CHROME || "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";
let fails = 0;
const ok = (c, m) => { console.log((c ? "  ok    " : "  FAIL  ") + m); if (!c) fails++; };

const browser = await chromium.launch({executablePath: EXE});
const page = await browser.newPage({viewport:{width:1500, height:1000}});
const errs = []; page.on("pageerror", e => errs.push(String(e)));
await page.goto(BASE + "/index.html", {waitUntil:"networkidle"});
await page.waitForTimeout(900);

/* ONE RUN OF THE HARVEST, WITH EVERYTHING OUTSIDE IT STOOD IN FOR.
 *
 * The service is a stub on window.fetch, the model is a stub on CAP.sample,
 * and the target list is one row. What comes back is the count of calls each
 * stub took and the row the harvest filed, which between them say where the
 * number came from. Nothing here reaches eBay, SoldComps or Anthropic. */
async function run(opts) {
  return await page.evaluate(async (o) => {
    const realFetch = window.fetch;
    const realSeed  = window.harvLoadSeed;
    const realSample = CAP.sample;
    const seen = {ebay: 0, search: 0, queries: [], limits: 0};
    window.fetch = (...a) => {
      const url = String(a[0] || "");
      if (url.includes("/limits")) {
        seen.limits++;
        const sold = o.soldcomps !== false;
        return Promise.resolve({ok: true, json: async () => ({
          ok: true, ebay: {soldSource: sold ? "soldcomps" : "none", sold}})});
      }
      if (!url.includes("/ebay")) return realFetch(...a);
      seen.ebay++;
      seen.queries.push(String((a[1] && a[1].body) || ""));
      if (o.ebay === "down") return Promise.reject(new Error("no service"));
      if (o.ebay === "nokey") return Promise.resolve({ok: false, status: 502,
        json: async () => ({ok: false, code: "no_soldcomps_key"})});
      const n = o.ebay === "thin" ? 2 : 8;
      const comps = Array.from({length: n}, (_, i) => ({price: 100 + i * 10, fit: "bare"}));
      return Promise.resolve({ok: true, json: async () => ({
        ok: o.ebay !== "thin", code: o.ebay === "thin" ? "soldcomps_thin" : undefined,
        basis: o.ebay === "asking" ? "asking" : "sold",
        source: "soldcomps", comps, found: n, dropped: {part: 0, lot: 0, wrong: 0}})});
    };
    CAP.sample = {json: async () => {
      seen.search++;
      return {comps: Array.from({length: 6}, (_, i) => ({price: 500 + i * 10, where: "a search", basis: "sold"}))};
    }};
    window.harvLoadSeed = async () => [{ref: o.ref, name: o.name, alias: ""}];
    HARV = {}; harvSave();
    try { localStorage.setItem("pawndesk_server", "https://stub.invalid");
          localStorage.setItem("pawndesk_token", "stub"); } catch (e) {}
    await harvRun("", 1);
    const rows = Object.values(harvAll());
    const err = st.harvErr || "";
    window.fetch = realFetch; window.harvLoadSeed = realSeed; CAP.sample = realSample;
    HARV = {}; harvSave(); st.harvErr = "";
    return {seen, row: rows[0] || null, err};
  }, opts);
}

console.log("\n  sold prices come from the service, and stop it paying for a search");
{
  const r = await run({ref: "p1", name: "Stihl MS 170", ebay: "sold"});
  ok(r.seen.ebay === 1, `  it asked /ebay once — ${r.seen.ebay}`);
  /* THE ASSERTION THAT PAYS FOR ITSELF. Before this change the search ran
     twice a target whatever the service had. 1,032 targets at two model
     calls each, against a $10 day cap, is the whole reason the full list
     has never been run. */
  ok(r.seen.search === 0, `  and paid for NO search — ${r.seen.search} model calls`);
  ok(!!r.row && r.row.n === 8, `  the row is priced off the 8 sold prices — ${r.row && r.row.n}`);
  /* 100..170 by tens: the quarter and three-quarter marks are 120 and 150. */
  ok(!!r.row && r.row.lo === 120 && r.row.hi === 150,
     `  banded $120-$150 off them — $${r.row && r.row.lo}-$${r.row && r.row.hi}`);
  ok(!!r.row && /sold prices from/.test(String(r.row.note)),
     `  and the row says where they came from — "${r.row && r.row.note}"`);
  ok(!!r.row && r.row.from === "SoldComps",
     `  named as SoldComps, not just "eBay" — "${r.row && r.row.from}"`);
}

console.log("\n  an asking price is not a sale, and search is not the fallback");
{
  /* THE ONE THAT MATTERS MOST. /ebay can fall back to Browse - asking
     prices - whenever the sold quota is spent. Taking those would quietly
     refill the book with exactly what it already has too much of. Falling
     through to Claude web search is worse: the model invents sold prices
     off pages that held none. */
  const r = await run({ref: "p1", name: "Stihl MS 170", ebay: "asking"});
  ok(r.seen.ebay === 1, `  it still asked — ${r.seen.ebay}`);
  ok(r.seen.search === 0, `  got asks, and did NOT pay for a search — ${r.seen.search} model calls`);
  ok(!r.row || !(r.row.med >= 500),
     `  the invented search figure never landed — $${r.row && r.row.med}`);
  ok(!r.row || !r.row.lo, `  and the row was not priced off asks — ${r.row && r.row.note}`);
}

console.log("\n  too few sold prices is too few");
{
  const r = await run({ref: "p1", name: "Stihl MS 170", ebay: "thin"});
  ok(r.seen.search === 0, `  two sold prices do not open a search — ${r.seen.search} model calls`);
}

console.log("\n  a service that is not there does not invent a price");
{
  const r = await run({ref: "p1", name: "Stihl MS 170", ebay: "down"});
  ok(r.seen.search === 0, `  it did not fall through to the search — ${r.seen.search} model calls`);
  ok(!!r.row && !(r.row.lo > 0), `  and filed nothing usable — ${r.row ? r.row.note : "no row"}`);
}

console.log("\n  no SoldComps key stops the harvest");
{
  const r = await run({ref: "p1", name: "Stihl MS 170", ebay: "sold", soldcomps: false});
  ok(r.seen.ebay === 0, `  no lookup was spent — ${r.seen.ebay}`);
  ok(r.seen.search === 0, `  and no search was paid for — ${r.seen.search}`);
  ok(/SOLDCOMPS_KEY|soldcomps/i.test(r.err), `  and it said why — "${r.err}"`);
}

console.log("\n  it does not ask eBay about a gun");
{
  /* NEVER GO TO EBAY FOR A GUN PRICE. eBay does not sell firearms; a search
     for one returns holsters, magazines and springs, and the median of that
     is about $29 against a pistol worth $179. EBAY_CANNOT.guns has said so
     since September and this loop had never read it. */
  const r = await run({ref: "g7", name: "Glock 19", ebay: "sold"});
  ok(r.seen.ebay === 0, `  no /ebay call for a semi-auto pistol — ${r.seen.ebay}`);
  ok(r.seen.search === 0, `  and no Claude search either — ${r.seen.search}`);
  const q = await run({ref: "r2", name: "Honda Rancher", ebay: "sold"});
  ok(q.seen.ebay === 0, `  nor for a four wheeler, which nobody ships — ${q.seen.ebay}`);
  ok(q.seen.search === 0, `  and no search for the four-wheeler — ${q.seen.search}`);
  /* AND THE ROWS THAT CARRY A NAME WHERE THE ITEM ID SHOULD BE. 141 of the
     519 in the book do. Two are "SKS rifle" and "AK-pattern rifle" and
     eight are "UTV / side-by-side" or "Golf cart" - all of them things
     eBay does not sell, all of them straight past a guard that knew only
     g1 to g10 and r1, r2. Caught on the first dry run of tools/
     sold-pass.mjs, before any lookup was spent, by reading the targets it
     listed rather than the count. */
  for (const [ref, name] of [["SKS rifle", "SKS"], ["AK-pattern rifle", "AK-pattern rifle"],
                             ["UTV / side-by-side", "Polaris Ranger"], ["Golf cart", "EZGO TXT"]]) {
    const b = await run({ref, name, ebay: "sold"});
    ok(b.seen.ebay === 0, `  no /ebay call for "${ref}" — ${b.seen.ebay}`);
  }
  /* AND THE GUARD IS NARROW, three ways. A real item id is never
     second-guessed by a word, or "Rifle scope" stops being priceable; and
     an ordinary named row still goes. If this caught everything, every
     assertion above would be passing for the wrong reason. */
  const p = await run({ref: "p1", name: "Stihl MS 170", ebay: "sold"});
  ok(p.seen.ebay === 1, `  while a chainsaw still goes to eBay — ${p.seen.ebay}`);
  const sc = await run({ref: "h1", name: "Leupold VX-Freedom rifle scope", ebay: "sold"});
  ok(sc.seen.ebay === 1, `  and a RIFLE SCOPE is not a rifle — ${sc.seen.ebay}`);
  const hp = await run({ref: "Headphones — over-ear", name: "Sony WH-1000XM4", ebay: "sold"});
  ok(hp.seen.ebay === 1, `  and a named row that is not a gun still goes — ${hp.seen.ebay}`);
}

console.log("\n  the query it sends is the model, not the whole row");
{
  const r = await run({ref: "p1", name: "DeWalt DCCS670", ebay: "sold"});
  const body = String(r.seen.queries[0] || "");
  ok(/DeWalt DCCS670/.test(body), `  sent "DeWalt DCCS670" — ${body.slice(0, 70)}`);
  ok(/"via"\s*:\s*"soldcomps"/.test(body), `  and asked for SoldComps only — ${body.slice(0, 90)}`);
}

console.log("\n  a fresher harvest finding beats a stale book row");
{
  /* marketNow used to stop at the first prices.json match. Past 45 days
     that row is stale, but it still matched, so harvFind never ran and
     last week's harvest sat unused. */
  const r = await page.evaluate(() => {
    const row = MODEL_PRICES.find((x) => /\d/.test(x[2]) && String(x[1]).split("|")[0] === "p1")
      || MODEL_PRICES.find((x) => /\d/.test(x[2]));
    if (!row) return {miss: true};
    const ref = String(row[1]).split("|")[0];
    const old = HARV; HARV = {};
    const staleDate = row[6];
    row[6] = "2026-01-01";
    st.market = null; st.mpPin = null; st.modelVals = {};
    st.itemId = ref; st.brandTyped = ""; st.model = row[2]; st.detail = "";
    HARV = {};
    const before = marketNow();
    HARV = {[ref + "|" + row[2]]: {ts: Date.now(), ref, name: row[2], n: 8, lo: 111, hi: 141,
      med: 125, conf: "h", date: todayStr(), sold: 8}};
    const after = marketNow();
    row[6] = staleDate; HARV = old || {}; harvSave();
    st.model = ""; st.market = null;
    return {name: row[2], beforeKind: before && before.kind, beforeStale: before && before.stale,
            afterKind: after && after.kind, afterLo: after && after.lo, afterDate: after && after.date};
  });
  ok(!r.miss, "  found a book row with a model number to test against");
  ok(r.beforeKind === "list" && r.beforeStale, `  the stale book row still matches on its own — ${r.beforeKind}`);
  ok(r.afterKind === "harvest" && r.afterLo === 111,
     `  this week's harvest wins — ${r.afterKind} $${r.afterLo} ${r.name}`);
}

console.log("\n  saving the harvest writes today's date onto the book row");
{
  const r = await page.evaluate(() => {
    const live = MODEL_PRICES.map((x) => x.slice());
    const row = live.find((x) => x[2] === "Nintendo Switch Lite") || live[0];
    const ref = String(row[1]).split("|")[0];
    const old = HARV;
    HARV = {[ref + "|" + row[2]]: {ts: Date.now(), ref, name: row[2], n: 8,
      lo: row[3], hi: row[4], conf: "h", date: todayStr(),
      note: "8 sold prices from SoldComps"}};
    const f = harvFile(live);
    const parsed = JSON.parse(f.json);
    const hit = parsed.rows.find((x) => x[2] === row[2]);
    HARV = old || {}; harvSave();
    return {name: row[2], date: hit && hit[6], today: todayStr(),
            n: parsed.rows.filter((x) => x[2] === row[2]).length,
            updated: parsed.updated};
  });
  ok(r.date === r.today, `  ${r.name} carries ${r.date}, not the old book date`);
  ok(r.n === 1, `  and the fold still has one ${r.name} in the saved file — ${r.n}`);
  ok(r.updated === r.today, `  the file itself is dated today — ${r.updated}`);
}

console.log("\n  a band too wide to be one machine never reaches the file");
{
  /* THE TWO OFF THE FIRST REAL RUN. Echo CS-310 $18-$126 off five sales,
     Husqvarna 562 XP $30-$400 off six. A 562 XP is a nine-hundred-dollar
     professional saw and $30 is a seized one sold for the bar. The low end
     is what sets the loan, so an $18 floor on a chainsaw is money out of
     the till. */
  const r = await page.evaluate(async () => {
    const realSeed = window.harvLoadSeed, realFetch = window.fetch, realSample = CAP.sample;
    window.fetch = (...a) => {
      const url = String(a[0] || "");
      if (url.includes("/limits")) return Promise.resolve({ok: true, json: async () => ({ok: true, ebay: {soldSource: "soldcomps", sold: true}})});
      if (!url.includes("/ebay")) return realFetch(...a);
      return Promise.resolve({ok: true, json: async () => ({
        ok: true, basis: "sold", source: "soldcomps",
        comps: [18, 40, 95, 110, 126].map((p) => ({price: p, fit: "bare"}))})});
    };
    CAP.sample = {json: async () => { throw new Error("search should not run"); }};
    window.harvLoadSeed = async () => [{ref: "p1", name: "Echo CS-310", alias: ""}];
    HARV = {}; harvSave();
    await harvRun("", 1);
    const row = Object.values(harvAll())[0];
    const f = harvFile();
    const inFile = JSON.parse(f.json).rows.some((x) => x[2] === "Echo CS-310" && x[3] < 60);
    window.harvLoadSeed = realSeed; window.fetch = realFetch; CAP.sample = realSample;
    HARV = {}; harvSave();
    return {lo: row.lo, hi: row.hi, wide: row.wide, held: f.held, inFile};
  });
  ok(r.wide === true, `  $${r.lo}-$${r.hi} is marked as more than one machine — ${r.wide}`);
  ok(r.held >= 1, `  and counted as held back — ${r.held}`);
  ok(r.inFile === false, `  and is NOT in the file that would be saved — ${r.inFile}`);
}

console.log("\n  the file it saves is never shorter than the book it replaces");
{
  /* 2 Nov: the download came back with 511 rows against the live 519 and
     quietly dropped the PlayStation 5, two laptops and both Switches. The
     desk was holding a prices.json from before those rows landed. */
  const r = await page.evaluate(() => {
    const live = MODEL_PRICES.concat([["zz1", "p1", "A row this tab has never seen", 10, 20, "m", "2026-11-03", "", "", ""]]);
    const onLive = harvFile(live), onStale = harvFile(null);
    return {live: onLive.total, stale: onStale.total, started: onLive.started, shortFlag: onLive.short};
  });
  ok(r.live === r.stale + 1, `  a fresh list with one more row makes a file with one more row — ${r.stale} then ${r.live}`);
  ok(r.shortFlag === false, `  and is not flagged short — ${r.shortFlag}`);
  ok(typeof r.started === "number" && r.started > 400, `  it records what it started from — ${r.started}`);
}

console.log("\n  the 25 it picks are the 25 worth picking");
{
  /* "how are the 25 items selected" - in file order, which is why the
     first run anybody pressed spent all 25 on chainsaws. */
  const r = await page.evaluate(async () => {
    const seed = await harvLoadSeed();
    const order = harvOrder(seed.slice());
    const first = order.slice(0, 25).map((t) => t.name);
    const book = new Map();
    MODEL_PRICES.forEach((x) => book.set(String(x[1]) + "|" + String(x[2]).toLowerCase(), x));
    const sold = (t) => {
      const x = book.get(String(t.ref) + "|" + String(t.name).toLowerCase());
      return !!(x && /\b([1-9]\d*)\s+(sold|sales|sale)\b|sold prices from|\bsales in the last\b/i.test(String(x[8] || "")));
    };
    return {first, fileOrder: seed.slice(0, 3).map((t) => t.name),
            coldInFirst25: order.slice(0, 25).filter((t) => !sold(t)).length,
            sameLength: order.length === seed.length,
            noDupes: new Set(order.map(harvKey)).size === order.length};
  });
  /* IT MUST STILL BE THE SAME LIST. A sort that drops or doubles a target
     is worse than no sort at all - the dropped one is never priced and
     nothing says so. */
  ok(r.sameLength, "  every target is still in the list");
  ok(r.noDupes, "  and none of them twice");
  /* THE ONE THAT MATTERS. Before this, the first 25 were whatever sat at
     the top of the file. */
  ok(r.coldInFirst25 === 25, `  all 25 have no sale behind them — ${r.coldInFirst25}`);
  ok(r.first[0] !== r.fileOrder[0], `  and it is not simply file order — "${r.first[0]}" not "${r.fileOrder[0]}"`);
  console.log("          first five: " + r.first.slice(0, 5).join(", "));

  /* AND THE RUN HAS TO USE IT. The three assertions above all passed with
     the sort disconnected from harvRun, because they call harvOrder
     directly - they were testing the sort and not the button, which is
     exactly the shape of assertion that is worse than none. This one
     presses the button and reads which target it actually priced. */
  const ran = await page.evaluate(async () => {
    const realFetch = window.fetch, realSample = CAP.sample;
    window.fetch = (...a) => {
      const url = String(a[0] || "");
      if (url.includes("/limits")) return Promise.resolve({ok: true, json: async () => ({ok: true, ebay: {soldSource: "soldcomps", sold: true}})});
      if (!url.includes("/ebay")) return realFetch(...a);
      return Promise.resolve({ok: true, json: async () => ({
        ok: true, basis: "sold", source: "soldcomps",
        comps: [100, 110, 120, 130, 140, 150].map((p) => ({price: p, fit: "bare"}))})});
    };
    CAP.sample = {json: async () => { throw new Error("search should not run"); }};
    HARV = {}; harvSave();
    await harvRun("", 1);
    const row = Object.values(harvAll())[0];
    const seed = await harvLoadSeed();
    window.fetch = realFetch; CAP.sample = realSample;
    HARV = {}; harvSave();
    return {priced: row ? row.name : null, fileFirst: seed[0].name,
            wanted: harvOrder(seed.slice())[0].name};
  });
  ok(ran.priced === ran.wanted,
     `  pressing it prices "${ran.wanted}" first — got "${ran.priced}"`);
  ok(ran.priced !== ran.fileFirst,
     `  and not "${ran.fileFirst}", which is just the top of the file`);
}

ok(errs.length === 0, `  no page errors — ${errs.slice(0, 2).join(" | ") || "none"}`);
await browser.close();
console.log(fails ? `\n  ${fails} FAILED\n` : "\n  all passed\n");
process.exit(fails ? 1 : 0);
