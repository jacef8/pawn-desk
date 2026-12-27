/* Device storage. Same keys the old desk used, so a reload keeps the
   server address, the token, the deal log, and any rates Jace already
   set. Export leaves the address and token off the file. */

import { BUY_FLOOR_DEF, BUY_MULT_DEF, MELT_PCT_DEF, PAWN_PCT_DEF } from "./catalog.js";

export const KEYS = {
  state: "pawndesk:web:v1",
  deals: "pawnDeskDeals",
  server: "pawndesk_server",
  token: "pawndesk_token",
  comps: "pawndesk_comps"
};

const MAX_DEALS = 800;

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null || raw === "") return fallback;
    return JSON.parse(raw);
  } catch (e) {
    return fallback;
  }
}

function write(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); return true; }
  catch (e) { return false; }
}

export function loadRates() {
  const s = read(KEYS.state, {}) || {};
  const rates = {
    buys: s.buys && typeof s.buys === "object" ? s.buys : {},
    ltvs: s.ltvs && typeof s.ltvs === "object" ? s.ltvs : {},
    buyFloor: BUY_FLOOR_DEF,
    buyMult: s.buyMult != null ? Math.max(1, Number(s.buyMult) || BUY_MULT_DEF) : BUY_MULT_DEF,
    pawnPct: PAWN_PCT_DEF,
    meltPct: MELT_PCT_DEF,
    floorSet: !!s.floorSet,
    pawnSet: !!s.pawnSet
  };
  if (s.floorSet && s.buyFloor != null) rates.buyFloor = Math.max(0, Number(s.buyFloor) || 0);
  if (s.pawnSet && s.pawnPct != null) rates.pawnPct = Math.min(25, Math.max(0, Number(s.pawnPct) || 0));
  if (s.meltTgt && typeof s.meltTgt === "object" && s.meltTgt.gold != null)
    rates.meltPct = Number(s.meltTgt.gold) || MELT_PCT_DEF;
  if (typeof s.meltPct === "number") rates.meltPct = s.meltPct;
  if (typeof s.payPct === "number" && s.payTouched) rates.meltPct = s.payPct;
  return rates;
}

export function saveRates(rates) {
  const cur = read(KEYS.state, {}) || {};
  const next = Object.assign({}, cur, {
    buys: rates.buys || {},
    ltvs: rates.ltvs || {},
    buyFloor: rates.buyFloor,
    floorSet: !!rates.floorSet,
    buyMult: rates.buyMult,
    pawnPct: rates.pawnPct,
    pawnSet: !!rates.pawnSet,
    meltPct: rates.meltPct,
    meltTgt: { gold: rates.meltPct, silver: rates.meltPct }
  });
  write(KEYS.state, next);
}

export function loadServer() {
  try {
    return {
      url: localStorage.getItem(KEYS.server) || "https://pawn-desk-production.up.railway.app",
      token: localStorage.getItem(KEYS.token) || ""
    };
  } catch (e) {
    return { url: "", token: "" };
  }
}

export function saveServer(url, token) {
  try {
    if (url) {
      localStorage.setItem(KEYS.server, url);
      localStorage.setItem(KEYS.token, token || "");
    } else {
      localStorage.removeItem(KEYS.server);
      localStorage.removeItem(KEYS.token);
    }
  } catch (e) {}
}

export function loadDeals() {
  const a = read(KEYS.deals, []);
  return Array.isArray(a) ? a.slice().sort((x, y) => (y.ts || 0) - (x.ts || 0)) : [];
}

export function saveDeals(rows) {
  let a = Array.isArray(rows) ? rows.slice() : [];
  if (a.length > MAX_DEALS) a = a.sort((x, y) => (y.ts || 0) - (x.ts || 0)).slice(0, MAX_DEALS);
  write(KEYS.deals, a);
}

export function addDeal(row) {
  const a = loadDeals();
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  a.unshift(Object.assign({ _id: id, ts: Date.now(), day: new Date().toISOString().slice(0, 10) }, row));
  saveDeals(a);
  return id;
}

export function deleteDeal(id) {
  saveDeals(loadDeals().filter((d) => d._id !== id));
}

export function exportBackup() {
  const state = read(KEYS.state, {}) || {};
  const pack = {
    v: 2,
    exported: new Date().toISOString().slice(0, 10),
    deals: loadDeals(),
    state,
    comps: read(KEYS.comps, [])
  };
  return pack;
}

export function importBackup(pack) {
  if (!pack || typeof pack !== "object") throw new Error("not a backup");
  if (pack.state && typeof pack.state === "object") {
    const cur = read(KEYS.state, {}) || {};
    write(KEYS.state, Object.assign({}, cur, pack.state));
  }
  if (Array.isArray(pack.deals)) saveDeals(pack.deals);
  if (Array.isArray(pack.comps)) write(KEYS.comps, pack.comps);
}

export function dealsCsv(rows) {
  const head = ["day", "kind", "item", "category", "resale", "suggested", "paid", "ticket", "condition"];
  const lines = [head.join(",")];
  for (const d of rows) {
    const cells = [
      d.day || "",
      d.dealKind || "",
      d.itemName || d.item || "",
      d.catLabel || "",
      d.resale != null ? d.resale : "",
      d.suggested != null ? d.suggested : "",
      d.loan != null ? d.loan : (d.paid != null ? d.paid : ""),
      d.ticket || "",
      d.cond || ""
    ].map((c) => {
      const s = String(c).replace(/"/g, '""');
      return /[",\n]/.test(s) ? '"' + s + '"' : s;
    });
    lines.push(cells.join(","));
  }
  return lines.join("\n");
}
