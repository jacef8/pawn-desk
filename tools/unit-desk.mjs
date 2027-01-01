#!/usr/bin/env node
/* Unit tests for the rewritten desk: search, offer math, rates, gold melt,
   and the storage keys that keep a device's deals and setup. */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BUY_DEFAULT, BUY_ITEM, CATALOG, ebayBlindReason } from "../js/catalog.js";
import { quote, buyRateFor, pawnCharge, resaleOf, freshness, soldCountFromNote, sourceBanner, offerReceipt, compsNeedCheck, bookBasis, fmtDay, fmtShortDay, sourceName, pillLabel, gunLiveTitle } from "../js/pricing.js";
import { buildIndex, search, pickName, lookupQuery, norm, isFirearm, gunBrokerUrl, gunWatcherUrl, trueGunValueUrl, trueGunValueKind, gunLookupQuery, isCaliberLike } from "../js/search.js";
import { goldOffer, meltValue, toGrams } from "../js/gold.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const prices = JSON.parse(readFileSync(join(ROOT, "prices.json"), "utf8"));

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ok    " + m); } else { fail++; console.log("  FAIL  " + m); } };

console.log("\n  rates that were already approved");
ok(BUY_DEFAULT.power === 35, "outdoor power buy is 35%");
ok(BUY_DEFAULT.elec === 30, "electronics aisle buy is 30%");
ok(BUY_DEFAULT.guns === 55, "firearms buy is 55%");
ok(BUY_DEFAULT.tools === 40, "tools buy is 40%");
ok(BUY_DEFAULT.hunt === 45, "hunting buy is 45%");
ok(BUY_DEFAULT.appl === 35, "appliances buy is 35%");
ok(BUY_DEFAULT.fit === 28, "fitness buy is 28%");
ok(BUY_ITEM.e4 === 30, "a phone keeps the 30% lock-risk rate");
ok(BUY_ITEM.e1 === 45, "a TV is 45%, not the phone rate");
ok(CATALOG.find((c) => c.id === "guns").ltv === 50, "firearm loan rate is 50%");
ok(CATALOG.find((c) => c.id === "elec").ltv === 25, "electronics loan rate is 25%");
ok(CATALOG.find((c) => c.id === "power").ltv === 35, "outdoor power loan rate is 35%");

console.log("\n  search");
ok(prices.rows.length >= 500, "the book did not empty out — " + prices.rows.length);
const idx = buildIndex(prices);
ok(idx.length > prices.rows.length, "index holds the book plus catalog and walk-in rows — " + idx.length);

ok(norm("kitchen aid") === "kitchenaid", "kitchen aid reads as KitchenAid");
ok(norm("Kitchen Aid mixer") === "kitchenaid mixer", "spaced Kitchen Aid folds before search");

const ka = search("KitchenAid", idx, 8);
ok(ka.length > 0, "KitchenAid returns a hit");
ok(/kitchenaid|stand mixer/i.test(ka[0].name), "first KitchenAid hit is the mixer — " + ka[0].name);
ok(pickName(ka[0]) === ka[0].name, "picking a row uses the row name, not a leftover fragment");
ok(!/^aid\b/i.test(pickName(ka[0])), "the pick is never the leftover word Aid");

const spaced = search("kitchen aid", idx, 8);
ok(spaced.length && /kitchenaid|stand mixer/i.test(spaced[0].name),
   "typed kitchen aid still finds the mixer — " + (spaced[0] && spaced[0].name));

const gun = search("Remington 870", idx, 8);
ok(gun.length && /870/.test(gun[0].name), "Remington 870 finds a book row — " + (gun[0] && gun[0].name));
ok(gun[0].kind === "model", "a named gun comes from the price book");

for (const [query,expected] of [["RRA","Rock River Arms"],["PSA","Palmetto State Armory"],["Primary Arms","Primary Arms"],["PSA Dagger","Palmetto State Armory Dagger"],["HK","Heckler & Koch"]]) {
  const hit = search(query,idx,1)[0];
  ok(hit?.kind==="maker" && hit.name===expected && !hit.value, query+" finds the maker without inventing a price");
}
for (const [query,expected] of [["AR15","ar:all"],["AR-15","ar:all"],["AR 15","ar:all"],["PSA AR15","ar:Palmetto State Armory"],["AR15 Rock River","ar:Rock River Arms"],["BCM AR-15","ar:Bravo Company Manufacturing"]]) {
  ok(search(query,idx,1)[0]?.id===expected,query+" finds "+expected);
}
const miss = search("zzzz-not-a-thing", idx, 8);
ok(miss.length === 0, "nonsense returns no fake match");

