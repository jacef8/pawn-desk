/* The two filters that are not optional.
 *
 * Without the condition filter, a third to half of every sample is BRAND
 * NEW and the medians read about 11% above the asking prices they exist to
 * correct. Without the date filter, sales over a year old count as comps.
 * Either one silently inflates every row in the book, which is money out of
 * the till, so both are held here against a stubbed API. */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { soldCompsFetch, soldCompsReady } from "../server/soldcomps.js";
import { soldTitleNoise, fitOf, modelCodes } from "../server/ebay.js";
import { soldCountFromNote, bookBasis, sourceBanner, pillLabel, fmtDay, fmtShortDay } from "../js/pricing.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ok    " + m); } else { fail++; console.log("  FAIL  " + m); } };

const real = globalThis.fetch;
const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const item = (o) => ({ title: "Milwaukee 2744 Framing Nailer", conditionId: 3000,
  soldPrice: "280", soldCurrency:"USD", bestOfferAccepted:false, endedAt: day(10), url: "https://ebay.com/itm/1", condition: "Pre-Owned", ...o });

let lastUrl = "";
function stub(items, status) {
  globalThis.fetch = async (url) => {
    lastUrl = String(url);
    return { ok: !status || status < 400, status: status || 200,
      json: async () => ({ items }) };
  };
}
const env = { SOLDCOMPS_KEY: "sc_test" };
const get = (items) => { stub(items); return soldCompsFetch({ q: "milwaukee 2744", limit: 40, kind: "Framing nailer", env }); };

console.log("\nsold comps: the filters\n");

ok(soldCompsReady({}).configured === false, "no key means not configured");
ok(soldCompsReady(env).configured === true, "a key means configured");
ok(soldCompsReady({ SOLDCOMPS_KEY: "   " }).configured === false, "a key of spaces is not a key");

let r = await get([item({ conditionId: 1000, soldPrice: "420" }), item(), item()]);
ok(r.comps.length === 2, "brand new (1000) is thrown out");
ok(r.skipped.newStock === 1, "  and counted, not silently dropped");
ok(!r.comps.some((c) => c.price === 420), "  the new one's price never reaches the band");

r = await get([item({ conditionId: 7000, soldPrice: "40" }), item()]);
ok(r.comps.length === 1 && r.skipped.newStock === 1, "for-parts (7000) is thrown out too");

for (const id of [2000, 2500, 3000, 4000, 5000, 6000]) {
  r = await get([item({ conditionId: id })]);
  ok(r.comps.length === 1, "condition " + id + " is kept");
}

r = await get([item({ endedAt: day(400) }), item({ endedAt: day(91) }), item({ endedAt: day(89) })]);
ok(r.comps.length === 1, "sales over 90 days old are thrown out");
ok(r.skipped.stale === 2, "  and counted");

r = await get([item({ endedAt: "" }), item()]);
ok(r.comps.length === 1 && r.skipped.stale === 1, "a sale with no date is not trusted");

r = await get([item({ soldPrice: "0" }), item({ soldPrice: null }), item()]);
ok(r.comps.length === 1 && r.skipped.badPrice === 2, "a sale with no price is thrown out");

r = await get([item({bestOfferAccepted:true}),item({soldCurrency:'CAD'}),item({soldPriceMax:'300'}),item()]);
ok(r.comps.length === 1, "undisclosed best offers, foreign currency and price ranges cannot establish a sold price");
r = await get([item({bestOfferAccepted:true,boaHydrated:true,boaAcceptedCurrency:'USD',boaAcceptedPrice:'280'})]);
ok(r.comps.length === 1 && r.comps[0].offer, "an explicitly hydrated accepted amount may be used");

r = await get([item()]);
ok(new URL(lastUrl).searchParams.get("conditionId") === "2000|2500|3000|4000|5000|6000",
   "the scrape asks SoldComps for used condition ids only");
ok(r.comps[0].basis === "sold", "what survives is labelled sold, not asking");
ok(r.comps[0].when === day(10), "  and carries the date it sold");
ok(typeof r.comps[0].fit === "string", "  and is classified like any other comp");

r = await get([item({ title: "Milwaukee 2744 Framing Nailer Piston Driver Assembly" })]);
ok(r.comps[0].fit === "part", "a parts listing is caught by the shared classifier");

