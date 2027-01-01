import {syncRecords,report} from "./records.js";
/* The app's frame, and the Metals, Deal Log and Setup screens.
   The Price screen is find.js (start here) and scan.js (one item). */

import { trend, historyData, jewelryResult, jewelryQuote } from "./metals.js";
import { CATALOG, BUY_DEFAULT, GOLD_PURITY } from "./catalog.js";
import { money, freshness } from "./pricing.js";
import { goldOffer, metalOf, r5 as goldR5, meltPerGram, meltPerDwt } from "./gold.js";
import {
  loadRates, saveRates, hasRates, loadServer, saveServer, loadDeals, addDeal, deleteDeal,
  exportBackup, importBackup, dealsCsv, previewBackup, updateDeal, allRecords, shopDay
} from "./storage.js";
import { ping, fetchMetals, newDeviceCode, claimDevice } from "./api.js";
import { learnedHTML, forget, syncLessons } from "./learn.js";
import { setupScan, photoHTML, wirePhoto } from "./scan.js";
import { setupFind } from "./find.js";

const $ = (id) => document.getElementById(id);

export const state = {
  tab: "price",
  q: "",
  hits: [],
  maker: null,
  mode: (() => { try { return localStorage.getItem("scout_mode") === "loan" ? "loan" : "buy"; } catch { return "buy"; } })(),
  limits: null,
  index: [],
  prices: { rows: [] },
  rates: loadRates(),
  gold: { karat: "14K", unit: "g", weight: "", spotGold: 0, spotSilver: 0, spotSrc: "", spotAt: "", editSpot: false },
  logQ: "",
  logKind: "all",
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
  // Typing is not lost when a lookup lands and the screen redraws.
  const field = document.activeElement;
  const photoFocus=state.photo?.active && /^photo(?:Ask|Sell|Fees|Units|Name|Brand|Model)$/.test(field?.id||'') ? field.id : '';
  let photoCaret=null;
  if(photoFocus && field.type!=='number')try{photoCaret=[field.selectionStart,field.selectionEnd];}catch{}
  paintTicker();
  document.querySelectorAll("[data-tab]").forEach((b) => {
    b.classList.toggle("on", b.dataset.tab === state.tab);
  });
  document.body.dataset.tab = state.tab;
  if (state.tab === "gold") view.innerHTML = goldHTML();
  else if (state.tab === "log") view.innerHTML = logHTML();
  else if (state.tab === "setup") view.innerHTML = setupHTML();
  else view.innerHTML = photoHTML();
  wire();
  const photoField=photoFocus && $(photoFocus);
  if(photoField){photoField.focus({preventScroll:true});if(photoCaret)try{photoField.setSelectionRange(...photoCaret);}catch{}}
}

function detailRows(rows) {
  return `<dl class="detailRows">${rows.map(([label,value]) =>
    `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>`;
}

function amount(input, fallback) {
  const raw = String(input??"").trim();
  if (!raw) return fallback;
  if (!/^\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw)) return NaN;
  const value = Number(raw.replace(/[$,]/g,""));
  return value>0 && Number.isSafeInteger(Math.round(value*100)) ? value : NaN;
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
      <div class="lbl">Rates</div>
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
  document.querySelectorAll("[data-drop-rate]").forEach(b=>b.onclick=()=>{ const itemBuys={...state.rates.itemBuys}; delete itemBuys[b.dataset.dropRate]; if (persist(()=>saveRates({...state.rates,itemBuys}))) { state.rates=loadRates(); render(); } });
  document.querySelectorAll("[data-forget]").forEach(b=>b.onclick=()=>{ if (persist(()=>forget(b.dataset.forget))) render(); });
  for (const [attr,key] of [["learnUp","learnUp"],["learnOff","learnOff"]])
    document.querySelectorAll(attr==="learnUp"?"[data-learn-up]":"[data-learn-off]").forEach(b=>b.onclick=()=>{
      const id=b.dataset[attr], next={...state.rates,[key]:{...state.rates[key],[id]:!state.rates[key]?.[id]}};
      if (persist(()=>saveRates(next))) { state.rates=loadRates(); render(); }
    });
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
  if (csvOut) csvOut.onclick = () => download("scout-deals.csv", dealsCsv(loadDeals()), "text/csv");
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
    render();
    await bootLimits();
    render();
  };
  if ($("addDevice")) $("addDevice").onclick = async () => {
    const box = $("deviceCode");
    $("addDevice").disabled = true;
    box.textContent = "Getting a code…";
    try {
      const got = await newDeviceCode(state.rates);
      const ends = Date.now() + got.seconds * 1000;
      box.innerHTML = `<strong>${esc(got.code.slice(0,3)+" "+got.code.slice(3))}</strong><p>On the new device, open Scout, go to <b>Setup</b> and type this code.</p><p class="hint"></p>`;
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
  if (bakOut) bakOut.onclick = () => download("scout-backup.json", JSON.stringify(exportBackup()), "application/json");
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
setupFind({state,render,esc});