const qLookup = lookupQuery({ name: "Stand mixer — KitchenAid class", model: "" }, "kitchen aid");
ok(qLookup === "KitchenAid stand mixer", "live lookup asks for KitchenAid stand mixer, not Aid — " + qLookup);

console.log("\n  offer math");
ok(pawnCharge(100, 25) === 25, "25% of $100 is $25");
ok(pawnCharge(20, 25) === 5, "the $5 minimum still stands");
ok(pawnCharge(510, 25) === 127, "the charge floors, so $127.50 never prints as $128");

const rates = { buys: {}, ltvs: {}, buyFloor: 10, buyMult: 2, pawnPct: 25 };
ok(buyRateFor("power", "p1", rates) === 35, "a chainsaw uses the 35% outdoor rate");
ok(buyRateFor("elec", "e4", rates) === 30, "a phone uses 30%");
ok(buyRateFor("elec", "e1", rates) === 45, "a TV uses 45%");
ok(buyRateFor("elec", "e6", rates) === 30, "a speaker uses the 30% aisle rate");

const mixer = {
  catId: "tools", itemId: "", name: "Stand mixer — KitchenAid class",
  value: 120, lo: 0, hi: 0, liq: "fast", cond: "good", complete: "complete", customResale: 0
};
const qGood = quote(mixer, rates);
ok(qGood.resale > 0, "a catalog mixer has a resale — " + qGood.resale);
ok(qGood.loan <= qGood.buy, "the loan never goes above the buy — loan " + qGood.loan + " buy " + qGood.buy);
ok(qGood.buy % 5 === 0, "the buy rounds to $5 — " + qGood.buy);

const qFair = quote(Object.assign({}, mixer, { cond: "fair" }), rates);
ok(qFair.resale < qGood.resale, "Fair pays less than Good");
const qRough = quote(Object.assign({}, mixer, { cond: "rough" }), rates);
ok(qRough.resale < qFair.resale, "Rough pays less than Fair");
const qLike = quote(Object.assign({}, mixer, { cond: "like" }), rates);
ok(qLike.resale > qGood.resale, "Like New pays more than Good");
const qMiss = quote(Object.assign({}, mixer, { complete: "missing" }), rates);
ok(qMiss.resale < qGood.resale, "missing accessories cut the resale");
const qUnt = quote(Object.assign({}, mixer, { complete: "untested" }), rates);
ok(qUnt.resale < qGood.resale, "untested cuts the resale");

const hand = quote(Object.assign({}, mixer, { customResale: 150, cond: "rough" }), rates);
ok(hand.resale === 150, "a typed resale is not marked down again for condition — " + hand.resale);

const bookSel = {
  catId: "guns", itemId: "g1", name: "Remington 870 Express",
  lo: 300, hi: 400, liq: "fast", cond: "good", complete: "complete", customResale: 0
};
ok(resaleOf(bookSel, rates) === 350, "a book range prices at the midpoint in Good complete — " + resaleOf(bookSel, rates));
const qGun = quote(bookSel, rates);
ok(qGun.loan <= qGun.buy, "gun loan stays at or under the buy");
ok(qGun.charge === pawnCharge(qGun.loan, 25), "the ticket charge follows the loan");
ok(qGun.day30 === qGun.loan + qGun.charge, "day 30 is loan plus one charge");
ok(qGun.day60 === qGun.loan + qGun.charge * 2, "day 60 is loan plus two charges");

const customRate = quote(mixer, Object.assign({}, rates, { buys: { tools: 20 } }));
ok(customRate.buy <= qGood.buy, "a lower custom buy rate cannot raise the offer");

ok(freshness({ date: "2026-12-20" }, "2026-12-24").id === "fresh", "a 4-day-old row is fresh");
ok(freshness({ date: "2026-09-19" }, "2026-12-24").id === "old", "a September row is past 45 days");
ok(freshness({ live: true, date: "2026-01-01" }, "2026-12-24").id === "fresh", "a live lookup is fresh");
ok(freshness(null).id === "estimate", "no row is a book estimate");
ok(freshness({ date: "2026-09-19" }, "2026-12-24").label !== "Old range", "freshness no longer labels a stale row Old range");
ok(fmtShortDay("2026-09-19") === "Sep 19", "short dates print as Sep 19");
ok(pillLabel({ date: "2026-09-19" }, null, "2026-12-24") === "Sep 19 · needs check",
   "a stale saved row pills the date and asks for a check — " + pillLabel({ date: "2026-09-19" }, null, "2026-12-24"));
