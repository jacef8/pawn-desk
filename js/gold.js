/* Melt math. Spot is dollars per troy ounce. Weight comes in as grams
   or pennyweight. Default offer is 72% of melt, shop-editable. */

import { GOLD_PURITY, TROY_OZ_G, DWT_G, MELT_PCT_DEF } from "./catalog.js";

export function toGrams(weight, unit) {
  const w = Number(weight) || 0;
  if (w <= 0) return 0;
  return unit === "dwt" ? w * DWT_G : w;
}

export function purityOf(karat) {
  const k = String(karat || "14K");
  if (GOLD_PURITY[k] != null) return GOLD_PURITY[k];
  const up = k.toUpperCase();
  if (GOLD_PURITY[up] != null) return GOLD_PURITY[up];
  return 0.5833;
}

export function metalOf(karat) {
  const k = String(karat || "");
  return k === ".925" || k === ".999" || /silver/i.test(k) ? "silver" : "gold";
}

export function meltPerGram(spot, karat) {
  const p = purityOf(karat);
  const s = Number(spot) || 0;
  if (!(s > 0 && p > 0)) return 0;
  return (s / TROY_OZ_G) * p;
}

export function meltPerDwt(spot, karat) {
  return meltPerGram(spot, karat) * DWT_G;
}

export function meltValue(spot, karat, weight, unit) {
  const g = toGrams(weight, unit);
  const per = meltPerGram(spot, karat);
  if (!(g > 0 && per > 0)) return 0;
  return per * g;
}

export function goldOffer(spot, karat, weight, unit, meltPct) {
  const melt = meltValue(spot, karat, weight, unit);
  const pct = meltPct != null ? Number(meltPct) : MELT_PCT_DEF;
  const offer = melt * (Math.max(0, Math.min(100, pct)) / 100);
  return { melt, offer, pct, grams: toGrams(weight, unit), purity: purityOf(karat) };
}

export function r5(n) {
  return Math.max(5, Math.round((Number(n) || 0) / 5) * 5);
}
