import {syncRecords,report} from "./records.js";
import { model as modelCode, marketHTML, research, subset } from "./market.js";
/* Screens for Price, Gold, Deal Log, and Setup. One workspace on Price:
   search, condition, completeness, and the offer all sit on the same
   page. Step labels name the order. No multi-page wizard. */

import { trend, historyData, jewelryResult, jewelryQuote } from "./metals.js";
import { CATALOG, COND, COMPLETE, BUY_DEFAULT, catById, GOLD_PURITY } from "./catalog.js";
import {
  money, quote, freshness, pawnCharge, capWhy, pawnLadder, selectionFromHit,
  sourceBanner, offerReceipt, pillLabel, pillKind
} from "./pricing.js";
import { arMakers, search, pickName, lookupQuery, isFirearm, gunBrokerUrl, gunWatcherUrl, trueGunValueUrl, trueGunValueKind, gunLookupQuery } from "./search.js";
import { goldOffer, metalOf, r5 as goldR5, meltPerGram, meltPerDwt } from "./gold.js";
import {
  loadRates, saveRates, hasRates, loadServer, saveServer, loadDeals, addDeal, deleteDeal,
  exportBackup, importBackup, dealsCsv, previewBackup, updateDeal, allRecords, shopDay, mergeRecords, saveDeals
} from "./storage.js";
import { ping, fetchMetals, fetchGunComps, newDeviceCode, claimDevice } from "./api.js";
import { learnedHTML, forget, syncLessons } from "./learn.js";
import { setupScan, photoHTML, wirePhoto } from "./scan.js";
import { ebayBlindReason } from "./catalog.js";

const $ = (id) => document.getElementById(id);

export const state = {
  tab: "price",
  q: "",
  hits: [],
  sel: null,
  mode: "loan",
  actual: "",
  ticket: "",
  lookupBusy: false,
  lookupMsg: "",
  live: null,
  limits: null,
  gunSeq: 0,
  index: [],
  prices: { rows: [] },
  rates: loadRates(),
  gold: { karat: "14K", unit: "g", weight: "", spotGold: 0, spotSilver: 0, spotSrc: "", spotAt: "", editSpot: false },
  logQ: "",
  logKind: "all",
  logMoreOpen: false,
  setupMsg: "",
  conn: null,
  build: ""
};

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function gramMoney(n) {
  const v = Number(n) || 0;
  if (!(v > 0)) return "—";
  if (v < 10) return "$" + v.toFixed(2);
  return money(Math.round(v));
}

function stampNow() {
  const d = new Date();
  const day = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const ap = h >= 12 ? "pm" : "am";
  h = h % 12 || 12;
  return day + " · " + h + ":" + m + ap;
}

export function paintTicker() {
  const el = $("sysline");
  if (!el) return;
  const g = state.gold;
  const gold = g.spotGold ? "$" + Math.round(g.spotGold).toLocaleString("en-US") : "—";
  const silver = g.spotSilver ? "$" + Number(g.spotSilver).toFixed(2) : "—";
  const pct = state.rates && state.rates.meltPct ? state.rates.meltPct : 72;
  const ready = state.conn?.ok && state.limits?.gunComps;
  const status = !state.conn || state.conn.say === "Testing…" ? "Checking shop…" :
    ready ? "Live pricing connected" : state.conn.ok ? "Firearm pricing off" : (state.conn.say || "Connection unavailable")+" · Setup";
  const dot = document.querySelector(".sys .dot");
  if (dot) dot.classList.toggle("offline", !ready);
  el.textContent = status + " · " + stampNow()
    + " · Gold " + gold
    + " · buying " + pct + "% of melt"
    + " · Silver " + silver
    + (state.build ? " · build " + state.build : "");
}

export function setTab(tab) {
  state.tab = tab;
  location.hash = tab === "price" ? "" : tab;
  render();
}

export function render() {
  const view = $("view");
  if (!view) return;
  // Entering edit mode redraws the card to hide the previous offer.
  // Restore only the field that still owns focus, including a mid-string edit.
  const field = document.activeElement;
  const photoFocus=state.photo?.active && /^photo(?:Ask|Sell|Fees|Units|Name|Brand|Model)$/.test(field?.id||'') ? field.id : '';
  let photoCaret=null;
  if(photoFocus && field.type!=='number')try{photoCaret=[field.selectionStart,field.selectionEnd];}catch{}
  const caret = field?.id === "model" && field.value === state.sel?.model
    ? [field.selectionStart, field.selectionEnd, field.selectionDirection] : null;
  paintTicker();
  document.querySelectorAll("[data-tab]").forEach((b) => {
    b.classList.toggle("on", b.dataset.tab === state.tab);
  });
  document.body.dataset.tab = state.tab;
  if (state.tab === "scout") view.innerHTML = photoHTML();
  else if (state.tab === "gold") view.innerHTML = goldHTML();
  else if (state.tab === "log") view.innerHTML = logHTML();
  else if (state.tab === "setup") view.innerHTML = setupHTML();
  else view.innerHTML = priceHTML();
  wire();
  const model = $("model");
  if (caret && model) {
    model.focus({preventScroll:true});
    model.setSelectionRange(...caret);
  }
  const photoField=photoFocus && $(photoFocus);
  if(photoField){photoField.focus({preventScroll:true});if(photoCaret)try{photoField.setSelectionRange(...photoCaret);}catch{}}
}

function priceHTML() {
  const sel = state.sel;
  const q = sel ? quote(sel, state.rates) : null;
  const hits = state.hits;
  const showHits = state.q && hits.length && !(sel && pickName(sel) === state.q);
  return `<div class="priceGrid">
    <div class="colMain">
      <div class="card">
        <div class="stepLbl"><span>1</span><b>Pick item</b><button type="button" class="btn ghost" id="clearItem">New Item</button></div>
        <label class="lbl" for="q">What's on the counter?</label>
        <div class="searchWrap">
          <input id="q" class="search" type="search" autocomplete="off" spellcheck="false"
            placeholder="KitchenAid, Remington 870, gold chain…" value="${esc(state.q)}">
          ${showHits ? `<div class="hits" id="hits">${hits.map(hitHTML).join("")}</div>` : ""}
        </div>
        ${sel ? itemCardHTML(sel) : (showHits ? "" : emptyPickHTML())}
        ${sel?.pending ? "" : listingHTML()}
      </div>
      ${sel ? condHTML(sel) : ""}
    </div>
    <aside class="offerCard" id="offerCard">
      <div class="stepLbl"><span>3</span><b>Offer &amp; log</b></div>
      ${q ? offerHTML(sel, q) : `<div class="offerEmpty"><div class="offerKicker">Suggested offer</div><p>Pick an item, tap condition, and the offer lands here.</p></div>`}
    </aside>
  </div>`;
}

function listingHTML() {
  return marketHTML(state.market, state.sel?.customResale ? null : state.live, esc);
}

function wireMarket() {
  const m = state.market;
  if (!m) return;
  const group = m.groups[m.index];
  const bind = (selector,fn) => document.querySelectorAll(selector).forEach(b => b.onclick = () => {
    const pos = $("view").scrollTop;
    fn(b.dataset);
    render();
    $("view").scrollTop = pos;
  });
  bind("[data-group]", d => { m.index=Number(d.group); m.filter=""; m.tab="sold"; });
  bind("[data-market]", d => { m.tab=d.market; });
  document.querySelectorAll("[data-code]").forEach(b => b.onclick = () => {
    runLookup(!state.sel,{code:b.dataset.code,kind:m.exact?.kind || group.term,original:m.exact?.original || m});
  });
  bind("#backMarket", () => { state.market=m.exact.original; });
  bind("#applyMarket", () => {
    const live = subset(group.sold,m.filter);
    if (live.n < 4 || live.basis !== "sold") return;
    if (state.sel?.customResale) {
      state.lookupMsg = "Clear Custom Resale before applying sold prices.";
      return;
    }
    if (state.sel) state.sel.model=m.filter || "";
    state.exact=null;
    useSales({...live,filter:m.filter},group.term);
    state.lookupMsg = "Pricing from " + group.term + " " + m.filter;
  });
  document.querySelectorAll("[data-photo]").forEach(b=>b.onclick=()=>{
    const c=subset(group[m.tab],m.filter).listings[Number(b.dataset.photo)];
    const dlg=$("marketPhoto");
    dlg.querySelector("img").src=c.img;
    dlg.querySelector("p").textContent=c.title+" · $"+c.price.toFixed(2);
    dlg.showModal();
  });
  document.querySelectorAll(".marketItem img").forEach(img=>img.onerror=()=>{
    img.parentElement.replaceWith(document.createTextNode("No photo"));
  });
}

function hitHTML(h) {
  if (h.kind === "maker") return `<button type="button" class="hit" data-pick="${esc(h.id)}">
    <span class="hitName">${esc(h.name)}</span><span class="hitMeta">Choose type &amp; model</span></button>`;
  const range = h.lo && h.hi ? money(h.lo) + "–" + money(h.hi)
    : h.value ? "~" + money(h.value) : h.catLabel;
  return `<button type="button" class="hit" data-pick="${esc(h.id)}">
    <span class="hitName">${esc(h.name)}</span>
    <span class="hitMeta">${esc(h.catLabel)} · ${esc(range)}</span>
  </button>`;
}