ok(pillLabel({ date: "2026-12-23" }, null, "2026-12-24") === "Dec 23 comps",
   "a fresh saved row pills the date and comps — " + pillLabel({ date: "2026-12-23" }, null, "2026-12-24"));
ok(pillLabel({ live: true, date: "2026-12-25", n: 55 }, { n: 55 }, "2026-12-25") === "Live comps",
   "live comps pill as Live comps");
ok(pillLabel({ live: true, date: "2026-12-25" }, { source: "truegunvalue", usedAvg: 1081.98 }, "2026-12-25") === "Live TrueGunValue",
   "a live TrueGunValue lookup pills as Live TrueGunValue");
ok(gunLiveTitle({ usedAvg: 1081.98, soldCount: 2389, filterMatched: 0 }) === "Live TrueGunValue · $1,081.98 used avg (2,389 sold)",
   "the live banner names the used avg and the sold count — " + gunLiveTitle({ usedAvg: 1081.98, soldCount: 2389, filterMatched: 0 }));
ok(gunLiveTitle({ usedAvg: 1081.98, soldCount: 2389, filterMatched: 4, filteredMedian: 1115, variantNorm: "12 gauge" })
   === "Live TrueGunValue · 12 GAUGE · 4 recent sales",
   "a caliber filter names the gauge and the matching sales");
ok(sourceBanner({ catId: "guns", name: "Browning A5", customResale: 0 }, { source: "truegunvalue", usedAvg: 1081.98, soldCount: 2389, filterMatched: 0 }).title
   === "Live TrueGunValue · $1,081.98 used avg (2,389 sold)",
   "the firearm banner uses the live TrueGunValue title");
ok(pillLabel({ date: "2026-09-19", customResale: 325 }, null, "2026-12-24") === "Custom price",
   "a typed resale pills as Custom price");
ok(pillLabel({ date: "" }, null, "2026-12-24") === "Category est.",
   "a catalog fallback pills as Category est.");
ok(pillLabel({ date: "2026-12-23", model: "VX-3HD" }, null, "2026-12-24") === "Check model",
   "a typed model on a fresh row still pills Check model");
{
  const uiSrc = readFileSync(join(ROOT, "js/ui.js"), "utf8");
  const priceSrc = readFileSync(join(ROOT, "js/pricing.js"), "utf8");
  ok(!/Old range/.test(uiSrc + priceSrc), "Price screen source has no Old range label");
  ok(/Caliber \/ Variant/.test(uiSrc), "the firearm card labels the field Caliber / Variant");
  ok(/e\.g\. 30-06 Gen 2, 12 ga, 9mm/.test(uiSrc), "the firearm placeholder names gauges and calibers");
  ok(/Model \/ Variant/.test(uiSrc), "non-firearm items still say Model / Variant");
  ok(/Checking TrueGunValue/.test(uiSrc), "the firearm lookup says Checking TrueGunValue");
}
ok(soldCountFromNote("21 eBay sales in the last 90 days") === 21, "harvest notes carry the sold count");
ok(soldCountFromNote("Super Mag or extra barrels add") === 0, "a plain note is not a sold count");

ok(fmtDay("2026-09-19") === "Sep 19, 2026", "dates print as Sep 19, 2026");
ok(sourceName("https://gunwatcher.com/gun-value-sold-information/market-price?itemName=ruger+10%2F22+carbine") === "GunWatcher",
   "a GunWatcher URL is named GunWatcher");
ok(sourceName("https://www.ebay.com/sch/i.html?_nkw=Leupold") === "eBay", "an eBay URL is named eBay");