/* THE VARIANT GATE, THE SAME ONE EBAY ALREADY RUNS.
   fitOf's fourth argument is the model name. eBay has passed it since the
   Flex-M landed in a Flex median; SoldComps called fitOf with three
   arguments, so the name-based gate never ran. "Spypoint Flex" has no
   digits, modelCodes() comes back empty, and without the name a Flex-M
   is just another camera. He is paying for these sold prices. A $49.99
   Flex-M in a base-Flex band is money out of the till. */
{
  const flex = (title, price) => item({ title, soldPrice: String(price),
    conditionId: 3000, endedAt: day(8) });
  stub([
    flex("SPYPOINT FLEX Trail Camera Wi-Fi Night Vision Waterproof microSD 1080p 100ft", 89),
    flex("SPYPOINT FLEX Cellular Trail Camera w/ Antenna - Green", 92),
    flex("SpyPoint Flex-M 28 MP 720P Video Cellular Camera", 50),
    flex("SPYPOINT FLEX-S Cellular Trail Camera", 55),
    flex("SPYPOINT FLEX-M2 Cellular Trail Camera 32MP 1080p 80 ft", 60),
  ]);
  r = await soldCompsFetch({ q: "Spypoint Flex", limit: 40, kind: "", env });
  const fits = Object.fromEntries(r.comps.map((c) => [c.what, c.fit]));
  ok(fits["SpyPoint Flex-M 28 MP 720P Video Cellular Camera"] === "wrong",
     "a Flex-M sold listing is marked wrong against Spypoint Flex");
  ok(fits["SPYPOINT FLEX-S Cellular Trail Camera"] === "wrong",
     "  and a Flex-S is the same kind of wrong");
  ok(fits["SPYPOINT FLEX-M2 Cellular Trail Camera 32MP 1080p 80 ft"] === "wrong",
     "  and a Flex-M2 too");
  ok(fits["SPYPOINT FLEX Trail Camera Wi-Fi Night Vision Waterproof microSD 1080p 100ft"] !== "wrong",
     "  while the base Flex itself still counts as a comp");
  ok(fits["SPYPOINT FLEX Cellular Trail Camera w/ Antenna - Green"] !== "wrong",
     "  and so does a Flex with an antenna");
}

for (const [status, code] of [[401, "soldcomps_auth"], [403, "soldcomps_auth"], [429, "soldcomps_quota"], [500, "soldcomps_error"]]) {
  stub([], status);
  let got = null;
  try { await soldCompsFetch({ q: "x", limit: 5, kind: "", env }); } catch (e) { got = e.code; }
  ok(got === code, "HTTP " + status + " raises " + code);
}

let got = null;
try { await soldCompsFetch({ q: "x", limit: 5, kind: "", env: {} }); } catch (e) { got = e.code; }
ok(got === "no_soldcomps_key", "no key raises rather than pretending");

/* ---- the reason given when it falls through ------------------------
   The ladder is SoldComps, then Insights, then asking prices. SoldComps
   knows the real reason it stood down - two sales in ninety days, or a
   spent quota. Insights always fails the same way, and its message used to
   overwrite the true one, so a thin item read as "eBay never granted us
   Insights". That is a permanent background fact, not what happened on
   THIS lookup, and the counter reads this line to decide whether to trust
   the number. */
const { ebayComps, ebayReset } = await import("../server/ebay.js");

