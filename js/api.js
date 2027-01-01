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

async function photoRequest(path, body, wait=25000) {
  const u=base();
  if(!u) throw new Error('Connect the shop service in Setup.');
  let r;
  try{r=await fetch(u+path,{method:body?'POST':'GET',headers:{'content-type':'application/json','x-pawn-token':token()},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(wait)});}
  catch{throw new Error(navigator.onLine===false?'You’re offline. Try again when you have signal.':'Could not reach the shop service. Check your signal and try again.');}
  const data=await readJson(r);
  if(!r.ok) throw new Error(r.status===403 && data?.code==='bad_token'?'Connect the shop service in Setup.':data?.detail||'Photo research is unavailable. Try again.');
  return {status:r.status,data};
}

async function photoPoll(path,first,valid,onStage) {
  let value=first,misses=0;
  const deadline=Date.now()+240000;
  while(value.status===202) {
    if(!valid()) return null;
    if(Date.now()>deadline) throw new Error('Research is taking too long. Try again.');
    onStage?.(value.data);
    await new Promise(resolve=>setTimeout(resolve,value.data.job?900:1500));
    try{value=await photoRequest(path(value.data));misses=0;}
    catch(error){if(++misses>3 || !/signal/.test(error.message))throw error;}
  }
  return value.data;
}

const job=data=>'/photo/job/'+encodeURIComponent(data.job);

export async function identifyPhoto(frames,single,lessons,valid,onStage) {
  return photoPoll(job,await photoRequest('/photo/identify',{frames,single,lessons},90000),valid,onStage);
}

export async function matchPhoto(image,identity,valid) {
  return (await photoPoll(job,await photoRequest('/photo/match',{image,identity},45000),valid))||{};
}

export async function askingPrices(q,identity,valid) {
  return (await photoPoll(job,await photoRequest('/photo/asking',{q,identity}),valid))?.offers||[];
}

export async function barcodeListings(code) {
  return (await photoRequest('/photo/barcode-lookup',{code},45000)).data?.offers||[];
}

export async function researchPhoto(q,identity,image,valid) {
  const first=await photoRequest('/photo/research',{q,identity,image});
  return photoPoll(data=>'/photo/research/'+encodeURIComponent(data.lookup),first,valid);
}

async function pair(path, body) {
  let r;
  try { r = await fetch(base() + path, { method:'POST', headers:{ 'content-type':'application/json', 'x-pawn-token':token() }, body:JSON.stringify(body), signal:AbortSignal.timeout(20000) }); }
  catch { throw new Error('Could not reach the shop service. Check your signal and try again.'); }
  const data = await readJson(r);
  if (!r.ok || !data?.ok) throw new Error(data?.code === 'bad_token' ? 'This device is not connected, so it can’t add another.' : data?.code === 'bad_code' ? 'That code didn’t work. Check it, or get a new one on your other device.' : 'The shop service did not answer. Try again.');
  return data;
}
export const newDeviceCode = rates => pair('/pair/new', { rates });
export const claimDevice = code => pair('/pair/claim', { code });

export async function ping() {
  const u = base();
  if (!u) return { ok: false, code: "no_server", say: "No server address saved yet." };
  try {
    const r = await fetch(u + "/limits", { cache: "no-store", headers: token() ? { "x-pawn-token": token() } : {}, signal: AbortSignal.timeout(12000) });
    const j = await readJson(r);
    if (!r.ok || !j) return { ok: false, code: "bad", say: "The service answered, but not with a limits page." };
    if (j.shopAuthorized === false) return { ok: false, code: "bad_token", say: token() ? "This device’s token no longer works. Connect it again." : "This device isn’t connected yet." };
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

export async function fetchSold(q, kind, via = "soldcomps") {
  const u = base();
  if (!u) throw Object.assign(new Error("no_server"), { code: "no_server" });
  const body = JSON.stringify({ q: String(q || "").slice(0, 120), limit: 40, kind: kind || "", via, showThin: true });
  const headers = { "content-type": "application/json", "x-pawn-token": token() };
  const tryPath = async (path) => {
    const r = await fetch(u + path, {
      method: "POST", headers, body, signal: AbortSignal.timeout(30000)
    });
    const j = await readJson(r);
    return { r, j };
  };
  const got = await tryPath("/ebay");
  const j = got.j;
  if (!got.r.ok || !j || !j.ok) {
    const err = new Error((j && j.code) || "lookup_failed");
    err.code = (j && j.code) || "lookup_failed";
    err.body = j;
    throw err;
  }
  const rows = (j.comps || []).filter(Boolean).map(c => ({
    price: Number(c.price ?? c), title: String(c.what || c.title || "Title unavailable"),
    date: c.when || "", condition: c.cond || "", auction:!!c.auction,
    offer:!!c.offer, currency:c.currency||'', url:/^https:\/\/(?:www\.)?ebay\.com\/itm\//i.test(c.url||'')?c.url:'',
    img: /^https:\/\/(?:[a-z0-9-]+\.)*ebayimg\.com\//i.test(c.img || "") ? c.img : ""
  })).filter(c => Number.isFinite(c.price) && c.price > 0).sort((a,b) => a.price-b.price);
  const excluded = [...(j.rejected || [])];
  const listings = rows.filter(c => {
    const drill = /\bdrill\b/i.test(kind || q) && !/\b(bits?|press|chuck|attachment|index)\b/i.test(q);
    const saw = /\b(chop|mit[e]r|mitre) saw\b/i.test(kind || q);
    const part = (drill && /\b(bits?|drill index|attachment only|replacement chuck|drill press|countersink|forstner)\b/i.test(c.title)) ||
      (saw && /\b(miter table|bracket|gauge guide|assembly|replacement|saw stand|blade guard|fence|switch|parts only)\b|^table\s*-/i.test(c.title));
    const brand=q.match(/^(kobalt|craftsman|dewalt|makita|milwaukee|bosch|ryobi|ridgid|metabo|skil|hercules|bauer)\b/i)?.[1];
    let reason="";
    if (part) reason="Possible tool accessory or part";
    if (saw && /\b(off of|slide bar|lock handle|portable table|screw|TPI|reciprocating|saw blade only|stand only)\b/i.test(c.title))
      reason="Accessory, part or different saw type";
    if (saw && /^new\b/i.test(c.title)) reason="Title says new despite used condition";
    if (brand && !new RegExp("\\b"+brand+"\\b","i").test(c.title)) reason="Requested brand missing from title";
    if (saw && brand && c.title.search(/\bsaw\b/i)>=0 && c.title.search(/\bsaw\b/i)<c.title.toLowerCase().indexOf(brand.toLowerCase()))
      reason="Brand appears after saw name. Check for a mixed-brand set.";
    if (reason) excluded.push({...c,reason});
    return !reason;
  });
  return summarize(listings, {basis:j.basis || "unknown",
    source:j.source || "",warning:j.warning || "", excluded,query:q,url:j.url || ""});
}

export function summarize(listings, meta) {
  const comps = listings.map(c => c.price).sort((a,b)=>a-b);
  const n = comps.length;
  const mid = n ? (comps[Math.floor((n-1)/2)] + comps[Math.floor(n/2)]) / 2 : 0;
  const lo = n ? comps[Math.floor(n * 0.25)] : 0;
  const hi = n ? comps[Math.min(n - 1, Math.floor(n * 0.75))] : 0;
  return {
    ok: true,
    ...meta, n, lo, hi, mid, comps, listings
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