const freshSel = {
  catId: "hunt", name: "Leupold VX-3HD", lo: 425, hi: 499, date: "2026-12-23",
  conf: "h", url: "https://www.ebay.com/sch/i.html?_nkw=Leupold%20VX-3HD&LH_Sold=1&LH_Complete=1",
  n: 21, note: "21 eBay sales in the last 90 days", cond: "good", complete: "complete", customResale: 0
};
ok(compsNeedCheck(freshSel) === false, "a fresh harvest row does not demand a live check");
ok(compsNeedCheck(Object.assign({}, freshSel, { model: "VX-3HD 4.5-14" })) === true, "a typed model asks for a live check");
ok(bookBasis(freshSel) === "eBay sold comps", "an h row from eBay is eBay sold comps — " + bookBasis(freshSel));
ok(sourceBanner(freshSel).title === "eBay sold comps · Dec 23, 2026", "fresh banner names the comps and the date — " + sourceBanner(freshSel).title);
ok(!/starter/i.test(sourceBanner(freshSel).title), "fresh banner does not say starter");
ok(sourceBanner({ date: "", cond: "good" }).title === "General category estimate", "catalog rows say the figure is a general category estimate");
ok(sourceBanner({ date: "2026-09-19", lo: 300, hi: 400, conf: "m" }).title === "Saved market range · Sep 19, 2026 (over 45d old)",
   "a September m row names the saved market range and the date — " + sourceBanner({ date: "2026-09-19", lo: 300, hi: 400, conf: "m" }).title);
ok(/Click below to pull real eBay sold prices/.test(sourceBanner({ date: "2026-09-19", lo: 300, hi: 400 }).note),
   "an old mixer still asks for eBay sold prices");
ok(sourceBanner({ date: "2026-09-19", lo: 400, hi: 500, conf: "l", url: "https://gunwatcher.com/x" }).title
   === "GunWatcher asking range · Sep 19, 2026 (over 45d old)",
   "an l row names the asking range and the source");
ok(sourceBanner(freshSel, null).title.indexOf("Live") < 0, "a saved harvest row is not labelled live");
const liveBan = sourceBanner({ live: true, n: 55, lo: 150, hi: 229, date: "2026-12-25" }, { n: 55, lo: 150, hi: 229, basis: "sold" });
ok(liveBan.title === "Live eBay sold comps · 55 recent sales ($150–$229)", "live comps name the count and the range — " + liveBan.title);
ok(sourceBanner(Object.assign({}, freshSel, { customResale: 325 })).title === "Using your custom resale of $325",
   "a typed resale is named on the banner");

const rugerHit = search("Ruger 10/22", idx, 1)[0];
ok(rugerHit && rugerHit.conf === "m", "the book row carries its h/m/l code — " + (rugerHit && rugerHit.conf));
ok(rugerHit && /gunwatcher\.com/.test(rugerHit.url), "the book row carries the GunWatcher page");

const gunSel = {
  catId: "guns", itemId: "g6", name: "Ruger 10/22",
  lo: 215, hi: 300, date: "2026-09-19", conf: "m",
  url: "https://gunwatcher.com/gun-value-sold-information/market-price?itemName=ruger+10%2F22+carbine",
  note: "Walnut, older or stainless higher", cond: "good", complete: "complete", customResale: 0, model: ""
};
ok(isFirearm(gunSel), "a Ruger 10/22 is a firearm");
ok(!isFirearm({ catId: "guns", name: "Gun safe" }), "a gun safe is not a firearm");
ok(!isFirearm({ catId: "tools", name: "Stand mixer — KitchenAid class" }), "a mixer is not a firearm");
ok(!!ebayBlindReason("guns", "g6", "Ruger 10/22"), "eBay is still blind on a firearm");
const gunBan = sourceBanner(gunSel);
ok(gunBan.title === "GunWatcher range · Sep 19, 2026 (over 45d old)", "an old gun row names GunWatcher and the save date — " + gunBan.title);
ok(!/starter/i.test(gunBan.title + " " + gunBan.note), "the gun banner does not say starter");
ok(!/eBay/i.test(gunBan.note), "a firearm banner never asks for eBay — " + gunBan.note);
ok(/TrueGunValue/.test(gunBan.note) && /GunBroker/.test(gunBan.note) && /GunWatcher/.test(gunBan.note),
   "a firearm banner points at TrueGunValue, GunBroker and GunWatcher — " + gunBan.note);
