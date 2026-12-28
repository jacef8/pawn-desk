/* Talks to the shop's Railway service. Sold comps go to /ebay, which is
   the SoldComps door the harvest already uses. /sold is tried first in
   case that alias is live. Metals try /metals, then the public spot
   feed, then whatever the clerk typed. */

import { loadServer } from "./storage.js";

function base() {
  return String(loadServer().url || "").replace(/\/+$/, "");
}

function token() {
  return loadServer().token || "";
}

async function readJson(r) {
  try { return await r.json(); } catch (e) { return null; }
}

export async function ping() {
  const u = base();
  if (!u) return { ok: false, code: "no_server", say: "No server address saved yet." };
  try {
    const r = await fetch(u + "/limits", { cache: "no-store", headers: token() ? { "x-pawn-token": token() } : {}, signal: AbortSignal.timeout(12000) });
    const j = await readJson(r);
    if (!r.ok || !j) return { ok: false, code: "bad", say: "The service answered, but not with a limits page." };
    if (j.shopAuthorized === false) return { ok: false, code: "bad_token", say: token() ? "Token rejected. Check Setup." : "Enter the shop token in Setup." };
    const sold = j.ebay && (j.ebay.soldSource || j.ebay.sold);
    return {
      ok: true,
      say: sold ? "Connected. Sold prices are on." : "Connected.",
      limits: j
    };
  } catch (e) {
    return { ok: false, code: "down", say: "Nothing answered at that address." };
  }
}

export async function fetchGunComps(q, category, variant, refresh = false) {
  const u = base();
  if (!u) throw Object.assign(new Error("no_server"), { code: "no_server" });
  const params = new URLSearchParams();
  params.set("q", String(q || "").slice(0, 120));
  if (category) params.set("category", String(category));
  if (refresh) params.set("refresh", "1");
  if (variant) params.set("variant", String(variant).slice(0, 40));
  const r = await fetch(u + "/gun-comps?" + params.toString(), {
    cache: "no-store",
    headers: token() ? { "x-pawn-token": token() } : {},
    signal: AbortSignal.timeout(45000)
  });
  const j = await readJson(r);
  if (!r.ok || !j || j.ok === false) {
    const err = new Error((j && j.code) || "lookup_failed");
    err.code = (j && j.code) || "lookup_failed";
    err.body = j;
    throw err;
  }
  return j;
}

export async function fetchSold(q, kind) {
  const u = base();
  if (!u) throw Object.assign(new Error("no_server"), { code: "no_server" });
  const body = JSON.stringify({ q: String(q || "").slice(0, 120), limit: 40, kind: kind || "", via: "soldcomps" });
  const headers = { "content-type": "application/json", "x-pawn-token": token() };
  const tryPath = async (path) => {
    const r = await fetch(u + path, {
      method: "POST", headers, body, signal: AbortSignal.timeout(30000)
    });
    const j = await readJson(r);
    return { r, j };
  };
  let got = await tryPath("/sold");
  if (!got.r.ok || !got.j || got.j.ok === false) got = await tryPath("/ebay");
  const j = got.j;
  if (!got.r.ok || !j || !j.ok) {
    const err = new Error((j && j.code) || "lookup_failed");
    err.code = (j && j.code) || "lookup_failed";
    err.body = j;
    throw err;
  }
  const listings = (j.comps || []).filter(Boolean).map(c => ({
    price: Number(c.price ?? c), title: String(c.what || c.title || "Title unavailable"),
    date: c.when || "", condition: c.cond || ""
  })).filter(c => Number.isFinite(c.price) && c.price > 0).sort((a,b) => a.price-b.price);
  const comps = listings.map(c => c.price);
  const n = comps.length;
  const mid = n ? (comps[Math.floor((n-1)/2)] + comps[Math.floor(n/2)]) / 2 : 0;
  const lo = n ? comps[Math.floor(n * 0.25)] : 0;
  const hi = n ? comps[Math.min(n - 1, Math.floor(n * 0.75))] : 0;
  return {
    ok: true,
    basis: j.basis === "sold" ? "sold" : (j.basis || "asking"),
    source: j.source || "",
    warning: j.warning || "",
    n, lo, hi, mid, comps, listings, query:q,
    url: j.url || ""
  };
}

export async function fetchMetals() {
  const u = base();
  if (u) {
    try {
      const r = await fetch(u + "/metals", {
        headers: token() ? { "x-pawn-token": token() } : {},
        signal: AbortSignal.timeout(12000)
      });
      const j = await readJson(r);
      const gold = Number(j && (j.gold != null ? j.gold : j.XAU));
      const silver = Number(j && (j.silver != null ? j.silver : j.XAG));
      if (gold > 1000 && gold < 20000 && silver > 5 && silver < 500) {
        return { gold, silver, source: "shop service", at: j.at || j.updatedAt || null };
      }
    } catch (e) {}
  }
  try {
    const get = async (sym) => {
      const r = await fetch("https://api.gold-api.com/price/" + sym, { cache: "no-store", signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error("spot");
      return r.json();
    };
    const [gj, sj] = await Promise.all([get("XAU"), get("XAG")]);
    const gold = Number(gj && gj.price);
    const silver = Number(sj && sj.price);
    if (gold > 1000 && gold < 20000 && silver > 5 && silver < 500) {
      return { gold: Math.round(gold), silver: Math.round(silver * 100) / 100, source: "gold-api.com", at: (gj && gj.updatedAt) || null };
    }
  } catch (e) {}
  return null;
}

export async function loadPrices() {
  try {
    const r = await fetch("./prices.json", { cache: "no-store" });
    if (r.ok) {
      const j = await r.json();
      if (j && Array.isArray(j.rows) && j.rows.length) return j;
    }
  } catch (e) {}
  try {
    const r = await fetch("./prices-fallback.json", { cache: "force-cache" });
    if (r.ok) {
      const j = await r.json();
      if (j && Array.isArray(j.rows) && j.rows.length) return j;
    }
  } catch (e) {}
  return { updated: "", rows: [] };
}