function ladder({ soldItems }) {
  globalThis.fetch = async (url, opt) => {
    const u = String(url && url.url ? url.url : url);
    if (u.includes("sold-comps.com"))
      return { ok: true, status: 200, json: async () => ({ items: soldItems }) };
    if (u.includes("/identity/v1/oauth2/token")) {
      const body = String((opt && opt.body) || "");
      /* Insights is refused; Browse is granted. That is production. */
      if (body.includes("marketplace.insights"))
        return { ok: false, status: 400, json: async () => ({ error: "invalid_scope" }) };
      return { ok: true, status: 200, json: async () => ({ access_token: "t", expires_in: 7200 }) };
    }
    if (u.includes("item_summary/search"))
      return { ok: true, status: 200, json: async () => ({ itemSummaries:
        [{ title: "Milwaukee 2744 Framing Nailer", price: { value: "300" } },
         { title: "Milwaukee 2744 Framing Nailer M18", price: { value: "310" } }] }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
}
const fullEnv = { SOLDCOMPS_KEY: "sc_test", EBAY_CLIENT_ID: "a", EBAY_CLIENT_SECRET: "b" };

ebayReset();
ladder({ soldItems: [item(), item()] });          /* 2 usable — under the floor of 4 */
let res = await ebayComps({ q: "milwaukee 2744", limit: 40, kind: "Framing nailer", env: fullEnv });
ok(res.basis === "asking", "two sales is too thin to price on — falls through to asking");
ok(/only 2 used sales/.test(res.warning || ""), "  and says THAT, not the Insights boilerplate");
ok(!/Marketplace Insights/.test(res.warning || ""), "  the Insights message does not overwrite it");

ebayReset();
ladder({ soldItems: [item(), item(), item(), item(), item()] });
res = await ebayComps({ q: "milwaukee 2744", limit: 40, kind: "Framing nailer", env: fullEnv });
ok(res.basis === "sold" && res.source === "soldcomps", "five sales is enough — sold prices win");

ebayReset();
ladder({ soldItems: [] });
res = await ebayComps({ q: "milwaukee 2744", limit: 40, kind: "Framing nailer", env: { EBAY_CLIENT_ID: "a", EBAY_CLIENT_SECRET: "b" } });
ok(res.basis === "asking" && /Marketplace Insights/.test(res.warning || ""),
   "with no SoldComps key at all, the Insights message is still the right one");

/* ---- thumbnails ----------------------------------------------------
   The strip is evidence the counter checks against the thing in their
   hand, and every URL in it is written into an <img src> or an <a href>
   on that screen, from a service rather than from here. */
r = await get([item({ thumbnailUrl: "https://i.ebayimg.com/images/g/abc/s-l225.jpg" })]);
ok(r.comps[0].img === "https://i.ebayimg.com/images/g/abc/s-l225.jpg", "an https thumbnail is carried through");

r = await get([item({ thumbnailUrl: "http://i.ebayimg.com/x.jpg" })]);
ok(r.comps[0].img === "", "a plain-http thumbnail is dropped");

r = await get([item({ thumbnailUrl: "javascript:alert(1)" })]);
ok(r.comps[0].img === "", "a javascript: url is dropped");

r = await get([item({ thumbnailUrl: null }), item({ thumbnailUrl: 42 })]);
ok(r.comps[0].img === "" && r.comps[1].img === "", "a missing or non-string thumbnail is dropped");

r = await get([item({ thumbnailUrl: "https://i.ebayimg.com/" + "x".repeat(600) })]);
ok(r.comps[0].img.length === 300, "an absurdly long url is cut, not trusted whole");

r = await get([item()]);
ok(r.comps[0].img === "", "no thumbnail field means no image, not undefined");

/* Higher-tier and noise titles stay out unless the row's own name carries
   the word. A PS5 disc search that keeps a Pro listing is money out. */
console.log("\n  title noise stays out unless the row names it\n");
ok(soldTitleNoise("Sony PlayStation 5 Pro Console", "PlayStation 5 disc") === "pro",
   "a PS5 Pro listing is noise against PlayStation 5 disc");
ok(soldTitleNoise("Sony PlayStation 5 Slim Disc Console", "PlayStation 5 disc") === "slim",
   "  and a Slim listing is noise against the disc row");
ok(!soldTitleNoise("Sony PlayStation 5 Digital Edition", "PlayStation 5 digital"),
   "  while PlayStation 5 digital keeps digital");
ok(!soldTitleNoise("Sony PlayStation 5 Slim Console", "PlayStation 5 Slim"),
   "  and PlayStation 5 Slim keeps slim");
ok(!soldTitleNoise("Meta Quest Pro 256GB", "Meta Quest Pro"),
   "  Meta Quest Pro keeps pro");
ok(!soldTitleNoise("HTC Vive Pro 2 Headset", "HTC Vive Pro 2"),
   "  HTC Vive Pro 2 keeps pro");
ok(!soldTitleNoise("Zebco 33 Combo Rod and Reel", "Zebco 33 combo"),
   "  Zebco 33 combo keeps combo");
ok(soldTitleNoise("JBL Charge 5 Bundle with Case", "JBL Charge 5") === "bundle",
   "a Charge 5 bundle is noise");
ok(soldTitleNoise("JBL Charge 5 Lot of 2", "JBL Charge 5") === "lot",
   "  and a lot is noise");
ok(soldTitleNoise("HTC Vive Pro 2 Cable Only", "HTC Vive Pro 2") === "cable",
   "a Vive cable is noise even though the row keeps pro");
ok(soldTitleNoise("PS5 Disc Console For Parts", "PlayStation 5 disc") === "for parts",
   "for-parts is noise");
ok(soldTitleNoise("Sony PlayStation 5 Disc Console Brand New", "PlayStation 5 disc") === "brand new",
   "a brand new listing is noise against a used row");
ok(soldTitleNoise("JBL Flip 6 BNIB Sealed", "JBL Flip 6") === "bnib",
   "  BNIB is noise");
ok(soldTitleNoise("Audio-Technica ATH-M20x Factory Sealed", "Audio-Technica ATH-M20x") === "factory sealed",
   "  factory sealed is noise");
ok(soldTitleNoise("Nintendo Switch 2 Pro Controller NIB", "Nintendo Switch 2 Pro Controller") === "nib",
   "  NIB is noise");
ok(!soldTitleNoise("New Nintendo 2DS XL Console", "New Nintendo 2DS XL"),
   "  New Nintendo 2DS XL keeps the word new in its own name");
ok(fitOf("JBL Flip 6 Brand New In Box", modelCodes("JBL Flip 6"), [], "JBL Flip 6") === "wrong",
   "fitOf marks a brand-new Flip 6 wrong");
ok(fitOf("Sony PlayStation 5 Pro Console", modelCodes("PlayStation 5 disc"), [], "PlayStation 5 disc") === "wrong",
   "fitOf marks that Pro listing wrong");
ok(fitOf("Sony PlayStation 5 Disc Console", modelCodes("PlayStation 5 disc"), [], "PlayStation 5 disc") !== "wrong",
   "  and a plain disc console still counts");

stub([
  item({ title: "Sony PlayStation 5 Disc Console", soldPrice: "420" }),
  item({ title: "Sony PlayStation 5 Pro Console", soldPrice: "700" }),
  item({ title: "Sony PlayStation 5 Disc Console Bundle", soldPrice: "650" }),
]);
r = await soldCompsFetch({ q: "PlayStation 5 disc", limit: 40, kind: "", env });
ok(r.comps.find(c => /Pro/.test(c.what)).fit === "wrong", "SoldComps marks the Pro listing wrong");
ok(r.comps.find(c => /Bundle/.test(c.what)).fit === "wrong", "  and the bundle too");
ok(r.comps.find(c => c.what === "Sony PlayStation 5 Disc Console").fit !== "wrong",
   "  while the disc console stays a comp");
ok(/api\.sold-comps\.com/.test(lastUrl), "SoldComps still asks api.sold-comps.com — " + lastUrl);
ok(!/truegunvalue/i.test(lastUrl), "SoldComps does not fetch TrueGunValue — " + lastUrl);
ok(!/ebay\.com\/sch/i.test(lastUrl), "SoldComps does not fall through to an eBay search page — " + lastUrl);

globalThis.fetch = real;

console.log("\nsold comps: the book rows Price has to name\n");
{
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
  const prices = JSON.parse(readFileSync(join(ROOT, "prices.json"), "utf8"));
  /* Whatever the newest sold rows are this week. This was pinned to the 23
     Dec rows, so the first update to re-price thirty of them would have
     turned it red and stopped the update for doing its job. */
  const sold = prices.rows.filter((r) => /ebay\.com/.test(r[7] || "") && soldCountFromNote(r[8]) > 0);
  ok(sold.length >= 200, "the book still rests on real eBay sales — " + sold.length + " rows");
  const day = sold.map((r) => r[6]).sort().pop();
  const harvest = sold.filter((r) => r[6] === day);
  ok(harvest.every((r) => /^[hml]$/.test(r[5])), "every row from the newest update says how sure it is");
  const sample = harvest[0];
  const sel = { conf: sample[5], url: sample[7], note: sample[8], n: soldCountFromNote(sample[8]), date: day, lo: sample[3], hi: sample[4] };
  ok(/eBay|Saved market range/.test(bookBasis(sel)), "Price can name where the newest row came from — " + bookBasis(sel));
  ok(sourceBanner(sel).title.includes(fmtDay(day)), "Price can name its date — " + sourceBanner(sel).title);
  ok(pillLabel(sel, null, day) === fmtShortDay(day) + " comps", "  and the pill does too — " + pillLabel(sel, null, day));
  ok(!/Old range/i.test(pillLabel(sel, null, day) + sourceBanner(sel).title),
     "a harvest row never pills or banners Old range");
}

console.log(`\n  ${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