ok(/Custom Resale/.test(gunBan.note), "a firearm banner says where to type the going price — " + gunBan.note);
const gunModelBan = sourceBanner(Object.assign({}, gunSel, { model: "Takedown" }));
ok(!/eBay/i.test(gunModelBan.note), "typing a gun model still does not ask for eBay — " + gunModelBan.note);
const tvBan = sourceBanner({ catId: "elec", itemId: "e1", name: "Television", date: "", cond: "good" });
ok(!/eBay sold prices/.test(tvBan.note), "a TV banner does not ask for eBay sold prices — " + tvBan.note);
ok(/Custom Resale/.test(tvBan.note), "a TV banner says to type the resale — " + tvBan.note);
const quadBan = sourceBanner({ catId: "rolling", itemId: "r1", name: "ATV / four wheeler", date: "", cond: "good" });
ok(!/eBay sold prices/.test(quadBan.note), "a quad banner does not ask for eBay sold prices — " + quadBan.note);

const gb = gunBrokerUrl(gunSel);
ok(/gunbroker\.com\/All\/search\/completed\?Keywords=/.test(gb), "GunBroker opens completed auctions — " + gb);
ok(/Ruger/.test(decodeURIComponent(gb)) && /10/.test(decodeURIComponent(gb)), "GunBroker searches the item name — " + gb);
const gw = gunWatcherUrl(gunSel);
ok(gw === gunSel.url, "GunWatcher uses the book page when no model is typed — " + gw);
const gwModel = gunWatcherUrl(Object.assign({}, gunSel, { model: "Takedown" }));
ok(/gunwatcher\.com/.test(gwModel), "GunWatcher still opens with a model typed — " + gwModel);
ok(/Takedown/i.test(decodeURIComponent(gwModel.replace(/\+/g, " "))), "GunWatcher query includes the typed model — " + gwModel);
ok(/1022/.test(decodeURIComponent(gwModel.replace(/\+/g, " "))) || /10(?:%2F|\/)22/i.test(gwModel),
   "GunWatcher query still names the 10/22 — " + gwModel);
ok(!/10(?:%2F|\/)22/i.test(gwModel) || /carbine|1022/i.test(gwModel),
   "GunWatcher does not search a bare 10/22, which lands on Mark IV pistols — " + gwModel);
const gbModel = gunBrokerUrl(Object.assign({}, gunSel, { model: "Takedown" }));
ok(/Takedown/i.test(decodeURIComponent(gbModel)), "GunBroker query includes the typed model — " + gbModel);

