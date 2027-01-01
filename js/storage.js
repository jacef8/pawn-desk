/* Device storage. Same keys the old desk used, so a reload keeps the
   server address, the token, the deal log, and any rates Jace already
   set. Export leaves the address and token off the file. */

import { BUY_FLOOR_DEF, BUY_MULT_DEF, MELT_PCT_DEF, PAWN_PCT_DEF } from "./catalog.js";

export const KEYS = {
  state: "pawndesk:web:v1",
  deals: "pawnDeskDeals",
  server: "pawndesk_server",
  token: "pawndesk_token",
  comps: "pawndesk_comps",
  photoHistory: "pawndesk_photo_history",
  lessons: "pawndesk_lessons"
};

export function shopDay(date=new Date()) {
  return date.toLocaleDateString("sv-SE",{timeZone:"America/New_York"});
}

export function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null || raw === "") return fallback;
    return JSON.parse(raw);
  } catch (e) {
    return fallback;
  }
}

export function write(key, val) {
  const raw = JSON.stringify(val);
  localStorage.setItem(key,raw);
  if (localStorage.getItem(key)!==raw) throw Error("Save failed");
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
    itemBuys: s.itemBuys && typeof s.itemBuys === "object" ? s.itemBuys : {},
    scoutPays: s.scoutPays === "rates" ? "rates" : "double",
    scoutBuys: s.scoutBuys && typeof s.scoutBuys === "object" ? s.scoutBuys : {},
    learnUp: s.learnUp && typeof s.learnUp === "object" ? s.learnUp : {},
    learnOff: s.learnOff && typeof s.learnOff === "object" ? s.learnOff : {},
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
    itemBuys: rates.itemBuys || {},
    scoutPays: rates.scoutPays === "rates" ? "rates" : "double",
    scoutBuys: rates.scoutBuys || {},
    learnUp: rates.learnUp || {},
    learnOff: rates.learnOff || {},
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

/* A new device starts with the rates from the one that added it. One that has its own keeps them. */
export const hasRates = () => localStorage.getItem(KEYS.state) != null;

export function saveServer(url, token) {
  try {
    if (url) {
      localStorage.setItem(KEYS.server, url);
      localStorage.setItem(KEYS.token, token || "");
    } else {
      localStorage.removeItem(KEYS.server);
      localStorage.removeItem(KEYS.token);
    }
  } catch (e) { throw Error("Connection settings failed"); }
}

function withId(row) {
  if (!row || typeof row!=="object" || !(row.itemName || row.item || row.deleted) ||
      !Number.isFinite(Number(row.loan ?? row.paid ?? 0))) throw Error("Invalid record");
  if (typeof row._id==="string" && row._id) return row;
  let hash = 0;
  for (const ch of JSON.stringify(row)) hash = Math.imul(hash ^ ch.charCodeAt(0),16777619);
  return {...row,_id:String(row.id || "legacy-"+(hash>>>0))};
}

export function allRecords() {
  return JSON.parse(localStorage.getItem(KEYS.deals)||"[]").map(withId);
}

export function loadDeals() {
  return allRecords().filter(d=>!d.deleted).sort((a,b)=>b.ts-a.ts);
}

export function mergeRecords(local,incoming,restore=false) {
  const map = new Map(local.map(d=>[d._id,d]));
  for (const row of incoming.map(withId)) {
    const old = map.get(row._id);
    if (!old || (!restore && (row.updated||row.ts||0)>(old.updated||old.ts||0))) map.set(row._id,row);
  }
  return [...map.values()];
}

export function saveDeals(rows) {
  const previous = allRecords();
  if (previous.length) write("pawnDeskPrevious",previous);
  write(KEYS.deals,rows.map(withId));
}

export function addDeal(row) {
  const id = crypto.randomUUID();
  const ts = Date.now();
  saveDeals([{...row,_id:id,ts,updated:ts,day:shopDay()},...allRecords()]);
  return id;
}

export function updateDeal(id,changes) {
  const rows = allRecords();
  const row = rows.find(d=>d._id===id);
  if (!row) throw Error("Missing record");
  Object.assign(row,changes,{updated:Math.max(Date.now(),(row.updated||0)+1)});
  saveDeals(rows);
}

export function deleteDeal(id) { updateDeal(id,{deleted:true}); }

export function exportBackup(previous=false) {
  const deals = previous ? read("pawnDeskPrevious",null) : allRecords();
  if (!deals) throw Error("No previous log");
  return {v:3,exported:shopDay(),deals,state:read(KEYS.state,{}),comps:read(KEYS.comps,[]),photoHistory:loadPhotoHistory(),lessons:read(KEYS.lessons,[])};
}

export function loadPhotoHistory(){
  const rows=read(KEYS.photoHistory,[]);
  if(!Array.isArray(rows))throw Error('Photo history could not be read');
  return rows;
}

export function importPhotoHistory(pack){
  if(pack?.version!==1 || !Array.isArray(pack.items) || pack.items.some(row=>!row || typeof row.product!=='string' || !Number.isFinite(Number(row.time))))throw Error('Invalid photo history');
  const old=loadPhotoHistory(),known=new Set(old.map(row=>row.product+'|'+row.time));
  const added=[];
  for(const row of pack.items){const key=row.product+'|'+row.time;if(!known.has(key)){known.add(key);added.push(row);}}
  write(KEYS.photoHistory,[...added,...old]);
  return added.length;
}

export function removePhotoHistory(index){
  write(KEYS.photoHistory,loadPhotoHistory().filter((_,i)=>i!==index));
}

export function previewBackup(pack) {
  if (![2,3].includes(pack?.v) || !Array.isArray(pack.deals) || !pack.state ||
      typeof pack.state!=="object" || Array.isArray(pack.state) || !Array.isArray(pack.comps)) throw Error("Invalid backup");
  const local = allRecords();
  const rows = mergeRecords(local,pack.deals,true);
  return {rows,added:rows.length-local.length};
}

export function importBackup(pack) {
  const {rows} = previewBackup(pack);
  const before = exportBackup();
  try {
    write(KEYS.state,{...before.state,...pack.state});
    write(KEYS.comps,[...new Map([...pack.comps,...before.comps].map(c=>[JSON.stringify(c),c])).values()]);
    if(Array.isArray(pack.photoHistory))importPhotoHistory({version:1,items:pack.photoHistory});
    if(Array.isArray(pack.lessons)){
      const all=new Map(before.lessons.map(l=>[l.id,l]));
      for(const l of pack.lessons)if(l?.id&&l.kind&&Number.isFinite(l.ts)&&!(all.get(l.id)?.ts>=l.ts))all.set(l.id,l);
      write(KEYS.lessons,[...all.values()]);
    }
    saveDeals(rows);
  } catch (error) {
    write(KEYS.comps,before.comps);
    write(KEYS.state,before.state);
    write(KEYS.photoHistory,before.photoHistory);
    write(KEYS.lessons,before.lessons);
    throw error;
  }
}

export function dealsCsv(rows) {
  const head = ["day", "kind", "item", "category", "resale", "suggested", "paid", "ticket", "condition","variant","completeness","source","charge","record ID","sold","expenses","profit"];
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
      d.cond || "",d.model || "",d.complete || "",d.source || "",d.charge ?? "",d._id,
      d.sold ?? "",d.expenses ?? "",d.sold ? d.sold-(d.expenses||0)-(d.costs||0)-Number(d.loan??d.paid??0) : ""
    ].map((c) => {
      const s = String(c).replace(/"/g, '""');
      return /[",\n]/.test(s) ? '"' + s + '"' : s;
    });
    lines.push(cells.join(","));
  }
  return lines.join("\n");
}
