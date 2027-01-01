/* Offer math for the counter. Same three buy caps as the old desk:
   category rate, dollar floor, and the multiple. Tightest one wins.
   A loan never goes above the buy. Money that changes hands rounds
   to the nearest five. */

import {
  BUY_DEFAULT, BUY_ITEM, BUY_FLOOR_DEF, BUY_MULT_DEF, CATALOG_AT_GOOD,
  COND, COMPLETE, LIQ_ADJ, PAWN_CAP, catById, catForRef, itemById, ebayBlindReason, isFirearm
} from "./catalog.js";

export function money(n) {
  const v = Math.round(Number(n) || 0);
  return "$" + v.toLocaleString("en-US");
}

export function r5(n) {
  return Math.max(5, Math.round((Number(n) || 0) / 5) * 5);
}

export function pawnCharge(loan, pct) {
  const p = Math.min(PAWN_CAP, Math.max(0, Number(pct) || 0));
  return Math.max(5, Math.floor((Number(loan) || 0) * p / 100));
}

export function pawnLadder(loan, charge) {
  const p = Number(loan) || 0, c = Number(charge) || 0;
  return [
    { k: "Day 30, ticket matures", due: p + c },
    { k: "Day 31–60", due: p + c * 2 },
    { k: "Day 60, forfeit", due: p + c * 2 }
  ];
}

export function freshness(row, today) {
  if (!row) return { id: "estimate", label: "Category est." };
  if (row.live) return { id: "fresh", label: "Live comps" };
  const d = String(row.date || "");
  if (!d) return { id: "estimate", label: "Category est." };
  const age = daysBetween(d, today || todayStr());
  if (age <= 45) return { id: "fresh", label: "Fresh comps" };
  return { id: "old", label: "Needs check" };
}