const tgv = trueGunValueUrl(gunSel);
ok(/truegunvalue\.com\/rifle\//.test(tgv), "TrueGunValue opens the rifle price page for a 10/22 — " + tgv);
ok(/Ruger-10-22/i.test(tgv), "TrueGunValue turns 10/22 into 10-22 — " + tgv);
ok(!/10\/22/.test(tgv) && !/10%2F22/i.test(tgv), "TrueGunValue does not put a slash in the path — " + tgv);
ok(!/1022/.test(tgv), "TrueGunValue does not search 1022, which is a thinner record — " + tgv);
ok(/price-historical-value$/.test(tgv), "TrueGunValue lands on the used-sold price page — " + tgv);
const tgvModel = trueGunValueUrl(Object.assign({}, gunSel, { model: "Takedown" }));
ok(/Takedown/i.test(tgvModel), "TrueGunValue query includes the typed model — " + tgvModel);
ok(/rifle\/Ruger-10-22-Takedown\/price-historical-value$/i.test(tgvModel),
   "TrueGunValue Takedown is the rifle takedown page — " + tgvModel);
ok(isCaliberLike("12 ga") && isCaliberLike("9mm") && isCaliberLike("stainless"), "12 ga, 9mm and stainless read as calibers");
for (const model of ["30-06", "Gen2", "30-06 Gen II", "Gen 2 30-06"]) {
  ok(gunLookupQuery({ name: "Ruger American Rifle", model }) === "Ruger American Rifle", model + " filters the base page");
}
ok(!isCaliberLike("Takedown"), "Takedown is a model, not a caliber");
ok(gunLookupQuery({ name: "Browning A5", model: "12 ga" }) === "Browning A5",
   "a typed gauge does not get glued onto the TrueGunValue model name");
ok(gunLookupQuery({ name: "Ruger 10/22", model: "Takedown" }) === "Ruger 10/22 Takedown",
   "a typed model still rides on the TrueGunValue query");
const tgvGauge = trueGunValueUrl({ catId: "guns", itemId: "g2", name: "Browning A5", model: "12 ga" });
ok(/shotgun\/Browning-A5\/price-historical-value$/i.test(tgvGauge),
   "typing 12 ga leaves the Browning A5 TrueGunValue page — " + tgvGauge);
ok(trueGunValueKind({ itemId: "g7", name: "Glock 19" }) === "pistol", "a Glock 19 is a TrueGunValue pistol");
ok(trueGunValueKind({ itemId: "g1", name: "Remington 870 Express" }) === "shotgun", "an 870 is a TrueGunValue shotgun");
const tgvGlock = trueGunValueUrl({ catId: "guns", itemId: "g7", name: "Glock 19", model: "" });
ok(/pistol\/Glock-19\/price-historical-value$/i.test(tgvGlock), "Glock 19 opens the pistol page — " + tgvGlock);
const tgv870 = trueGunValueUrl({ catId: "guns", itemId: "g1", name: "Remington 870 Express", model: "" });
ok(/shotgun\/Remington-870-Express\/price-historical-value$/i.test(tgv870), "an 870 Express opens the shotgun page — " + tgv870);
ok(!/pistol\/Ruger-10-22/i.test(tgv), "a 10/22 is not sent to the pistol path, which lands on Mark IV guns — " + tgv);

const recSel = Object.assign({}, freshSel, { catId: "hunt", liq: "fast" });
const recQ = quote(recSel, rates);
const rec = offerReceipt(recSel, recQ, "loan", null);
ok(/Dec 23, 2026 eBay sold comps/.test(rec.line1), "receipt names the date and the sold comps — " + rec.line1);
ok(/\$425–\$499/.test(rec.line1), "receipt names the saved range — " + rec.line1);
ok(/resale/.test(rec.line1), "receipt names the used resale — " + rec.line1);
const gunRec = offerReceipt(gunSel, quote(gunSel, rates), "loan", null);
ok(/Sep 19, 2026 GunWatcher range/.test(gunRec.line1) && /\$215–\$300/.test(gunRec.line1),
   "an old gun receipt names the GunWatcher date and range — " + gunRec.line1);
ok(!/starter/i.test(gunRec.line1), "the gun receipt does not say starter");
const liveRec = offerReceipt(
  { catId: "tools", name: "galaxy watch ultra", lo: 150, hi: 229, live: true, liveMid: 180, n: 55, cond: "good", complete: "complete", customResale: 0 },
  quote({ catId: "tools", lo: 150, hi: 229, live: true, liveMid: 180, n: 55, cond: "good", complete: "complete", customResale: 0 }, rates),
  "loan",
  { n: 55, lo: 150, hi: 229, mid: 180, basis: "sold" }
);
ok(/55 live eBay sold listings/.test(liveRec.line1) && /\$150–\$229/.test(liveRec.line1),
   "a live receipt names the sold listings — " + liveRec.line1);
ok(/Good · Complete · /.test(rec.line2) && /Pawn Loan/.test(rec.line2), "receipt names condition and the loan rate — " + rec.line2);
const recBuy = offerReceipt(recSel, recQ, "buy", null);
ok(/Buy Outright/.test(recBuy.line2), "toggling Buy Outright rewrites the receipt — " + recBuy.line2);
const recHand = offerReceipt(Object.assign({}, recSel, { customResale: 150 }), quote(Object.assign({}, recSel, { customResale: 150 }), rates), "loan", null);
ok(/From your custom resale → \$150 resale/.test(recHand.line1), "a typed resale is named on the receipt — " + recHand.line1);

console.log("\n  gold melt");
ok(Math.abs(toGrams(10, "dwt") - 15.5517384) < 1e-6, "10 dwt is 15.55 grams");
const melt = meltValue(2400, "14K", 10, "g");
const expect = (2400 / 31.1035) * 0.5833 * 10;
ok(Math.abs(melt - expect) < 0.01, "10g 14K melt matches spot × purity × grams — " + melt.toFixed(2));
const offer = goldOffer(2400, "14K", 10, "g", 72);
ok(Math.abs(offer.offer - melt * 0.72) < 0.01, "default offer is 72% of melt");
const sil = goldOffer(30, ".925", 20, "g", 72);
ok(sil.melt > 0 && sil.offer === sil.melt * 0.72, "sterling uses .925 and 72%");
ok(goldOffer(2400, "24K", 0, "g", 72).offer === 0, "no weight means no offer");

console.log("\n  " + pass + " passed, " + fail + " failed\n");
process.exit(fail ? 1 : 0);
