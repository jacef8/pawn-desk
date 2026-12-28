#!/usr/bin/env node
/* TrueGunValue markdown, caliber filters, cache, and the /gun-comps door.
 *
 * The fixture is a real Firecrawl scrape of
 * https://truegunvalue.com/shotgun/Browning-A5/price-historical-value
 * taken 25 Dec 2026: used avg $1,081.98, 2,389 sold, and a Savage 726
 * clone sitting in the recently sold list.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { handle } from "../server/core.js";
import {
  parseTrueGunValue, applyVariantFilter, normalizeVariant, trueGunValueUrl,
  gunCompsLookup, gunCacheClear, gunCompsReady, saleMatchesVariant
} from "../server/truegunvalue.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const md = readFileSync(join(ROOT, "tools/fixtures/truegunvalue-browning-a5.md"), "utf8");

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ok    " + m); } else { fail++; console.log("  FAIL  " + m); } };

console.log("\n  TrueGunValue URL");
ok(trueGunValueUrl("Browning A5", "shotgun") === "https://truegunvalue.com/shotgun/Browning-A5/price-historical-value",
   "Browning A5 is the shotgun price page");
ok(trueGunValueUrl("Ruger 10/22", "rifle") === "https://truegunvalue.com/rifle/Ruger-10-22/price-historical-value",
   "10/22 becomes 10-22, not a slash in the path");
ok(trueGunValueUrl("  Glock   19  ", "pistol") === "https://truegunvalue.com/pistol/Glock-19/price-historical-value",
   "redundant spaces collapse before the slug");

console.log("\n  Browning A5 markdown");
const parsed = parseTrueGunValue(md, "Browning A5");
ok(!parsed.recentSales[0].marketplace, "reporting source and location do not infer a marketplace");
const venues = parseTrueGunValue(md.replace("| SOLD: 12/24/2026", "| MARKETPLACE: Example Auctions | SOLD: 12/24/2026"),"Browning A5").recentSales;
ok(venues[0].marketplace === "Example Auctions" && !venues[1].marketplace, "explicit marketplace stays with its sale");
ok(parseTrueGunValue(md.replace(/\r?\n/g, "\r\n"), "Browning A5").recentSales.length > 0, "Windows line endings preserve sold rows");
ok(parsed.usedAvg === 1081.98, "used avg is $1,081.98 — " + parsed.usedAvg);
ok(parsed.used12mo === 1107.15, "12 month used avg is $1,107.15 — " + parsed.used12mo);
ok(parsed.newAvg === 1912.5, "new avg is $1,912.50 — " + parsed.newAvg);
ok(parsed.tradeIn === 703.28, "trade-in is $703.28 — " + parsed.tradeIn);
ok(parsed.soldCount === 2389, "sold count is 2,389 — " + parsed.soldCount);
ok(parsed.recentSales.length >= 8, "recently sold used guns are parsed — " + parsed.recentSales.length);
ok(parsed.recentSales.every((s) => s.price > 0 && s.title), "each recent sale has a title and a price");
ok(parsed.recentSales.some((s) => /12 GAUGE/i.test(s.caliber)), "a 12 gauge sale is in the list");
ok(parsed.recentSales.some((s) => /20 GAUGE/i.test(s.caliber)), "a 20 gauge sale is in the list");
ok(parsed.recentSales.some((s) => /16 GAUGE/i.test(s.caliber)), "a 16 gauge sale is in the list");
ok(!parsed.recentSales.some((s) => /Savage 726/i.test(s.title)),
   "the Savage 726 clone is dropped from a Browning A5 page");
ok(parsed.recentSales.some((s) => /Light Twelve/i.test(s.title) && /12 gauge/i.test(s.title)),
   "a Browning sale with the gauge only in the title is kept");

console.log("\n  caliber normalize and filter");
ok(normalizeVariant("12 ga") === "12 gauge", "12 ga is 12 gauge");
ok(normalizeVariant("12g") === "12 gauge", "12g is 12 gauge");
ok(normalizeVariant("12 gauge") === "12 gauge", "12 gauge stays 12 gauge");
ok(normalizeVariant("20 ga") === "20 gauge", "20 ga is 20 gauge");
ok(normalizeVariant("16ga") === "16 gauge", "16ga is 16 gauge");
ok(normalizeVariant("9 mm") === "9mm", "9 mm is 9mm");
ok(normalizeVariant(".22 lr") === "22 lr", ".22 lr is 22 lr");
ok(normalizeVariant("22lr") === "22 lr", "22lr is 22 lr");
ok(normalizeVariant("45 acp") === "45 acp", "45 acp stays 45 acp");
ok(normalizeVariant("sweet sixteen") === "sweet sixteen", "sweet sixteen stays sweet sixteen");

const twelve = applyVariantFilter(parsed, "12 ga");
ok(twelve.filterMatched >= 2, "12 ga matches at least two used sales — " + twelve.filterMatched);
ok(twelve.filteredMedian === 1115, "12 ga median is $1,115 — " + twelve.filteredMedian);
ok(twelve.filteredRange && twelve.filteredRange.lo === 705 && twelve.filteredRange.hi === 1625,
   "12 ga range is $705–$1,625 — " + JSON.stringify(twelve.filteredRange));
ok(twelve.suggested === 1115, "12 ga suggested price is the filtered median");

const twenty = applyVariantFilter(parsed, "20 gauge");
ok(twenty.filterMatched === 2, "20 gauge matches two used sales — " + twenty.filterMatched);
ok(twenty.suggested === 1790, "20 gauge median is $1,790 — " + twenty.suggested);

const sixteen = applyVariantFilter(parsed, "16ga");
ok(sixteen.filterMatched === 2, "16ga matches two used sales — " + sixteen.filterMatched);

const sweet = applyVariantFilter(parsed, "sweet sixteen");
ok(sweet.filterMatched === 2, "sweet sixteen matches the 16 gauge Sweet Sixteen sales — " + sweet.filterMatched);

const nine = applyVariantFilter(parsed, "9mm");
ok(nine.filterMatched === 0, "9mm matches none of the A5 sales");
ok(nine.suggested === 1081.98, "too few caliber matches fall back to the overall used avg");

ok(saleMatchesVariant({ caliber: "", title: "A5 LIGHT TWELVE Browning Belgium 1958 12 gauge", model: "A5 LIGHT TWELVE" }, "12 ga"),
   "12 ga matches a title that says 12 gauge when the caliber field is empty");

console.log("\n  /limits and /gun-comps");
ok(gunCompsReady({}).gunComps === false, "no Firecrawl key means gunComps is off");
ok(gunCompsReady({ FIRECRAWL_API_KEY: "fc-test" }).gunComps === true, "a Firecrawl key turns gunComps on");
ok(gunCompsReady({ FIRECRAWL_API_KEY: "fc-test" }).gunSource === "firecrawl", "gunSource is firecrawl when the key is set");

const limOff = (await handle({ path: "/limits", method: "GET", env: {} })).body;
ok(limOff.gunComps === false, "/limits reports gunComps false with no key");
ok(!limOff.gunSource, "/limits leaves gunSource off when there is no key");
const limOn = (await handle({ path: "/limits", method: "GET", env: { FIRECRAWL_API_KEY: "fc-secret-key" } })).body;
ok(limOn.gunComps === true, "/limits reports gunComps true when the key is set");
ok(limOn.gunSource === "firecrawl", "/limits reports gunSource firecrawl");
ok(JSON.stringify(limOn).indexOf("fc-secret-key") < 0, "/limits never returns the Firecrawl key");

const noTok = await handle({
  path: "/gun-comps", method: "GET", token: "wrong",
  query: { q: "Browning A5", category: "shotgun" },
  env: { PAWN_TOKEN: "t", FIRECRAWL_API_KEY: "fc-secret-key" }
});
ok(noTok.status === 403 && noTok.body.code === "bad_token", "a wrong token is refused");

const noKey = await handle({
  path: "/gun-comps", method: "GET", token: "t",
  query: { q: "Browning A5", category: "shotgun" },
  env: { PAWN_TOKEN: "t" }
});
ok(noKey.status === 501 && noKey.body.code === "no_firecrawl_key", "no Firecrawl key answers no_firecrawl_key");

const post = await handle({
  path: "/gun-comps", method: "POST", token: "t",
  env: { PAWN_TOKEN: "t", FIRECRAWL_API_KEY: "fc-secret-key" }
});
ok(post.status === 404, "POST /gun-comps is refused");

console.log("\n  cache and Firecrawl retry");
gunCacheClear();
let calls = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  calls.push({ url: String(url), body: opts && opts.body ? JSON.parse(opts.body) : null, auth: opts && opts.headers && opts.headers.authorization });
  const proxy = calls[calls.length - 1].body && calls[calls.length - 1].body.proxy;
  if (proxy === "auto") {
    return { ok: false, status: 403, json: async () => ({ error: "blocked" }) };
  }
  return { ok: true, status: 200, json: async () => ({ success: true, data: { markdown: md } }) };
};

const env = { FIRECRAWL_API_KEY: "fc-secret-key", PAWN_TOKEN: "t" };
const first = await gunCompsLookup({ q: "Browning A5", category: "shotgun", variant: "12 ga", env });
ok(first.ok && first.usedAvg === 1081.98, "a blocked auto scrape retries stealth and parses — " + (first.code || first.usedAvg));
ok(calls.length === 2, "auto then stealth is two Firecrawl calls — " + calls.length);
ok(calls.every(call => call.url === "https://api.firecrawl.dev/v2/scrape"), "all attempts use Firecrawl v2");
ok(calls[0].body.proxy === "auto" && calls[1].body.proxy === "stealth", "the retry uses stealth");
ok(calls[0].body.formats[0] === "markdown" && calls[0].body.onlyMainContent === true, "the scrape asks for main-content markdown");
ok(String(calls[0].auth || "").indexOf("fc-secret-key") >= 0, "the Firecrawl call is authorized");
ok(first.filterMatched >= 2 && first.suggested === 1115, "the live lookup applies the 12 ga filter — " + first.suggested);
ok(JSON.stringify(first).indexOf("fc-secret-key") < 0, "the lookup answer never includes the Firecrawl key");

const second = await gunCompsLookup({ q: "Browning A5", category: "shotgun", variant: "20 ga", env });
ok(second.ok && second.cached === true, "a second lookup of the same gun is served from cache");
ok(calls.length === 2, "the cached lookup does not call Firecrawl again — " + calls.length);
ok(second.filterMatched === 2 && second.suggested === 1790, "the cached page still filters 20 ga — " + second.suggested);

const viaHandle = await handle({
  path: "/gun-comps", method: "GET", token: "t",
  query: { q: "Browning A5", category: "shotgun", variant: "12 ga" },
  env
});
ok(viaHandle.status === 200 && viaHandle.body.ok && viaHandle.body.usedAvg === 1081.98,
   "GET /gun-comps returns the parsed used avg");
ok(viaHandle.body.cached === true, "GET /gun-comps uses the six-hour cache");
ok(JSON.stringify(viaHandle.body).indexOf("fc-secret-key") < 0, "GET /gun-comps never echoes the key");

const fresh = await handle({ path: "/gun-comps", method: "GET", token: "t",
  query: { q: "Browning A5", category: "shotgun", refresh: "1" }, env });
ok(fresh.body.cached === false && calls.length === 4 && calls.slice(2).every(c => c.body.maxAge === 0), "refresh bypasses both caches");
for (const token of ["t", "wrong", ""]) {
  const check = await handle({ path: "/limits", method: "GET", token, env });
  ok(check.body.shopAuthorized === (token === "t"), "connection status checks shop authorization");
}
const variantSale = {caliber:".30-06 Springfield",title:"Ruger American Generation II"};
for (const name of ["Gen2","Gen 2","Gen II","30-06 Gen 2","Gen II .30-06"]) {
  ok(saleMatchesVariant(variantSale,name),name+" matches a generation and caliber in separate fields");
}
ok(!saleMatchesVariant(variantSale,"Gen I"),"Gen I excludes Gen II");
ok(!saleMatchesVariant(variantSale,"Gen II 270"),"generation alone cannot satisfy combined filter");
ok(!saleMatchesVariant({caliber:"30-06",title:"Ruger American"},"30-06 Gen 2"),"missing generation is not a match");
globalThis.fetch = realFetch;
gunCacheClear();

console.log("\n  " + pass + " passed, " + fail + " failed\n");
process.exit(fail ? 1 : 0);
