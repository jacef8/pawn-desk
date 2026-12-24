/* Offer math for the counter. Same three buy caps as the old desk:
   category rate, dollar floor, and the multiple. Tightest one wins.
   A loan never goes above the buy. Money that changes hands rounds
   to the nearest five. */

import {
  BUY_DEFAULT, BUY_ITEM, BUY_FLOOR_DEF, BUY_MULT_DEF, CATALOG_AT_GOOD,
  COND, COMPLETE, LIQ_ADJ, PAWN_CAP, catById, catForRef, itemById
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
  if (!row) return { id: "estimate", label: "Book estimate" };
  if (row.live) return { id: "fresh", label: "Fresh comps" };
  const d = String(row.date || "");
  if (!d) return { id: "estimate", label: "Book estimate" };
  const age = daysBetween(d, today || todayStr());
  if (age <= 45) return { id: "fresh", label: "Fresh comps" };
  return { id: "old", label: "Old range" };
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
  const buyPct = Math.max(10, Math.min(90, buyBase + liqAdj));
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

  const loanLow = buyTooThin ? Math.max(1, Math.round(resale * Math.max(8, ltv - 12) / 100))
    : Math.min(loan, r5(resale * Math.max(8, ltv - 12) / 100));
  const loanHigh = buyTooThin ? Math.max(1, Math.min(Math.round(cap.pay), Math.round(resale * Math.min(100, ltv + 8) / 100)))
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
    note: hit.note || "",
    live: !!hit.live,
    liveMid: hit.liveMid || 0,
    cond: "good",
    complete: "complete",
    customResale: 0,
    model: ""
  };
}