function makerHelp(name,model,ar) {
  if (ar || /^ar[ -]?15$/i.test(model.trim())) {
    return "AR-15 is a platform. Check the manufacturer and exact model marked on the item. If " +
      (name || "the brand") + " appears only on the optic, select Optic and enter its model separately.";
  }
  return "Use the manufacturer and model marked on the item.";
}

function emptyPickHTML() {
  const typed = state.q.trim();
  if (!typed) {
    return `<p class="hint">Type the item. Tap the match. Condition and what's with it stay on this screen.</p>`;
  }
  if (state.maker) return `<div class="itemCard">
    ${state.maker.ar ? `<label class="lbl" for="arDirectory">AR-15 manufacturers</label>
      <select id="arDirectory" class="num"><option value="">Choose a manufacturer or type below</option>
        ${arMakers.map(m=>`<option ${m.name===state.maker.maker?"selected":""}>${esc(m.name)}</option>`).join("")}
      </select>` : ""}
    <p class="hint" id="makerHelp">${esc(makerHelp(state.maker.maker,state.maker.tail,state.maker.ar))}</p>
    <label class="lbl" for="makerName">Manufacturer</label>
    <input class="num" id="makerName" value="${esc(state.maker.maker)}">
    <label class="lbl" for="makerModel">Model</label>
    <input class="num" id="makerModel" value="${esc(state.maker.tail)}" placeholder="Enter the model name or number">
    <p class="hint">Choose the item type to search for this model.</p>
    <div class="variantActions">${["Rifle","Pistol","Shotgun","Optic"].map((t,i)=>`<button class="btn ghost" data-type="${i}" ${state.maker.tail.trim() && state.maker.maker ? "" : "disabled"}>${t}</button>`).join("")}</div>
  </div>`;
  return `<div class="itemCard" style="margin-top:12px">
    <button type="button" class="btn ghost" id="otherMaker">Unlisted firearm or optic</button>
    <div class="itemName">${esc(typed)}</div>
    <p class="hint">Not in the book. Look up sold prices, or type what it resells for.</p>
    <div class="srcBanner need">
      <div class="srcTitle">General category estimate</div>
      <div class="srcNote">Click below to pull real eBay sold prices.</div>
    </div>
    <div class="row">
      <button type="button" class="btn accent" id="liveTyped">${state.lookupBusy ? "Looking up…" : "Check Live eBay Comps"}</button>
    </div>
    <label class="lbl" for="manualTyped">Manual Resale $</label>
    <input id="manualTyped" class="num" inputmode="decimal" placeholder="0">
    <button type="button" class="btn ghost" id="useManualTyped">Use this resale</button>
    ${state.lookupMsg ? `<p class="hint">${esc(state.lookupMsg)}</p>` : ""}
  </div>`;
}

function variantChoices(sel, guns) {
  const choices = new Set();
  if (guns) {
    if (/Super Black Eagle/i.test(sel.name)) {
      for (const value of ["SBE Original","SBE II","SBE III"]) choices.add(value);
    }
    if (/Ruger American Rifle/i.test(sel.name)) {
      for (const value of ["Gen 1","Gen 2","30-06","Predator","Ranch"]) choices.add(value);
    }
    for (const sale of state.live?.recentSales || []) {
      if (sale.condition && !/^used$/i.test(sale.condition)) continue;
      const caliber = String(sale.caliber || "").trim();
      if (caliber && caliber.length <= 24) choices.add(caliber);
      for (const match of (sale.title || "").matchAll(/\b(gen\s*(?:ii|i|[12])|predator|ranch|takedown|stainless|compact|magnum|hunter|sporting|sweet sixteen|LT-20)\b/gi))
        choices.add(match[0]);
    }
  } else {
    const market = state.market?.exact?.original || state.market;
    for (const group of market?.groups || []) {
      for (const listing of [...(group.sold.listings || []), ...(group.active.listings || [])]) {
        const code = modelCode(listing.title || "");
        if (code) choices.add(code);
      }
    }
  }
  return [...choices].slice(0,12).map(v =>
    `<button type="button" class="modelPick" data-variant="${esc(v)}">${esc(v)}</button>`).join("");
}

function suggestedCategory(name) {
  const hints=[
    ["appl",/\b(toaster|mixer|blender|microwave|oven|fryer|griddle|stove|grilling pan|meat grinder|coffee|refrigerator|washer|dryer)\b/i],
    ["elec",/\b(laptop|ipad|iphone|tablet|tv|monitor|camera|xbox|playstation|computer|phone|speaker)\b/i],
    ["power",/\b(mower|chainsaw|blower|trimmer|generator|pressure washer)\b/i],
    ["hunt",/\b(boat seat|rod holder|fish finder|anchor|hitch hoist)\b/i],
    ["music",/\b(guitar|violin|piano|banjo|bass)\b/i],
    ["jewel",/\b(necklace|ring|bracelet|watch|earrings)\b/i],
    ["tools",/\b(drill|saw|driver|wrench|grinder|tool|hammer|sander|router)\b/i]
  ];
  return hints.find(([,pattern])=>pattern.test(name))?.[0] || "";
}

function categoryField(sel) {
  if (!["manual","live"].includes(sel.kind)) return "";
  return `<label class="lbl">Category<select id="dealCategory" class="num">
    <option value="">Choose a category</option>
    ${CATALOG.filter(c=>c.id!=="guns").map(c=>`<option value="${c.id}" ${sel.catId===c.id?"selected":""}>${esc(c.label)}</option>`).join("")}
  </select></label>`;
}

function itemCardHTML(sel) {
  const blind = ebayBlindReason(sel.catId, sel.itemId, sel.name);
  const guns = isFirearm(sel);
  const needsPrice = sel.kind === "unlisted" && !sel.live && !sel.customResale;
  const ban = needsPrice ? {kind:"need",title:state.lookupBusy ? "Searching…" : "No verified resale price",note:"Check the model or enter a custom resale amount."} : sourceBanner(sel, state.live);
  const choices = variantChoices(sel,guns);
  const fallback = guns && state.live?.variant && state.live.filterMatched < 2;
  const disabled = state.lookupBusy ? "disabled" : "";
  const note = usefulNote(sel.note);
  const lookupNote = lookupNoteText();
  const gunBtns = guns ? `<div class="gunPair">
      <a class="btn accent" id="trueGunValueBtn" href="${esc(trueGunValueUrl(sel))}" target="_blank" rel="noopener noreferrer">TrueGunValue</a>
      <a class="btn accent" id="gunBrokerBtn" href="${esc(gunBrokerUrl(sel))}" target="_blank" rel="noopener noreferrer">GunBroker</a>
      <a class="btn accent" id="gunWatcherBtn" href="${esc(gunWatcherUrl(sel))}" target="_blank" rel="noopener noreferrer">GunWatcher</a>
    </div>
    <p class="hint">TrueGunValue is the used sold average. These links are for reference. Refresh price updates the estimate.</p>` : "";
  const modelLbl = guns ? "Caliber / Variant" : "Model / Variant";
  const modelPh = guns ? "e.g. 30-06 Gen 2, 12 ga, 9mm" : "e.g. Artisan 5 qt";
  const blindNote = !guns && blind ? `<p class="hint warn">${esc(blind)}</p>` : "";
  return `<div class="itemCard" style="margin-top:10px">
    <div class="itemTop">
      <div>
        <div class="itemName" id="pickedName">${esc(sel.name)}</div>
        ${categoryField(sel) || `<div class="hint">${esc(sel.catLabel)}</div>`}
      </div>
      <span class="pill ${pillKind(sel, state.live)}" id="freshPill" ${needsPrice || sel.pending || sel.unmatched ? "hidden" : ""}>${esc(pillLabel(sel, state.live))}</span>
    </div>
    ${needsPrice && sel.entry && !state.lookupBusy ? `<button type="button" class="btn ghost" id="editMaker">Edit manufacturer or model</button>` : ""}
    ${note ? `<p class="hint">${esc(note)}</p>` : ""}
    <div class="srcBanner ${fallback ? "variantAlert" : ban.kind}" id="srcBanner" ${sel.pending || sel.unmatched ? "hidden" : ""}>
      ${fallback ? '<strong role="alert">Too few exact matches · Overall model average</strong>' : ""}
      <div class="srcTitle">${esc(ban.title)}</div>
      ${ban.note ? `<div class="srcNote">${esc(ban.note)}</div>` : ""}
    </div>
    ${guns && !sel.pending ? `<div class="gunStatus ${!state.live && !state.lookupBusy ? "warning" : ""}">
      <span role="status">${esc((state.lookupMsg || "Checking TrueGunValue…") + (sel.customResale > 0 ? " Using custom resale." : !needsPrice && !state.live && !state.lookupBusy ? " Using saved book price. Verify before quoting." : ""))}</span>
    </div>` : ""}
    <div class="pairRow">
      <div>
        <label class="lbl" for="model">${modelLbl} <span class="opt">optional</span></label>
        <input id="model" class="num" enterkeyhint="search" autocomplete="off" value="${esc(sel.model || "")}" placeholder="${esc(modelPh)}">
      </div>
      <div>
        <label class="lbl" for="customResale">Custom Resale $ <span class="opt">optional</span></label>
        <input id="customResale" class="num" inputmode="decimal" value="${sel.customResale || ""}" placeholder="Leave blank for automatic pricing">
      </div>
    </div>
    ${guns || !blind ? `<div class="variantActions">
      <button type="button" class="btn accent" id="searchVariant" ${disabled}>${state.lookupBusy ? "Searching…" : "Search"}</button>
      <button type="button" class="btn ghost" id="clearVariant">Clear</button>
      <button type="button" class="btn ghost" id="${guns ? "refreshGun" : "liveBtn"}" ${disabled}>Refresh price</button>
    </div>
    ${choices ? `<div class="variantChoices"><span class="hint">Quick search</span>${choices}</div>` : ""}
    ${sel.pending ? '<p class="hint" role="status">Press Enter or Search to check this variant.</p>' : ""}` : blindNote}
    ${guns ? gunBtns : ""}
    ${!guns && !sel.pending && lookupNote ? `<p role="status" class="${!state.lookupBusy && /unavailable|unchanged|no matching/i.test(lookupNote) ? "variantAlert" : "hint"}">${esc(lookupNote)}</p>` : ""}
  </div>`;
}