export function soldCountFromNote(note) {
  const s = String(note || "");
  const m = s.match(/(\d+)\s+(?:eBay\s+)?(?:sales|sold prices|sold listings)/i)
    || s.match(/(\d+)\s+listings/i);
  return m ? Number(m[1]) : 0;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function fmtDay(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  const mon = MONTHS[Number(m[2]) - 1];
  if (!mon) return "";
  return mon + " " + Number(m[3]) + ", " + m[1];
}

export function fmtShortDay(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  const mon = MONTHS[Number(m[2]) - 1];
  if (!mon) return "";
  return mon + " " + Number(m[3]);
}

/* Short badge next to the item name. The banner under it carries the
   source; this pill has to stay on one line beside a long name. */
export function pillLabel(sel, live, today) {
  if (!sel) return "Category est.";
  if (Number(sel.customResale) > 0) return "Custom price";
  if (live && live.source === "truegunvalue") return "Live TrueGunValue";
  if ((live && live.n) || sel.live) return "Live comps";
  const fr = freshness(sel, today);
  if (String(sel.model || "").trim() && fr.id === "fresh") return "Check model";
  if (fr.id === "estimate") return "Category est.";
  const day = fmtShortDay(sel.date);
  if (fr.id === "old") return day ? day + " · needs check" : "Needs check";
  return day ? day + " comps" : "Fresh comps";
}

export function pillKind(sel, live, today) {
  if (!sel) return "estimate";
  if (Number(sel.customResale) > 0) return "fresh";
  if (live && live.source === "truegunvalue") return "fresh";
  if ((live && live.n) || sel.live) return "fresh";
  const fr = freshness(sel, today);
  if (compsNeedCheck(sel)) return "need";
  return fr.id;
}

const SOURCE_HOST = {
  "gunwatcher.com": "GunWatcher",
  "ebay.com": "eBay",
  "pricecharting.com": "PriceCharting",
  "swappa.com": "Swappa",
  "jdpower.com": "JD Power",
  "truegunvalue.com": "TrueGunValue",
  "gunbroker.com": "GunBroker",
  "underpriced.app": "Underpriced",
  "axedb.com": "AxeDB",
  "tractorhouse.com": "TractorHouse",
  "opeforum.com": "OPE Forum",
  "golfcartsearch.com": "Golf Cart Search",
  "machinerytrader.com": "MachineryTrader",
  "machinerypete.com": "Machinery Pete",
  "hunttalk.com": "Hunt Talk",
  "rokslide.com": "Rokslide",
  "webuyguns.com": "We Buy Guns",
  "treetrader.com": "TreeTrader",
  "used.equipmentshare.com": "EquipmentShare",
  "lambertpawn.com": "Lambert Pawn",
  "in-depthoutdoors.com": "In-Depth Outdoors"
};

export function sourceName(url) {
  const raw = String(url || "").trim();
  if (!raw) return "";
  let host = "";
  try { host = new URL(raw).hostname.replace(/^www\./i, "").toLowerCase(); }
  catch (e) {
    const m = raw.match(/([a-z0-9.-]+\.[a-z]{2,})/i);
    host = m ? m[1].replace(/^www\./i, "").toLowerCase() : "";
  }
  if (!host) return "";
  if (SOURCE_HOST[host]) return SOURCE_HOST[host];
  const parts = host.split(".");
  const base = parts.length >= 2 ? parts[parts.length - 2] : parts[0];
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : "";
}

/* h / m / l plus the page the row was saved from, in words a clerk
   can read without knowing the book codes. */
export function bookBasis(sel) {
  const src = sourceName(sel && sel.url);
  const conf = String((sel && sel.conf) || "");
  const n = (sel && sel.n) || soldCountFromNote(sel && sel.note);
  const ebay = src === "eBay" || /ebay\.com/i.test(String((sel && sel.url) || ""));
  if (conf === "l") return src ? src + " asking range" : "Listed asking range";
  if (conf === "h" || (ebay && n)) {
    if (src && src !== "eBay") return src + " sold comps";
    return "eBay sold comps";
  }
  if (conf === "m") return src ? src + " range" : "Saved market range";
  if (src) return src + " range";
  if (ebay) return "eBay sold comps";
  return "Saved market range";
}

export function compsNeedCheck(sel) {
  if (!sel) return false;
  if (String(sel.model || "").trim()) return true;
  return freshness(sel).id !== "fresh";
}

function compsCue(sel) {
  if (isFirearm(sel)) {
    return "Check TrueGunValue, GunBroker, or GunWatcher below. If the book looks off, type the going price into Custom Resale $.";
  }
  if (sel && ebayBlindReason(sel.catId, sel.itemId, sel.name)) {
    return "eBay cannot price this one. Type what it resells for into Custom Resale $.";
  }
  return "Click below to pull real eBay sold prices.";
}

export function sourceBanner(sel, live) {
  const fr = freshness(sel);
  const cue = compsCue(sel);
  if (sel && sel.customResale > 0) {
    return {
      kind: "fresh",
      title: "Using your custom resale of " + money(sel.customResale),
      note: ""
    };
  }
  if (live && live.source === "truegunvalue") {
    return { kind: "fresh", title: gunLiveTitle(live), note: gunLiveNote(live) };
  }
  const liveN = (live && live.n) || ((sel && sel.live) ? (sel.n || 0) : 0);
  if (liveN) {
    const basis = (live && live.basis) || "sold";
    const lo = (live && live.lo) || (sel && sel.lo) || 0;
    const hi = (live && live.hi) || (sel && sel.hi) || 0;
    const range = lo && hi ? " (" + money(lo) + "–" + money(hi) + ")" : "";
    if (basis === "sold") {
      return {
        kind: "fresh",
        title: "Live eBay sold comps · " + liveN + " recent sales" + range,
        note: ""
      };
    }
    return {
      kind: "need",
      title: "Live eBay asking prices · " + liveN + " listings" + range,
      note: "Asks run high. Type a resale if you know it."
    };
  }
  const modelCue = compsNeedCheck(sel) && String(sel && sel.model || "").trim() && fr.id === "fresh";
  if (fr.id === "fresh") {
    const when = sel && sel.date ? " · " + fmtDay(sel.date) : "";
    return {
      kind: modelCue ? "need" : "fresh",
      title: bookBasis(sel) + when,
      note: modelCue ? cue : ""
    };
  }
  if (fr.id === "old") {
    const when = sel && sel.date ? " · " + fmtDay(sel.date) : "";
    return {
      kind: "need",
      title: bookBasis(sel) + when + " (over 45d old)",
      note: cue
    };
  }
  return {
    kind: "need",
    title: "General category estimate",
    note: cue
  };
}

function gunMoney(n) {
  const v = Number(n) || 0;
  if (!(v > 0)) return "";
  return "$" + v.toLocaleString("en-US", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
}

export function gunLiveTitle(live) {
  if (!live) return "Live TrueGunValue";
  const sold = live.soldCount ? " (" + Number(live.soldCount).toLocaleString("en-US") + " sold)" : "";
  if (live.filterMatched >= 2 && live.filteredMedian > 0) {
    const gauge = String(live.variantNorm || live.variant || "").toUpperCase();
    return "Live TrueGunValue · " + gauge + " · " + live.filterMatched + " recent sales";
  }
  const avg = gunMoney(live.usedAvg);
  return "Live TrueGunValue · " + (avg ? avg + " used avg" : "used avg") + sold;
}

export function gunLiveNote(live) {
  if (!live) return "";
  if (String(live.variant || "").trim() && live.filterMatched < 2) {
    return "Too few " + (live.variantNorm || live.variant) + " sales. Using the overall model average.";
  }
  return "";
}

export function offerReceipt(sel, q, mode, live) {
  const resale = money(Math.round((q && q.resale) || 0));
  let line1 = "From a general category estimate → " + resale + " resale";
  if (sel && sel.customResale > 0) {
    line1 = "From your custom resale → " + resale + " resale";
  } else if (live && live.source === "truegunvalue") {
    line1 = "From " + gunLiveTitle(live) + " → " + resale + " resale";
  } else if ((live && live.n) || (sel && sel.live && sel.n)) {
    const n = (live && live.n) || sel.n;
    const lo = (live && live.lo) || (sel && sel.lo) || 0;
    const hi = (live && live.hi) || (sel && sel.hi) || 0;
    const sold = !live || live.basis === "sold";
    const kind = sold ? "live eBay sold listings" : "live eBay asking prices";
    line1 = "From " + (live?.exactCode ? live.exactCode + " · " : "") + n + " " + kind + " (" + money(lo) + "–" + money(hi) + ") → " + resale + " resale";
  } else if (sel && (sel.lo || sel.hi)) {
    const range = money(sel.lo) + "–" + money(sel.hi);
    const basis = bookBasis(sel);
    const when = sel.date ? fmtDay(sel.date) + " " : "";
    line1 = "From " + when + basis + " (" + range + ") → " + resale + " resale";
  }
  const cond = (COND[sel && sel.cond] || COND.good).label;
  const comp = (COMPLETE[sel && sel.complete] || COMPLETE.complete).label;
  const loan = mode !== "buy";
  const rate = loan ? ((q && q.ltv) || 0) + "% Pawn Loan" : ((q && q.buyPct) || 0) + "% Buy Outright";
  const sug = loan ? (q && q.loan) : (q && q.buy);
  const line2 = cond + " · " + comp + " · " + rate + " = " + money(sug || 0);
  return { line1, line2 };
}

export function todayStr(d) {
  const x = d || new Date();
  const p = (n) => String(n).padStart(2, "0");
  return x.getFullYear() + "-" + p(x.getMonth() + 1) + "-" + p(x.getDate());
}

function daysBetween(a, b) {
  const t0 = Date.parse(a + "T12:00:00");
  const t1 = Date.parse(b + "T12:00:00");
  if (!t0 || !t1) return 999;
  return Math.round((t1 - t0) / 86400000);
}

export function midOf(lo, hi) {
  const a = Number(lo) || 0, b = Number(hi) || 0;
  if (a > 0 && b > 0) return (a + b) / 2;
  return a || b || 0;
}

export function buyRateFor(catId, itemId, rates) {
  const custom = rates && rates.buys && rates.buys[catId];
  if (custom != null && custom !== "") return Number(custom);
  if (itemId && BUY_ITEM[itemId] != null) return BUY_ITEM[itemId];
  if (BUY_DEFAULT[catId] != null) return BUY_DEFAULT[catId];
  const cat = catById(catId);
  return Math.min(90, (cat.ltv || 30) + 5);
}

export function loanRateFor(catId, rates) {
  const custom = rates && rates.ltvs && rates.ltvs[catId];
  if (custom != null && custom !== "") return Number(custom);
  return catById(catId).ltv;
}

/* The resale the offer is built on.
   Book rows are a used range for a typical Good, complete one.
   Catalog figures were stored a step above Good, so they still take
   the 0.8 that keeps Good where it was.
   A number the clerk typed is taken as-is: they already saw the wear. */
export function resaleOf(sel, rates) {
  if (!sel) return 0;
  const cond = COND[sel.cond] || COND.good;
  const comp = COMPLETE[sel.complete] || COMPLETE.complete;
  const cat = catById(sel.catId);
  let completeMult = 1;
  if (sel.complete === "missing") {
    completeMult = Number(cat.complete && cat.complete.mult) || COMPLETE.missing.mult;
  } else if (sel.complete === "untested") {
    completeMult = COMPLETE.untested.mult;
  }

  if (sel.customResale > 0) return Number(sel.customResale);

  let base = 0;
  let fromCatalog = false;
  if (sel.liveMid > 0) base = Number(sel.liveMid);
  else if (sel.lo > 0 || sel.hi > 0) base = midOf(sel.lo, sel.hi);
  else if (sel.value > 0) { base = Number(sel.value); fromCatalog = true; }

  const condMult = cond.mult;
  if (fromCatalog) return base * CATALOG_AT_GOOD * condMult * completeMult;
  return base * condMult * completeMult;
}

export function quote(sel, rates) {
  rates = rates || {};
  const catId = (sel && sel.catId) || "tools";
  const cat = catById(catId);
  const itemId = sel && sel.itemId;
  const liq = (sel && sel.liq) || "normal";
  const liqAdj = LIQ_ADJ[liq] != null ? LIQ_ADJ[liq] : -5;
  const resale = resaleOf(sel, rates);
  const buyFloor = Math.max(0, Number(rates.buyFloor != null ? rates.buyFloor : BUY_FLOOR_DEF));
  const buyMult = Math.max(1, Number(rates.buyMult != null ? rates.buyMult : BUY_MULT_DEF));
  const buyBase = buyRateFor(catId, itemId, rates);
  /* A rate set for one kind of item is the whole rate. Nothing is added or taken off. */
  const own = itemId && rates.itemBuys ? Number(rates.itemBuys[itemId]) || 0 : 0;
  const buyPct = Math.max(10, Math.min(90, own || buyBase + liqAdj));
  const loanBase = loanRateFor(catId, rates);
  const ltv = Math.max(8, Math.min(90, loanBase + liqAdj));

  const capRate = { k: "rate", pay: resale * buyPct / 100 };
  const capFloor = { k: "floor", pay: resale - buyFloor };
  const capMult = { k: "mult", pay: resale / buyMult };
  const cap = [capRate, capFloor, capMult].sort((a, b) => a.pay - b.pay)[0];
  const buyTooThin = cap.pay < 5;
  const buy = buyTooThin ? Math.max(1, Math.round(cap.pay)) : r5(cap.pay);

  const lendWant = Math.round(resale * ltv / 100);
  const targetRaw = Math.min(lendWant, cap.pay);
  const loan = buyTooThin ? Math.max(1, Math.round(targetRaw)) : Math.min(buy, r5(targetRaw));

  const loanLow = buyTooThin ? loan
    : Math.min(loan, r5(resale * Math.max(8, ltv - 12) / 100));
  const loanHigh = buyTooThin ? loan
    : Math.min(buy, r5(resale * Math.min(100, ltv + 8) / 100));

  const buyLow = buyTooThin ? buy : Math.max(5, r5(buy * 0.85));
  const buyHigh = buyTooThin ? buy : Math.min(r5(cap.pay), r5(buy * 1.1));

  const pawnPct = rates.pawnPct != null ? rates.pawnPct : 25;
  const charge = pawnCharge(loan, pawnPct);

  return {
    cat, catId, itemId, resale, buy, loan, ltv, buyPct, buyBase, buyFloor, buyMult,
    buyCapBy: cap.k, buyTooThin, loanLow, loanHigh, buyLow, buyHigh,
    charge, pawnPct, liq, liqAdj,
    day30: loan + charge,
    day60: loan + charge * 2
  };
}

export function capWhy(q) {
  if (!q) return "";
  if (q.buyCapBy === "rate") return q.buyPct + "% of resale";
  if (q.buyCapBy === "floor") return "leaving you the " + money(q.buyFloor) + " you asked to clear";
  return q.buyMult + "× your money back";
}

export function selectionFromHit(hit) {
  if (!hit) return null;
  const cat = hit.catId ? catById(hit.catId) : catForRef(hit.ref || hit.itemId);
  const found = hit.itemId ? itemById(hit.itemId) : null;
  return {
    kind: hit.kind,
    id: hit.id,
    name: hit.name,
    catId: cat.id,
    catLabel: cat.label,
    itemId: hit.itemId || (found && found.item.id) || "",
    ref: hit.ref || hit.itemId || "",
    lo: hit.lo || 0,
    hi: hit.hi || 0,
    value: hit.value || 0,
    liq: hit.liq || (found && found.item.liq) || "normal",
    date: hit.date || "",
    url: hit.url || "",
    conf: hit.conf || "",
    note: hit.note || "",
    live: !!hit.live,
    liveMid: hit.liveMid || 0,
    n: hit.n || soldCountFromNote(hit.note),
    cond: "good",
    complete: "complete",
    customResale: 0,
    model: ""
  };
}