function usefulNote(note) {
  const s = String(note || "").trim();
  if (!s) return "";
  if (/^\d+\s+live comps$/i.test(s)) return "";
  if (/\d+\s+eBay sales/i.test(s)) return "";
  return s;
}

function lookupNoteText() {
  const msg = String(state.lookupMsg || "");
  if (!msg || msg === "Sold prices landed.") return "";
  return msg;
}

function detailRows(rows) {
  return `<dl class="detailRows">${rows.map(([label,value]) =>
    `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>`;
}

function gunCompsHTML(sel) {
  const live = state.live;
  if (!live) return "<p>No live lookup on this item yet.</p>";
  const gun = live.source === "truegunvalue";
  const sales = gun ? (live.recentSales || []).filter(s => !s.condition || /^used$/i.test(s.condition)) : live.listings || [];
  const heading = gun ? "Recent used sales · All variants" : live.basis === "sold" ? "eBay sold listings" : "eBay asking prices";
  const rows = sales.slice(0,8).map(s => {
    const title = String(s.title || "").trim();
    const caliber = s.caliber && !title.toLowerCase().includes(s.caliber.toLowerCase()) ? s.caliber : "";
    const venue = gun ? (s.marketplace ? "Sold on " + s.marketplace : "Reported by TrueGunValue")
      : live.basis === "sold" ? "Sold on eBay" : "Listed on eBay";
    return `<li><div><strong>${money(s.price)}</strong><small>${esc(venue)}</small><span>${esc(s.soldDate || s.date || "")}</span></div>
      ${esc([caliber,title].filter(Boolean).join(" · "))}</li>`;
  }).join("");
  const unknown = gun && sales.slice(0,8).some(s => !s.marketplace);
  return rows ? `<strong>${heading}</strong>${unknown ? '<p class="hint">“Reported by” means the sale site was not provided.</p>' : ""}<ul class="saleRows">${rows}</ul>` : "<p>No individual sales available.</p>";
}

function condHTML(sel) {
  const conds = ["like", "good", "fair", "rough"].map((id) => {
    const c = COND[id];
    return `<button type="button" class="tap ${sel.cond === id ? "on" : ""}" data-cond="${id}">
      <b>${esc(c.label)}</b><span>${esc(c.hint)}</span></button>`;
  }).join("");
  const comps = ["complete", "missing", "untested"].map((id) => {
    const c = COMPLETE[id];
    return `<button type="button" class="tap ${sel.complete === id ? "on" : ""}" data-comp="${id}">
      <b>${esc(c.label)}</b><span>${esc(c.hint)}</span></button>`;
  }).join("");
  return `<div class="card">
    <div class="stepLbl"><span>2</span><b>Tap condition &amp; what's with it</b></div>
    <div class="lbl">Condition</div>
    <div class="tapGrid four">${conds}</div>
    <div class="lbl" style="margin-top:16px">What's with it</div>
    <div class="tapGrid three">${comps}</div>
  </div>`;
}

function evidenceHTML(sel) {
  let log=[];
  try { log=loadDeals(); } catch {}
  const sold=log.filter(d=>d.itemName===sel.name && (d.model||"")===(sel.model||"") && d.sold>0)
    .map(d=>Number(d.sold)).sort((a,b)=>a-b);
  const median=sold.length?(sold[Math.floor(sold.length/2)]+sold[Math.floor((sold.length-1)/2)])/2:0;
  const live=state.live;
  const n=Number(live?.variant ? live.filterMatched : live?.n ?? live?.soldCount ?? sel.n) || 0;
  const spread=live?.filteredRange || live;
  const tight=spread?.lo>0 && spread.hi>=spread.lo && spread.hi/spread.lo<=1.5;
  const weak=freshness(sel).id!=="fresh" || n<4 || (live?.basis && live.basis!=="sold");
  const level=weak?"Low":n>=8 && tight?"High":"Moderate";
  const label=sel.customResale?"Manual resale":level+" confidence · "+n+" "+(live?.variant?"variant matches":"sales")+(weak?" · Review required":"");
  return `<p class="hint">${esc(label)}${!sel.customResale && live?.query?" · "+esc(live.query):""}</p>
    ${median?`<p class="hint">Shop median ${money(median)} · ${sold.length} sold
      <button class="btn ghost tiny" id="useMedian" data-price="${median}">Use shop median</button></p>`:""}`;
}

function resaleHTML(sel, q) {
  const source = sel.customResale > 0 ? "Custom resale" :
    state.live?.variant && state.live.filterMatched < 2 ? "Overall model average" : "";
  return `<div class="anticipated"><span>Anticipated resale${source ? `<small>${source}</small>` : ""}</span>
    <strong>${money(Math.round(q.resale))}</strong></div>`;
}

function amount(input, fallback) {
  const raw = String(input??"").trim();
  if (!raw) return fallback;
  if (!/^\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw)) return NaN;
  const value = Number(raw.replace(/[$,]/g,""));
  return value>0 && Number.isSafeInteger(Math.round(value*100)) ? value : NaN;
}

function termsHTML(q) {
  const principal = state.mode==="loan" ? amount(state.actual,q.loan) : q.loan;
  if (!Number.isFinite(principal)) return "Enter a valid loan amount.";
  const charge = pawnCharge(principal,q.pawnPct);
  const usd = n=>n.toLocaleString("en-US",{style:"currency",currency:"USD",minimumFractionDigits:Number.isInteger(n)?0:2});
  return detailRows([["Loan amount",usd(principal)],["Charge per 30 days",usd(charge)],
    ...pawnLadder(principal,charge).map(r=>[r.k,usd(r.due)])]);
}

function offerHTML(sel, q) {
  if (!sel.catId) return '<p role="status">Choose the item category to calculate an offer.</p>';
  if (sel.unmatched && !state.lookupBusy && !sel.pending && !sel.customResale) return '<p class="variantAlert">No confirmed price for this model. Search again, clear the variant or enter a custom resale value.</p>';
  if (sel.pending) return '<p role="status">Search the new variant or clear it to see the offer.</p>';
  if (state.lookupBusy && !sel.customResale) return '<p role="status">Checking prices before calculating the offer…</p>';
  if (sel.kind === "unlisted" && !(q.resale > 0)) return '<p role="status">A verified price or custom resale amount is needed for an offer.</p>';
  const loan = state.mode === "loan";
  const sug = loan ? q.loan : q.buy;
  const low = loan ? q.loanLow : q.buyLow;
  const high = loan ? q.loanHigh : q.buyHigh;
  if (q.buyTooThin || !Number.isFinite(q.resale) || low>high || sug<low || sug>high)
    return '<p class="variantAlert">Review required. Check resale and margin before quoting.</p>';
  const rec = offerReceipt(sel, q, state.mode, state.live);
  return `<div class="offerKicker">Suggested offer</div>
    <div class="modeRow">
      <button type="button" class="mode ${loan ? "on" : ""}" data-mode="loan">Pawn Loan</button>
      <button type="button" class="mode ${!loan ? "on" : ""}" data-mode="buy">Buy Outright</button>
    </div>
    <div class="bigOffer" id="suggested">${money(sug)}</div>
    <div class="band">Safe range: ${money(low)}–${money(high)}</div>
    ${resaleHTML(sel, q)}
    ${evidenceHTML(sel)}
    <dl class="offerFactors">
      <div><dt>Condition</dt><dd>${esc((COND[sel.cond] || COND.good).label)}</dd></div>
      <div><dt>Accessories</dt><dd>${esc((COMPLETE[sel.complete] || COMPLETE.complete).label)}</dd></div>
    </dl>
    <details class="logMore"${state.logMoreOpen || state.actual || state.ticket ? " open" : ""}>
      <summary>Log with custom amount or ticket #</summary>
      <div class="logMoreGrid">
        <div>
          <label class="lbl" for="actual">Actual $ <span class="opt">optional</span></label>
          <input id="actual" class="num" inputmode="decimal" value="${esc(state.actual)}" placeholder="${sug}"><small id="actualError" role="alert"></small>
        </div>
        <div>
          <label class="lbl" for="ticket">Ticket # <span class="opt">optional</span></label>
          <input id="ticket" class="num" value="${esc(state.ticket)}" placeholder="Pawn ticket">
        </div>
      </div>
    </details>
    <button type="button" class="btn primary" id="logDeal">Log Deal</button>

    <details class="math">
      <summary>Compare offers</summary>
      <div id="offerReceipt">
        <p>${esc(rec.line1.split(" → ")[0].replace(/^From /,""))}</p>
        ${detailRows([
          ["Buy outright", money(q.buy)],
          ["Pawn loan",money(q.loan)]
        ])}
      </div>
    </details>
    <details class="math" id="terms">
      <summary>60-day pawn terms</summary>
      <div id="schedule">${termsHTML(q)}</div>
    </details>
    <details class="math" id="comparables">
      <summary>Comparable sales</summary>
      ${sel.url ? `<p><a href="${esc(sel.url)}" target="_blank" rel="noopener">Open the comps page</a></p>` : ""}
      ${gunCompsHTML(sel)}
    </details>`;
}

function localClock(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return h + ":" + m + " " + ap;
}

function spotLine() {
  const g = state.gold;
  const key=metalOf(g.karat);
  const manual=g.manual?.[key];
  if (!(key==="gold"?g.spotGold:g.spotSilver)) return "Waiting for spot. Use Edit spot if needed.";
  const time=manual || g.spotAt;
  const age=Math.max(0,Math.floor((Date.now()-Date.parse(time))/60000));
  const label=manual?"Manual":"Live spot · updated";
  return label+" "+localClock(time)+" · "+(Number.isFinite(age)?age+" min ago":"age unknown")+
    (age>=30 || (!manual && g.failed) ? " · Check price before quoting" : "");
}

function karatTile(k, spot, pct, on) {
  const buyG = meltPerGram(spot, k) * (pct / 100);
  return `<button type="button" class="tap ${on ? "on" : ""}" aria-pressed="${on}" data-karat="${k}">
    <b>${k}</b>
    <span class="meltG">${buyG ? gramMoney(buyG) + "/g buy" : "Need spot"}</span>
  </button>`;
}

const jewelry = { gold: ["","","",""], silver: ["","","",""] };
function goldHTML() {
  const g = state.gold;
  const metal = metalOf(g.karat);
  const spot = metal === "silver" ? g.spotSilver : g.spotGold;
  const pct = state.rates.meltPct;
  const out = goldOffer(spot, g.karat, g.weight, g.unit, pct);
  const offer = out.grams ? goldR5(out.offer) : 0;
  const perG = meltPerGram(spot, g.karat);
  const perD = meltPerDwt(spot, g.karat);
  const goldKarats = ["10K", "14K", "18K", "22K", "24K"];
  const silverP = [".925", ".999"];
  const purity = GOLD_PURITY[g.karat] != null ? GOLD_PURITY[g.karat] : 0;
  const summary = out.melt
    ? "Full melt " + money(out.melt) + " · " + gramMoney(perG) + "/g · " + gramMoney(perD) + "/dwt"
    : "Weigh it to see melt.";
  return `<div class="goldWrap">
    <div class="spotRow">
      ${["gold","silver"].map(m=>`<button type="button" data-metal="${m}" aria-pressed="${metal===m}" class="spotWin metalChoice">
        <span class="lbl">${m==="gold"?"Gold":"Silver"} · spot / troy oz</span>
        <span class="spotNums">${((m==="gold"?g.spotGold:g.spotSilver)||null)?.toLocaleString("en-US",{style:"currency",currency:"USD"}) || "—"}</span>
      </button>`).join("")}
      <button type="button" class="btn ghost tiny" id="editSpot">${g.editSpot ? "Done" : "Edit spot"}</button>
    </div>
    <div class="hint spotMeta"><span id="spotAge">${esc(spotLine())}</span>
      <button class="btn ghost tiny" id="refreshSpot">Refresh spot</button>
      ${g.manual?.[metal] ? '<button class="btn ghost tiny" id="autoSpot">Resume live price</button>' : ""}
    </div>
    ${g.editSpot ? `<div class="card row">
      <label class="lbl">Gold<input id="spotGold" class="num" inputmode="decimal" value="${g.spotGold || ""}"></label>
      <label class="lbl">Silver<input id="spotSilver" class="num" inputmode="decimal" value="${g.spotSilver || ""}"></label>
    </div>` : ""}
    <div class="card trend" id="metalTrend">${trend(state.history,metal)}</div>
    <div class="row">
      <button class="mode ${!g.jewelry?"on":""}" id="meltMode">Melt</button>
      <button class="mode ${g.jewelry?"on":""}" id="jewelMode">Jewelry resale</button>
    </div>
    <div class="card karatCard">
      <div class="lbl">${metal==="gold"?"Gold karats":"Silver purity"} · ${pct}% buy per gram</div>
      <div class="tapGrid ${metal==="gold"?"five":"silverTwo"}">${(metal==="gold"?goldKarats:silverP).map(k=>karatTile(k,spot,pct,g.karat===k)).join("")}</div>
    </div>
    ${g.jewelry ? `<div class="card">
      <b>Price the intact piece</b>
      <p class="hint">Use sold pieces with similar purity, weight, maker, stones and condition. Include stone value only once. Deduct repairs and selling fees.</p>
      <div class="jewels">${["Sold 1 $","Sold 2 $","Sold 3 $","Costs $"].map((label,i)=>`<label class="lbl">${label}<input class="num" type="number" min="0" step=".01" data-jewel="${i}" value="${esc(jewelry[metal][i])}"></label>`).join("")}</div>
      <div role="status" id="jewelResult">${jewelryResult(jewelry[metal].slice(0,3),jewelry[metal][3],state.rates)}</div>
      <div class="row"><button class="btn ghost" data-jewel-log="buy">Log jewelry buy</button>
        <button class="btn ghost" data-jewel-log="loan">Log jewelry loan</button></div>
      <p class="hint">Optional metal comparison · ${g.karat} net metal weight in ${g.unit}. Exclude stones.</p>
      <input id="weight" aria-label="Net metal weight" class="num" inputmode="decimal" value="${esc(g.weight)}">
      <p>${esc(summary)} Metal value is separate from the resale estimate.</p>
    </div>` : `
    <div class="goldSplit">
      <div class="card">
        <div class="lbl">Weight</div>
        <div class="row">
          <input id="weight" class="num" inputmode="decimal" value="${esc(g.weight)}" placeholder="0">
          <button type="button" class="mode ${g.unit === "g" ? "on" : ""}" data-unit="g">grams</button>
          <button type="button" class="mode ${g.unit === "dwt" ? "on" : ""}" data-unit="dwt">dwt</button>
        </div>
        <p class="hint">${g.karat} is ${Math.round(purity * 1000) / 10}% metal. Pull stones and clasps before you weigh.</p>
      </div>
      <div class="meltCard buy">
        <div class="l">Buy at ${pct}% of melt</div>
        <div class="v" id="goldOffer">${offer ? money(offer) : "—"}</div>
        <p class="goldSum" id="goldSummary">${esc(summary)}</p>
        <button type="button" class="btn primary" id="logGold" ${offer ? "" : "disabled"}>Log Deal</button>
      </div>
    </div>`}
  </div>`;
}

function logHTML() {
  let all;
  try { all = loadDeals(); }
  catch { return '<p role="alert">The stored log could not be read. Preserve this browser’s data for recovery.</p>'; }
  const q = state.logQ.trim().toLowerCase();
  const rows = all.filter((d) => {
    if (state.logKind !== "all" && (d.dealKind || "") !== state.logKind) return false;
    if (!q) return true;
    return [d.itemName, d.catLabel, d.ticket, d.dealKind].join(" ").toLowerCase().includes(q);
  });
  const paid = rows.reduce((n, d) => n + (Number(d.loan) || 0), 0);
  return `<div class="card">
    <div class="row">
      <input id="logQ" class="search" placeholder="Search deals" value="${esc(state.logQ)}">
      <select id="logKind" class="num">
        <option value="all"${state.logKind === "all" ? " selected" : ""}>All</option>
        <option value="loan"${state.logKind === "loan" ? " selected" : ""}>Pawn</option>
        <option value="buy"${state.logKind === "buy" ? " selected" : ""}>Buy</option>
      </select>
      <button type="button" class="btn" id="csvOut">CSV export</button>
    </div>
    <p class="hint">${rows.length} deal${rows.length === 1 ? "" : "s"} · ${money(paid)} out the door</p>
    <div class="row"><button class="btn ghost" id="syncRecords">Sync shop deals</button>
      <span role="status" id="syncNote">${esc(state.syncNote || "Local log · sync each approved device to share")}</span></div>
    <details id="shopReports"><summary>Sales and profit by category</summary>
      <p class="hint">Completed resales in this view, less amount paid and recorded costs.</p>
      ${report(rows).map(([label,g])=>`<b>${esc(label)} · ${g.count} sold</b>
        ${detailRows([["Sales",cash(g.sales)],["Profit",cash(g.profit)]])}`).join("") || "No completed sales."}
    </details>
    <details><summary>Recently deleted</summary>${allRecords().filter(d=>d.deleted).map(d=>
      `<button class="btn ghost" data-restore="${esc(d._id)}">Restore ${esc(d.itemName)} · ${esc(d.day)}</button>`).join("")}</details>
    <div class="logList">${rows.length ? rows.map(logRowHTML).join("") : `<p class="hint">No deals logged yet.</p>`}</div>
  </div>`;
}

function cash(n) {
  return Number(n).toLocaleString("en-US",{style:"currency",currency:"USD"});
}

function logRowHTML(d) {
  return `<div class="logRow">
    <div>
      <b>${esc(d.itemName || "Item")}</b>
      <div class="hint">${esc(d.day || "")} · ${d.dealKind === "buy" ? "Buy" : "Pawn"} · ${esc(d.catLabel || "")}${d.ticket ? " · #" + esc(d.ticket) : ""}</div>
    </div>
    <div class="logPay">${cash(d.loan ?? d.paid ?? 0)}
      <button class="btn ghost tiny" data-sold="${esc(d._id)}">${d.sold?"Sold "+cash(d.sold):"Record sale"}</button>
    </div>
    <button type="button" class="btn ghost tiny" data-del="${esc(d._id)}">Delete</button>
  </div>`;
}

function itemRulesHTML() {
  const sel = state.sel;
  if (!sel || sel.pending || sel.unmatched || state.lookupBusy) return "";
  const q = quote(sel,state.rates);
  return `<details class="math" id="itemRules">
    <summary>Pricing rules for ${esc(sel.name)}</summary>
    ${detailRows([
          ["Loan rate", q.ltv+"%"], ["Buy rate", q.buyPct+"%"],
          ["Minimum margin",money(q.buyFloor)], ["Target multiple",q.buyMult+"×"],
          ["Buy limited by",capWhy(q)],
          ["Rate per 30 days",q.pawnPct+"%"],["Charge limits","$5 min · 25% max"],
    ])}
  </details>`;
}

function setupHTML() {
  const book=state.index.filter(r=>r.kind==="model");
  const today=shopDay();
  const latest=book.map(r=>r.date).filter(Boolean).sort().at(-1);
  const overdue=!latest || Date.parse(today)-Date.parse(latest)>7*86400000;
  const srv = loadServer();
  const rates = state.rates;
  const cats = CATALOG.map((c) => {
    const buy = rates.buys[c.id] != null ? rates.buys[c.id] : BUY_DEFAULT[c.id];
    const loan = rates.ltvs[c.id] != null ? rates.ltvs[c.id] : c.ltv;
    return `<div class="rateRow">
      <span>${esc(c.label)}</span>
      <label>Buy %<input class="num tinyIn" data-buy="${c.id}" inputmode="numeric" value="${buy}"></label>
      <label>Loan %<input class="num tinyIn" data-ltv="${c.id}" inputmode="numeric" value="${loan}"></label>
    </div>`;
  }).join("");
  const pill = state.conn
    ? `<span class="pill ${state.conn.ok ? "fresh" : "old"}">${esc(state.conn.say)}</span>`
    : `<span class="pill">Checking connection…</span>`;
  return `<div class="setupWrap">
    <div class="card">
      <div class="lbl">This device</div>
      <p id="connectionStatus">${pill}</p>
      ${srv.token && state.conn?.code!=="bad_token" ? `<p class="hint">Setting up another phone, tablet or computer? Get a code here, then type it on the new one.</p>
        <button type="button" class="btn primary" id="addDevice">Add a device</button>
        <div id="deviceCode" role="status"></div>`
      : `<form id="claimForm" class="claimForm"><label class="lbl" for="claimCode">6-digit code</label>
        <p class="hint">On a device that already works, open Setup and tap Add a device.</p>
        <input id="claimCode" class="num" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="000 000">
        <button type="submit" class="btn primary">Connect this device</button>
        <p class="hint" id="claimSay" role="status"></p></form>`}
      <details class="math" id="serverDetails"><summary>Use the token instead</summary>
        <label class="lbl" for="srvUrl">Shop service address</label>
        <input id="srvUrl" class="num" value="${esc(srv.url)}" placeholder="https://…">
        <label class="lbl" for="srvTok">Token</label>
        <input id="srvTok" class="num" type="password" value="${esc(srv.token)}" placeholder="PAWN_TOKEN">
        <p class="hint">Both stay on this device. They never go in a backup file.</p>
        <div class="row">
          <button type="button" class="btn" id="saveSrv">Save</button>
          <button type="button" class="btn ghost" id="testSrv">Test connection</button>
        </div></details>
    </div>
    ${learnedHTML(rates,esc)}
    <div class="card">
      <div class="lbl">Price book</div>
      <p class="hint">${book.filter(r=>freshness(r,today).id!=="fresh").length} of ${book.length} prices need review · Latest entry ${esc(latest || "unknown")}</p>
      ${overdue?'<p class="variantAlert">No new prices in the past week. Check the scheduled update.</p>':""}
      <label class="lbl">What Scout pays when you buy<select id="scoutPays" class="num"><option value="double"${rates.scoutPays!=="rates"?" selected":""}>Low enough to get back ${esc(rates.buyMult)} times my money</option><option value="rates"${rates.scoutPays==="rates"?" selected":""}>The buy % for each type below</option></select></label>
      <div class="lbl">Rates</div>
      ${itemRulesHTML()}
      <label class="lbl">Gold / silver melt %<input id="meltPct" class="num" inputmode="numeric" value="${rates.meltPct}"></label>
      <label class="lbl">Pawn charge % per 30 days (ceiling 25)<input id="pawnPct" class="num" inputmode="numeric" value="${rates.pawnPct}"></label>
      <label class="lbl">Least you'll clear on a buy ($)<input id="buyFloor" class="num" inputmode="numeric" value="${rates.buyFloor}"></label>
      <label class="lbl">Times your money back<input id="buyMult" class="num" inputmode="decimal" value="${rates.buyMult}"></label>
      ${cats}
      <button type="button" class="btn" id="saveRates">Save rates</button>
    </div>
    <div class="card">
      <div class="lbl">Backup</div>
      <button id="previousLog" class="btn ghost">Export previous log</button>
      <p class="hint">One file with the deal log and your rates. Server URL and token stay off it.</p>
      <div class="row">
        <button type="button" class="btn" id="bakOut">Export</button>
        <label class="btn ghost">Import<input id="bakIn" type="file" accept="application/json,.json" hidden></label>
      </div>
      ${state.setupMsg ? `<p class="hint">${esc(state.setupMsg)}</p>` : ""}
    </div>
  </div>`;
}

function persist(action) {
  try { action(); return true; }
  catch { alert("Save failed. Keep this screen open and check device storage before retrying."); return false; }
}

function wire() {
  wirePhoto();
  if ($("scoutPays")) $("scoutPays").onchange=e=>{ if (persist(()=>saveRates({...state.rates,scoutPays:e.target.value}))) state.rates=loadRates(); };
  document.querySelectorAll("[data-drop-scout]").forEach(b=>b.onclick=()=>{ const scoutBuys={...state.rates.scoutBuys}; delete scoutBuys[b.dataset.dropScout]; if (persist(()=>saveRates({...state.rates,scoutBuys}))) { state.rates=loadRates(); render(); } });
  document.querySelectorAll("[data-drop-rate]").forEach(b=>b.onclick=()=>{ const itemBuys={...state.rates.itemBuys}; delete itemBuys[b.dataset.dropRate]; if (persist(()=>saveRates({...state.rates,itemBuys}))) { state.rates=loadRates(); render(); } });
  document.querySelectorAll("[data-forget]").forEach(b=>b.onclick=()=>{ if (persist(()=>forget(b.dataset.forget))) render(); });
  for (const [attr,key] of [["learnUp","learnUp"],["learnOff","learnOff"]])
    document.querySelectorAll(attr==="learnUp"?"[data-learn-up]":"[data-learn-off]").forEach(b=>b.onclick=()=>{
      const id=b.dataset[attr], next={...state.rates,[key]:{...state.rates[key],[id]:!state.rates[key]?.[id]}};
      if (persist(()=>saveRates(next))) { state.rates=loadRates(); render(); }
    });
  wireMarket();
  const q = $("q");
  if (q) {
    q.oninput = () => {
      state.maker = null;
      state.q = q.value;
      if (!state.sel) state.market = null;
      state.hits = search(state.q, state.index, 10);
      render();
      const nq = $("q");
      if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); }
    };
    q.onkeydown = (e) => {
      if (e.key === "Enter" && state.hits[0]) pick(state.hits[0]);
    };
  }
  document.querySelectorAll("[data-pick]").forEach((b) => {
    b.onclick = () => {
      const hit = state.hits.find((h) => h.id === b.dataset.pick) || state.index.find((h) => h.id === b.dataset.pick);
      if (hit) pick(hit);
    };
  });
  document.querySelectorAll("[data-cond]").forEach((b) => {
    b.onclick = () => { if (state.sel) { state.sel.cond = b.dataset.cond; render(); } };
  });
  document.querySelectorAll("[data-comp]").forEach((b) => {
    b.onclick = () => { if (state.sel) { state.sel.complete = b.dataset.comp; render(); } };
  });
  document.querySelectorAll("[data-mode]").forEach((b) => {
    b.onclick = () => { state.mode = b.dataset.mode; render(); };
  });
  const model = $("model");
  if (model && $("searchVariant")) {
    const sel = state.sel;
    const submit = (value,refresh=false) => {
      sel.model = value.trim();
      sel.unmatched = !isFirearm(sel) && Boolean(sel.model || sel.kind === "live");
      if (!isFirearm(sel) && sel.kind !== "live") {
        Object.assign(sel,state.gunBook);
        state.live = null;
      }
      sel.pending = false;
      if (isFirearm(sel)) return runGunLookup(refresh);
      const original = state.market?.exact?.original || state.market;
      state.exact = null;
      const code = modelCode(sel.model);
      const exact = code && code === sel.model.toUpperCase() ? {code,kind:sel.name,original} : null;
      runLookup(false,exact);
    };
    model.oninput = () => {
      sel.model = model.value;
      if (sel.pending) {
        if (isFirearm(sel)) {
          $("trueGunValueBtn").href = trueGunValueUrl(sel);
          $("gunBrokerBtn").href = gunBrokerUrl(sel);
          $("gunWatcherBtn").href = gunWatcherUrl(sel);
        }
        return;
      }
      state.gunSeq++;
      state.lookupBusy = false;
      sel.pending = true;
      render();
    };
    model.onkeydown = e => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        if (!state.lookupBusy) submit(model.value);
      }
    };
    $("searchVariant").onclick = () => submit(model.value);
    $("clearVariant").onclick = () => submit("");
    ($("refreshGun") || $("liveBtn")).onclick = () => submit(model.value,true);
    document.querySelectorAll("[data-variant]").forEach(b => b.onclick = () => {
      let value = b.dataset.variant;
      if (isFirearm(sel)) {
        const gen = /\bgen(?:eration)?[\s.-]*(ii|i|[12])\b/i;
        const current = model.value.trim();
        if (gen.test(value)) value = (current.replace(gen,"").trim()+" "+value).trim();
        else if (gen.test(current)) value += " "+current.match(gen)[0];
      }
      submit(value);
    });
  } else if (model) model.oninput = () => { state.sel.model = model.value; };
  if ($("useMedian")) $("useMedian").onclick=()=>{
    state.sel.customResale=Number($("useMedian").dataset.price);
    render();
  };
  const custom = $("customResale");
  if (custom) custom.onchange = () => {
    if (state.sel) { state.sel.customResale = Number(custom.value) || 0; render(); }
  };
  if ($("editMaker")) $("editMaker").onclick = () => pick({...state.sel.entry,kind:"maker"});
  if ($("otherMaker")) $("otherMaker").onclick = () => pick({kind:"maker",maker:state.q.trim(),name:state.q.trim(),tail:""});
  const entry = $("makerModel");
  if (entry) {
    const buttons = document.querySelectorAll("[data-type]");
    $("makerName").oninput = entry.oninput = () => {
      state.maker.maker = $("makerName").value.trim();
      state.maker.tail = entry.value;
      $("makerHelp").textContent = makerHelp(state.maker.maker,entry.value,state.maker.ar);
      buttons.forEach(b => b.disabled = !entry.value.trim() || !state.maker.maker);
    };
    if ($("arDirectory")) $("arDirectory").onchange = () => {
      $("makerName").value = $("arDirectory").value;
      entry.oninput();
      entry.focus();
    };
    buttons.forEach(b => b.onclick = () => {
      if (!entry.value.trim() || !state.maker.maker) return;
      const itemId = [state.maker.ar ? "g5" : "g10","g7","g2","h1"][Number(b.dataset.type)];
      const name = state.maker.maker+" "+entry.value.trim();
      const existing = state.index.find(r => r.kind === "model" && r.name.toLowerCase() === name.toLowerCase() &&
        (itemId === "h1" ? r.catId === "hunt" : isFirearm(r) && trueGunValueKind(r) === trueGunValueKind({itemId})));
      pick(existing || {entry:{...state.maker},kind:"unlisted",id:"unlisted:"+name,name,itemId,catId:itemId==="h1"?"hunt":"guns"});
      if (itemId === "h1") runLookup(false);
    });
  }
  if ($("liveTyped")) $("liveTyped").disabled = state.lookupBusy;
  const liveTyped = $("liveTyped");
  if (liveTyped) liveTyped.onclick = () => runLookup(true);
  if ($("dealCategory")) $("dealCategory").onchange=e=>{
    state.sel.catId=e.target.value;
    state.sel.catLabel=state.sel.catId?catById(state.sel.catId).label:"";
    render();
  };
  const useManual = $("useManualTyped");
  if (useManual) useManual.onclick = () => {
    const n = Number(($("manualTyped") || {}).value) || 0;
    if (!(n > 0)) return;
    const catId=suggestedCategory(state.q);
    state.sel = {
      kind: "manual", id: "manual", name: state.q.trim() || "Manual item",
      catId, catLabel: catId?catById(catId).label:"", itemId: "", ref: "",
      lo: n, hi: n, value: 0, liq: "normal", date: "", url: "", note: "Typed at the counter",
      live: false, liveMid: 0, n: 0, cond: "good", complete: "complete", customResale: n, model: ""
    };
    state.q = state.sel.name;
    render();
  };
  const actual = $("actual");
  if (actual) {
    actual.oninput = () => {
      state.actual = actual.value;
      const valid = Number.isFinite(amount(actual.value,1));
      $("logDeal").disabled = !valid;
      $("schedule").innerHTML = termsHTML(quote(state.sel,state.rates));
      $("actualError").textContent = valid ? "" : "Enter a positive dollar amount.";
    };
    actual.oninput();
  }
  const ticket = $("ticket");
  if (ticket) ticket.oninput = () => { state.ticket = ticket.value; };
  const logMore = document.querySelector(".logMore");
  if (logMore) logMore.addEventListener("toggle", () => { state.logMoreOpen = logMore.open; });
  const logDeal = $("logDeal");
  if (logDeal) logDeal.onclick = () => persist(logCurrent);
  const clearItem = $("clearItem");
  if (clearItem) clearItem.onclick = clearSel;

  document.querySelectorAll("[data-karat]").forEach((b) => {
    b.onclick = () => { state.gold.karat = b.dataset.karat; render(); };
  });
  document.querySelectorAll("[data-unit]").forEach((b) => {
    b.onclick = () => { state.gold.unit = b.dataset.unit; render(); };
  });
  document.querySelectorAll("[data-metal]").forEach(b => b.onclick = () => {
    const g = state.gold;
    const old = metalOf(g.karat);
    if (old === b.dataset.metal) return;
    g[old] = {weight:g.weight,karat:g.karat};
    Object.assign(g,g[b.dataset.metal] || {karat:old==="gold"?".925":"14K",weight:""});
    render();
  });
  if ($("meltMode")) $("meltMode").onclick = () => { state.gold.jewelry=false; render(); };
  if ($("jewelMode")) $("jewelMode").onclick = () => { state.gold.jewelry=true; render(); };
  document.querySelectorAll("[data-jewel]").forEach(input => input.oninput = () => {
    const values = jewelry[metalOf(state.gold.karat)];
    values[input.dataset.jewel] = input.value;
    $("jewelResult").innerHTML = jewelryResult(values.slice(0,3),values[3],state.rates);
  });
  const weight = $("weight");
  if (weight) weight.oninput = () => { state.gold.weight = weight.value; render(); const w = $("weight"); if (w) { w.focus(); w.setSelectionRange(w.value.length, w.value.length); } };
  const editSpot = $("editSpot");
  if (editSpot) editSpot.onclick = () => { state.gold.editSpot = !state.gold.editSpot; render(); };
  document.querySelectorAll("[data-jewel-log]").forEach(button=>button.onclick=()=>{
    const g = state.gold;
    const metal = metalOf(g.karat);
    const inputs = jewelry[metal];
    const result = jewelryQuote(inputs.slice(0,3),inputs[3],state.rates);
    if (typeof result==="string" || result.q.buyTooThin) return alert("Check the comparable sales and costs.");
    const loan = button.dataset.jewelLog==="loan";
    const paid = loan ? result.q.loan : result.q.buy;
    if (!confirm("Log jewelry "+(loan?"loan":"buy")+" for "+money(paid)+"?")) return;
    if (persist(()=>addDeal({catId:"jewel",catLabel:"Jewelry",itemName:g.karat+" "+metal+" jewelry",
      dealKind:button.dataset.jewelLog,loan:paid,suggested:paid,resale:result.net,
      costs:Number(inputs[3]),comps:result.values,weight:g.weight,unit:g.unit,source:"Jewelry comparables",
      charge:loan?result.q.charge:0,status:"open"}))) {
      jewelry[metal]=["","","",""];
      g.weight="";
      render();
    }
  });
  if ($("refreshSpot")) $("refreshSpot").onclick=()=>bootMetals(true);
  if ($("autoSpot")) $("autoSpot").onclick=()=>{
    const g=state.gold;
    const key=metalOf(g.karat);
    delete g.manual[key];
    g[key==="gold"?"spotGold":"spotSilver"]=0;
    render();
    bootMetals(true);
  };
  const sg = $("spotGold");
  for (const [el,key] of [[sg,"gold"],[$("spotSilver"),"silver"]]) {
    if (el) el.onchange=()=>{
      const value=amount(el.value);
      if (!Number.isFinite(value)) { el.value=""; return alert("Enter a positive spot price."); }
      const g=state.gold;
      g[el.id]=value;
      g.manual ??= {};
      g.manual[key]=new Date().toISOString();
      const age=$("spotAge");
      if (age) age.textContent=spotLine();
    };
  }
  const logGold = $("logGold");
  if (logGold) logGold.onclick = () => persist(logGoldDeal);

  const logQ = $("logQ");
  if (logQ) logQ.oninput = () => { state.logQ = logQ.value; render(); const n = $("logQ"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } };
  const logKind = $("logKind");
  if (logKind) logKind.onchange = () => { state.logKind = logKind.value; render(); };
  const csvOut = $("csvOut");
  if (csvOut) csvOut.onclick = () => download("pawn-desk-deals.csv", dealsCsv(loadDeals()), "text/csv");
  document.querySelectorAll("[data-del]").forEach((b) => {
    b.onclick = () => { if (confirm("Move this deal to Recently deleted?")) persist(()=>deleteDeal(b.dataset.del)); render(); };
  });

  document.querySelectorAll("[data-restore]").forEach(b=>b.onclick=()=>{
    if (persist(()=>updateDeal(b.dataset.restore,{deleted:false}))) render();
  });
  document.querySelectorAll("[data-sold]").forEach(b=>b.onclick=()=>{
    const d=loadDeals().find(row=>row._id===b.dataset.sold);
    if (!d) return;
    if (d.dealKind==="loan" && !confirm("Confirm the shop owns this item and has completed its resale.")) return;
    const entered=prompt("Actual sale price",d.sold || "");
    if (entered===null) return;
    const sold=amount(entered);
    const extra=prompt("Additional expenses excluding costs already recorded",d.expenses || "0");
    if (extra===null) return;
    const expenses=/^0(?:\.00?)?$/.test(extra.trim()) ? 0 : amount(extra);
    if (!Number.isFinite(sold+expenses)) return alert("Check the price and expenses.");
    if (persist(()=>updateDeal(d._id,{sold,expenses,soldDay:d.soldDay||shopDay(),status:"sold"}))) render();
  });
  if ($("syncRecords")) $("syncRecords").onclick=async()=>{
    if (state.syncing || !confirm("Merge this device’s records, including ticket numbers and deletions, with the shop server? Devices with the same shop token can sync this log.")) return;
    state.syncing=true;
    $("syncNote").textContent="Syncing…";
    try { state.syncNote="Synced "+await syncRecords()+" deals · "+new Date().toLocaleTimeString(); }
    catch(e) { state.syncNote=e.message+" Local records kept."; }
    finally { state.syncing=false; if (state.tab==="log") render(); }
  };
  const connect = async () => {
    const url = $("srvUrl").value.trim();
    if (!persist(()=>saveServer(url, url ? $("srvTok").value.trim() : ""))) return;
    state.limits = null;
    state.conn = { ok: false, say: "Testing…" };
    if (state.sel && isFirearm(state.sel)) resetGun();
    render();
    await bootLimits();
    if (state.sel && isFirearm(state.sel)) await runGunLookup();
    else render();
  };
  if ($("addDevice")) $("addDevice").onclick = async () => {
    const box = $("deviceCode");
    $("addDevice").disabled = true;
    box.textContent = "Getting a code…";
    try {
      const got = await newDeviceCode(state.rates);
      const ends = Date.now() + got.seconds * 1000;
      box.innerHTML = `<strong>${esc(got.code.slice(0,3)+" "+got.code.slice(3))}</strong><p>On the new device, open Pawn Desk, go to <b>Setup</b> and type this code.</p><p class="hint"></p>`;
      const tick = () => {
        if (!box.isConnected) return clearInterval(timer);
        const left = Math.ceil((ends - Date.now()) / 1000);
        if (left <= 0) { clearInterval(timer); box.textContent = "That code ran out. Tap Add a device for a new one."; return; }
        box.querySelector(".hint").textContent = "Works once. Good for " + Math.floor(left/60) + ":" + String(left%60).padStart(2,"0");
      };
      const timer = setInterval(tick, 1000); tick();
    } catch (e) { box.textContent = e.message; }
    if ($("addDevice")) $("addDevice").disabled = false;
  };
  if ($("claimForm")) $("claimForm").onsubmit = async (e) => {
    e.preventDefault();
    const code = $("claimCode").value.replace(/\D/g,""), say = $("claimSay"), go = e.target.querySelector("button");
    if (code.length !== 6) { say.textContent = "Type all 6 numbers."; $("claimCode").focus(); return; }
    go.disabled = true; say.textContent = "Connecting…";
    try {
      const got = await claimDevice(code);
      if (!persist(()=>{ if (got.rates && !hasRates()) saveRates(got.rates); saveServer(loadServer().url, got.token); })) return;
      state.rates = loadRates();
      await bootLimits();
      syncLessons().catch(()=>{});
      render();
    } catch (err) { if (say.isConnected) { say.textContent = err.message; go.disabled = false; } }
  };
  if ($("saveSrv")) $("saveSrv").onclick = connect;
  if ($("testSrv")) $("testSrv").onclick = connect;
  const saveRatesBtn = $("saveRates");
  if (saveRatesBtn) saveRatesBtn.onclick = () => {
    const rates = structuredClone(state.rates);
    document.querySelectorAll("[data-buy]").forEach((el) => { rates.buys[el.dataset.buy] = Number(el.value); });
    document.querySelectorAll("[data-ltv]").forEach((el) => { rates.ltvs[el.dataset.ltv] = Number(el.value); });
    rates.meltPct = Math.max(1, Math.min(100, Number(($("meltPct") || {}).value) || 72));
    rates.pawnPct = Math.max(0, Math.min(25, Number(($("pawnPct") || {}).value) || 25));
    rates.pawnSet = true;
    rates.buyFloor = Math.max(0, Number(($("buyFloor") || {}).value) || 0);
    rates.floorSet = true;
    rates.buyMult = Math.max(1, Number(($("buyMult") || {}).value) || 2);
    if (!persist(()=>saveRates(rates))) return;
    state.rates = rates;
    state.setupMsg = "Rates saved.";
    render();
  };
  if ($("previousLog")) $("previousLog").onclick = () => {
    try { download("previous-log.json",JSON.stringify(exportBackup(true)),"application/json"); }
    catch { alert("No previous log saved yet."); }
  };
  const bakOut = $("bakOut");
  if (bakOut) bakOut.onclick = () => download("pawn-desk-backup.json", JSON.stringify(exportBackup()), "application/json");
  const bakIn = $("bakIn");
  if (bakIn) bakIn.onchange = () => {
    const f = bakIn.files && bakIn.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const pack = JSON.parse(String(rd.result || ""));
        const preview = previewBackup(pack);
        if (!confirm("Add "+preview.added+" new records and restore saved settings? Existing deal IDs are kept. A recovery file will download first.")) return;
        download("before-restore.json",JSON.stringify(exportBackup()),"application/json");
        if (!persist(()=>importBackup(pack))) return;
        state.rates = loadRates();
        state.setupMsg = "Backup restored. Server address and token were left as they are.";
      } catch (e) {
        state.setupMsg = "That file is not a shop backup.";
      }
      render();
    };
    rd.readAsText(f);
  };
}

function pick(hit) {
  if (hit.kind === "maker") {
    clearSel();
    state.maker = hit;
    state.q = hit.maker || 'AR-15';
    render();
    (hit.ar && !hit.maker ? $("arDirectory") : $("makerModel"))?.focus();
    return;
  }
  state.maker = null;
  if (hit.kind === "cat") {
    state.q = hit.name;
    state.hits = search(hit.name, state.index, 10);
    render();
    return;
  }
  state.gunSeq++;
  state.lookupBusy = false;
  state.market = null;
  state.exact = null;
  state.sel = selectionFromHit(hit);
  if (hit.entry) state.sel.entry = hit.entry;
  const {lo, hi, date, n, live, liveMid} = state.sel;
  state.gunBook = {lo, hi, date, n, live, liveMid};
  state.q = pickName(hit);
  state.hits = [];
  state.live = null;
  state.lookupMsg = "";
  state.actual = "";
  state.ticket = "";
  state.logMoreOpen = false;
  render();
  if (isFirearm(state.sel)) runGunLookup();
}

function clearSel() {
  $("scoutHandoff")?.remove();
  state.maker = null;
  state.lookupBusy = false;
  state.market = null;
  state.exact = null;
  state.sel = null;
  state.q = "";
  state.hits = [];
  state.live = null;
  state.lookupMsg = "";
  state.gunSeq++;
  state.actual = "";
  state.ticket = "";
  state.logMoreOpen = false;
  render();
  const q = $("q");
  if (q) q.focus();
}

function useSales(live,qtext) {
      state.live = live;
      if (state.sel) state.sel.unmatched = false;
      if (!state.sel) {
        const catId=suggestedCategory(qtext);
        state.sel = {
          kind: "live", id: "live", name: qtext, catId, catLabel: catId?catById(catId).label:"",
          itemId: "", ref: "", lo: live.lo, hi: live.hi, value: 0, liq: "normal",
          date: new Date().toISOString().slice(0, 10), url: live.url, note: live.n + " live comps",
          live: true, liveMid: live.mid, n: live.n, cond: "good", complete: "complete", customResale: 0, model: ""
        };
        state.q = qtext;
      } else {
        state.sel.lo = live.lo;
        state.sel.hi = live.hi;
        state.sel.liveMid = live.mid;
        state.sel.live = true;
        state.sel.n = live.n;
        state.sel.date = new Date().toISOString().slice(0, 10);
      }
}

async function runLookup(fromTyped, exact=null) {
  const sel = state.sel;
  const requested = state.q;
  if (!exact && state.exact && sel?.model===state.exact.code) exact=state.exact;
  const request = ++state.gunSeq;
  state.market = null;
  const qtext = exact?.kind || (fromTyped ? state.q.trim() : lookupQuery(sel, state.q));
  if (!qtext) return;
  const catId = sel ? sel.catId : "";
  const itemId = sel ? sel.itemId : "";
  const blind = ebayBlindReason(catId, itemId, qtext);
  if (blind) { state.lookupBusy = false; state.lookupMsg = blind; render(); return; }
  state.lookupBusy = true;
  state.lookupMsg = "Looking up sold prices…";
  render();
  const valid = () => request === state.gunSeq && state.sel === sel && (sel || state.q===requested);
  const market = await research(qtext, valid, term => {
    state.lookupMsg = "Checking eBay for " + term + "…";
    render();
  }, exact);
  if (request !== state.gunSeq) return;
  state.lookupBusy = false;
  state.lookupMsg = "";
  if (valid() && market) {
    state.market=market;
    const live=market.groups[0].sold;
    if (live.n>=4 && live.basis==="sold") {
      market.index=0;
      market.tab="sold";
    }
    if (exact) {
      if (live.n>0 && live.mid>0 && live.basis==="sold") {
        live.exactCode=exact.code;
        useSales(live,qtext);
        state.exact=exact;
        state.sel.model=exact.code;
        state.lookupMsg=exact.code+" · "+live.n+" matching sale"+(live.n===1?"":"s")+". "+
          (state.sel.customResale?"Custom resale still controls the offer. ":"Resale and offer updated. ")+
          (live.n<4?"Small sample. Verify condition and accessories.":"");
      } else {
        state.lookupMsg=exact.code+(live.error?" lookup unavailable.":" has no matching used sales.")+
          " Active prices are for reference only.";
      }
    } else if (live.n>=4 && live.basis==="sold") useSales(live,qtext);
    else state.lookupMsg = live.error ? "Sold search unavailable. Check your connection or try again." :
      "Only "+live.n+" exact sales. Review the listings below.";
  }
  render();
}

function logCurrent() {
  const sel = state.sel;
  if (!sel) return;
  const q = quote(sel, state.rates);
  const sug = state.mode === "loan" ? q.loan : q.buy;
  const paid = amount(state.actual,sug);
  if (!Number.isFinite(paid) || q.buyTooThin) return alert("Check the amount before logging.");
  addDeal({
    catId: sel.catId, catLabel: sel.catLabel, itemId: sel.itemId, itemName: sel.name,
    model: sel.model || "", cond: sel.cond, complete: sel.complete,
    resale: Math.round(q.resale), suggested: sug, loan: paid, dealKind: state.mode,
    source: sourceBanner(sel,state.live).title, charge: state.mode === "loan" ? pawnCharge(paid,q.pawnPct) : 0, pawnPct: q.pawnPct,
    ticket: String(state.ticket || "").trim().slice(0, 24), status: "open"
  });
  clearSel();
}

function logGoldDeal() {
  const g = state.gold;
  const metal = metalOf(g.karat);
  const spot = metal === "silver" ? g.spotSilver : g.spotGold;
  const out = goldOffer(spot, g.karat, g.weight, g.unit, state.rates.meltPct);
  if (!(out.grams > 0 && out.offer > 0)) return;
  const paid = goldR5(out.offer);
  addDeal({
    catId: "metal", catLabel: metal === "silver" ? "Silver" : "Gold",
    itemName: g.karat + " " + (metal === "silver" ? "silver" : "gold") + " " + g.weight + (g.unit === "dwt" ? " dwt" : " g"),
    resale: Math.round(out.melt), suggested: paid, loan: paid, dealKind: "buy",
    cond: g.karat, status: "open"
  });
  state.gold.weight = "";
  render();
}

function download(name, text, type) {
  const b = new Blob([text], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function resetGun() {
  state.gunSeq++;
  Object.assign(state.sel, state.gunBook);
  state.live = null;
  state.lookupBusy = true;
  state.lookupMsg = "Checking TrueGunValue…";
}

async function runGunLookup(refresh = false) {
  const sel = state.sel;
  if (!sel || !isFirearm(sel)) return;
  resetGun();
  const seq = state.gunSeq;
  render();
  try {
    if (refresh || !state.limits) await bootLimits();
    if (seq !== state.gunSeq) return;
    if (!state.limits?.gunComps) throw new Error("disabled");
    const live = await fetchGunComps(gunLookupQuery(sel), trueGunValueKind(sel), sel.model || "", refresh);
    if (seq !== state.gunSeq) return;
    state.live = live;
    const price = Number(live.suggested) || Number(live.usedAvg) || 0;
    if (!(price > 0)) throw new Error("missing");
    {
      state.sel.liveMid = price;
      state.sel.live = true;
      state.sel.n = live.filterMatched >= 2 ? live.filterMatched : (live.soldCount || 0);
      state.sel.date = new Date().toISOString().slice(0, 10);
      if (live.filteredRange && live.filterMatched >= 2) {
        state.sel.lo = live.filteredRange.lo;
        state.sel.hi = live.filteredRange.hi;
      }
    }
    state.lookupMsg = live.cached ? "Saved TrueGunValue result · up to 6 hours old" : "TrueGunValue updated";
  } catch (e) {
    if (seq !== state.gunSeq) return;
    state.live = null;
    if (e.code === "bad_token") {
      state.conn = { ok: false, code: "bad_token", say: "This device’s token no longer works. Connect it again." };
      state.limits = null;
    }
    const errors = {
      unreadable:"TrueGunValue returned no readable sale price for this entry.",
      missing:"No usable price was returned for this entry.",
      blocked:"The pricing site blocked this request. Try again later.",
      firecrawl_quota:"The pricing service reached its request limit.",
      firecrawl_auth:"The pricing service rejected its credentials.",
      gun_comps_error:"The pricing service could not retrieve this page. Try again later."
    };
    const reason = !state.conn?.ok ? state.conn?.say : !state.limits?.gunComps ?
      "Live firearm pricing is disabled." : errors[e.code] || "TrueGunValue lookup failed.";
    state.lookupMsg = reason + " Live price unavailable.";
  }
  state.lookupBusy = false;
  render();
}

let connectionSeq = 0;
export async function bootLimits() {
  const id = ++connectionSeq;
  const got = await ping();
  if (id !== connectionSeq) return;
  state.conn = got;
  const status = $("connectionStatus");
  if (status) status.textContent = got.say;
  state.limits = got.limits || null;
  paintTicker();
}

let lastCheck=0;
let checking=false;
export async function bootMetals(force=false) {
  if (checking || (!force && Date.now()-lastCheck<300000)) return;
  checking=true;
  lastCheck=Date.now();
  try {
    historyData().then(data=>{
      if (data.gold) state.history=data;
      else state.history ??= {};
      if ($("metalTrend")) $("metalTrend").innerHTML=trend(state.history,metalOf(state.gold.karat));
    });
    const got=await fetchMetals();
    const g=state.gold;
    g.failed=!got;
    if (got) {
      if (!g.manual?.gold) g.spotGold=got.gold;
      if (!g.manual?.silver) g.spotSilver=got.silver;
      g.spotSrc=got.source || "Spot";
      g.spotAt=got.at || new Date().toISOString();
    }
    if (state.tab==="gold" && !g.editSpot && !document.activeElement?.matches("input")) render();
    else paintTicker();
  } finally { checking=false; }
}

if (typeof window !== "undefined") {
  setInterval(()=>{
    paintTicker();
    if ($("spotAge")) $("spotAge").textContent=spotLine();
    if (!document.hidden) bootMetals();
  },30000);
  document.addEventListener("visibilitychange",()=>{ if (!document.hidden) bootMetals(); });
}

setupScan({state,render,setTab,persist,esc});
