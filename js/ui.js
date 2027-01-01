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
  loadRates, saveRates, loadServer, saveServer, loadDeals, addDeal, deleteDeal,
  exportBackup, importBackup, dealsCsv, previewBackup, updateDeal, allRecords, shopDay, mergeRecords, saveDeals,
  loadPhotoHistory, importPhotoHistory
} from "./storage.js";
import { ping, fetchMetals, fetchGunComps, lookupBarcode } from "./api.js";
import { framesFromFile, identify, research as photoResearch, soldPrices } from "./photo.js";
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
  const photoFocus=state.photo?.active && /^photo(?:Ask|Sell|Fees|Name|Brand|Model)$/.test(field?.id||'') ? field.id : '';
  let photoCaret=null;
  if(photoFocus && field.type!=='number')try{photoCaret=[field.selectionStart,field.selectionEnd];}catch{}
  const caret = field?.id === "model" && field.value === state.sel?.model
    ? [field.selectionStart, field.selectionEnd, field.selectionDirection] : null;
  paintTicker();
  document.querySelectorAll("[data-tab]").forEach((b) => {
    b.classList.toggle("on", b.dataset.tab === state.tab);
  });
  if (state.tab === "gold") view.innerHTML = goldHTML();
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
  if(state.photo?.active) return photoPriceHTML();
  const sel = state.sel;
  const q = sel ? quote(sel, state.rates) : null;
  const hits = state.hits;
  const showHits = state.q && hits.length && !(sel && pickName(sel) === state.q);
  return `<div class="priceGrid">
    <div class="colMain">
      <div class="card">
        <div class="photoStart"><strong>Price an item from a photo</strong><p class="hint">Take a picture and see the item and available prices here.</p><label class="btn primary photoUpload">Take photo<input id="photoCamera" type="file" accept="image/*" capture="environment" hidden></label> <label class="btn ghost photoUpload">Item + label or video<input id="photoFile" multiple type="file" accept="image/*,video/*" hidden></label> <label class="btn ghost photoUpload">Scan barcode<input id="photoBarcode" type="file" accept="image/*" capture="environment" hidden></label></div>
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

function photoValues(){
  const p=state.photo, sel=state.sel;
  if(!p || !sel || !sel.catId) return null;
  const value=quote(sel,state.rates).resale;
  const expenses=Number(p.expenses);
  if(!(value>0) || !Number.isFinite(expenses) || expenses<0 || expenses>=value)return null;
  const netQuote=quote({...sel,customResale:value-expenses},state.rates);
  if(netQuote.buyTooThin)return null;
  return {sale:value,cap:netQuote.buy,profit:p.asking!==''?value-Number(p.asking)-expenses:null};
}

function photoPriceHTML(){
  const p=state.photo, sel=state.sel, v=photoValues();
  const ask=Number(p.asking);
  const validAsk=p.asking!=='' && Number.isFinite(ask) && ask>=0;
  const verdict=v && validAsk ? (p.manual?'Your estimate · ':'')+(ask<=v.cap?'BUY':'PASS') : '';
  const soldSources=(state.live?.listings||[]).map(o=>({shop:'eBay',price:o.price,kind:'Sold',condition:o.condition,title:o.title,url:o.url}));
  const offers=[...soldSources,...(p.report?.offers||[])].filter(o=>Number.isFinite(+o.price)&&+o.price>0).slice(0,16);
  const retail=offers.filter(o=>o.kind==='Asking' && o.condition==='New' && o.variant_match==='exact' && ['exact_model','same_product'].includes(o.match_level) && /^https:\/\//.test(o.url)).sort((a,b)=>a.price-b.price)[0];
  const links=offers.map(o=>{
    let safe='';try{const u=new URL(o.url);if(u.protocol==='https:')safe=u.href;}catch{}
    return `<li>${safe?`<a href="${esc(safe)}" target="_blank" rel="noopener noreferrer">`:''}${esc(o.shop||'Source')} · ${money(+o.price)} · ${esc(o.kind==='Sold'?'sold':'asking')} · ${esc(o.condition||'condition unknown')}${safe?'</a>':''}<small>${esc(o.title||'')}</small></li>`;
  }).join('');
  return `<div class="photoDesk">
    <div class="photoTop"><h2>Price from a photo</h2><button type="button" class="btn ghost" id="photoBack">Back to desk</button></div>
    <div class="photoActions"><label class="btn primary photoUpload">${p.image?'New photo':'Take photo'}<input id="photoCamera" type="file" accept="image/*" capture="environment" hidden></label><label class="btn ghost photoUpload">Item + label or video<input id="photoFile" multiple type="file" accept="image/*,video/*" hidden></label><label class="btn ghost photoUpload">Scan barcode<input id="photoBarcode" type="file" accept="image/*" capture="environment" hidden></label></div>
    ${p.image?`<img class="photoPreview" src="${esc(p.image)}" alt="Your item">`:''}
    <p class="hint" role="status">${esc(p.status||'')}</p>
    ${p.choices?`<div class="photoChoices">${p.choices.map((item,i)=>`<button type="button" class="btn ghost" data-photo-choice="${i}">${esc([item.brand,item.name].filter(Boolean).join(' '))}</button>`).join('')}</div>`:''}
    ${p.item?`<h2 class="photoName">${esc(p.item.name)}${p.item.model && !p.item.name.toLowerCase().includes(p.item.model.toLowerCase())?' · '+esc(p.item.model):''}</h2><p class="hint">${sel.cond==='new'?'New':esc(COND[sel.cond].label)} pricing · ${esc(COMPLETE[sel.complete].label)} · Check details</p>${p.item.readerNote?`<p class="hint">${esc(p.item.readerNote)}</p>`:''}
      <div class="photoDecision"><span>Buy up to</span><strong id="photoCap">${v?money(v.cap):'—'}</strong><div class="photoNumbers"><div><span>Selling estimate</span><b id="photoSale">${v?money(v.sale):'—'}</b></div><div><span>Projected profit</span><b id="photoProfit">${v&&v.profit!=null?money(v.profit):'—'}</b></div></div></div>
      <p class="hint">${p.manual?'Your selling-price scenario.':p.soldCount>=4?`${p.soldCount} matching completed sales. Check condition and accessories.`:p.report||p.errors?.length?'Too few matching sales to quote a buy price.':'Waiting for sale evidence.'} ${sel && !sel.catId?'Choose a category under Details.':''}</p>
      ${retail?`<p class="hint">New asking price · ${esc(retail.shop)} ${money(+retail.price)} · Resale unverified by this listing</p>`:''}
      <label class="lbl" for="photoAsk">What are they asking? ($)<input id="photoAsk" class="num" type="number" min="0" step=".01" value="${esc(p.asking)}" placeholder="Enter asking price"></label>
      ${p.tagDetected?'<p class="hint">Price read from the photo. Check the tag.</p>':''}
      <button type="button" class="btn ghost" id="photoEvaluate">${v?'Evaluate Deal':'Enter selling estimate'}</button>
      <p class="photoVerdict" id="photoVerdict" role="status">${esc(verdict)}</p>
      <button class="btn primary" id="photoLog" ${v && validAsk?'':'hidden'}>Record purchase</button>
      <details class="math" id="photoDetails" ${p.details?'open':''}><summary>Details &amp; sources</summary>
        <div class="photoEdit"><label class="lbl">Item name<input id="photoName" class="num" value="${esc(p.draft?.name??p.item.name)}"></label><label class="lbl">Brand<input id="photoBrand" class="num" value="${esc(p.draft?.brand??p.item.brand??'')}"></label><label class="lbl">Exact model<input id="photoModel" class="num" value="${esc(p.draft?.model??p.item.model??'')}"></label><button type="button" class="btn ghost" id="photoResearchAgain">Research these details</button></div>
        <label class="lbl">Category<select id="photoCategory" class="num"><option value="">Choose a category</option>${CATALOG.map(c=>`<option value="${esc(c.id)}" ${sel?.catId===c.id?'selected':''}>${esc(c.label)}</option>`).join('')}</select></label>
        <label class="lbl">Condition<select id="photoCond" class="num"><option value="new" ${sel.cond==='new'?'selected':''}>New</option>${['like','good','fair','rough'].map(c=>`<option value="${c}" ${sel?.cond===c?'selected':''}>${esc(COND[c].label)}</option>`).join('')}</select></label>
        <label class="lbl">Included items<select id="photoComplete" class="num">${['complete','missing','untested'].map(c=>`<option value="${c}" ${sel?.complete===c?'selected':''}>${esc(COMPLETE[c].label)}</option>`).join('')}</select></label>
        <label class="lbl">Your selling estimate ($)<input id="photoSell" class="num" type="number" min="0" step=".01" value="${esc(p.manual||'')}" placeholder="Optional"></label>
        <label class="lbl">Fees and other expenses ($)<input id="photoFees" class="num" type="number" min="0" step=".01" value="${esc(p.expenses)}"></label>
        <p class="hint" id="photoRoi">${v&&validAsk&&ask>0?'Return on investment '+((v.profit/ask)*100).toFixed(1)+'%':''}</p>
        <p class="hint">Buy limit follows your Pawn Desk buy settings. Profit subtracts the asking price and entered expenses.</p>
        <h3>Sources</h3>${p.soldCount?`<p>${p.soldCount} matching sold listings from the shop's sold-price source.</p>`:''}<ul class="photoSources">${links||'<li>No linked sources returned yet.</li>'}</ul>
      </details>`:''}
  </div>`;
}

function photoSelection(item){
  const text=[item.name,item.brand,item.model].join(' ');
  const catId=/\b(?:rifle|shotgun|pistol|revolver|firearm)\b/i.test(text)?'guns':(CATALOG.some(c=>c.id===item.category && c.id!=='guns')?item.category:suggestedCategory(text.replace(/bass pro shops?/ig,'')));
  return {kind:'manual',id:'photo',name:item.name,catId,catLabel:catId?catById(catId).label:'',itemId:'',ref:'',lo:0,hi:0,value:0,liq:'normal',date:'',url:'',note:'',live:false,liveMid:0,n:0,cond:'good',complete:'complete',customResale:0,model:item.model||''};
}

function refreshPhotoNumbers(){
  const p=state.photo,v=photoValues(),asking=Number(p.asking),valid=p.asking!==''&&Number.isFinite(asking)&&asking>=0;
  if($('photoCap'))$('photoCap').textContent=v?money(v.cap):'—';
  if($('photoSale'))$('photoSale').textContent=v?money(v.sale):'—';
  if($('photoProfit'))$('photoProfit').textContent=v&&valid?money(v.profit):'—';
  if($('photoRoi'))$('photoRoi').textContent=v&&valid&&asking>0?'Return on investment '+((v.profit/asking)*100).toFixed(1)+'%':'';
  if($('photoVerdict'))$('photoVerdict').textContent=v&&valid?(p.manual?'Your estimate · ':'')+(asking<=v.cap?'BUY':'PASS'):'';
  if($('photoEvaluate'))$('photoEvaluate').textContent=v?'Evaluate Deal':'Enter selling estimate';
  const log=$('photoLog');if(log)log.hidden=!(v&&valid);
}

function startPhoto(files,barcode=false){
  if(!files.length)return;
  state.gunSeq++;
  const seq=(state.photoSeq||0)+1;state.photoSeq=seq;
  state.photo={active:true,status:'Reading your photo…',asking:'',expenses:'0',manual:0,soldCount:0,details:false};
  state.sel=null;state.live=null;state.market=null;state.mode='buy';render();
  requestAnimationFrame(()=>{if($('view'))$('view').scrollTop=0;});
  const valid=()=>state.photoSeq===seq && state.photo?.active;
  (async()=>{
    try{
      if(files.length>3 || (files.length>1 && files.some(f=>f.type.startsWith('video/'))))throw Error('Select up to three photos of one item or one video.');
      const frames=(await Promise.all(files.map(framesFromFile))).flat();if(!valid())return;
      state.photo.image=frames[0];render();
      if(barcode){
        state.photo.status='Reading barcode…';render();
        const result=await lookupBarcode(frames[0]);if(!valid())return;
        if(result.offers.length){state.photo.status='Barcode '+result.code+' found. Choose the matching item.';state.photo.choices=result.offers.slice(0,8).map(o=>({name:o.title,brand:'',model:'',evidence:'Barcode lookup '+result.code}));render();return;}
        state.photo.status=result.code?'No listing matched barcode '+result.code+'. Checking the photo…':'No barcode found. Checking the photo…';render();
      }
      const result=await identify(frames,valid);if(!valid())return;
      const items=result?.items||[];
      if(!items.length)throw Error('Could not identify the item. Try a clearer photo of the label.');
      if(items.length>1){state.photo.status='Several items detected. Choose the item below.';state.photo.choices=items;render();return;}
      selectPhotoItem(items[0],seq);
    }catch(error){if(valid()){state.photo.status=error.message||'Could not read this photo.';render();}}
  })();
}

function selectPhotoItem(item,seq){
  if(state.photoSeq!==seq)return;
  const p=state.photo;
  const raw=String(item.name||'').trim(),brand=String(item.brand||'').trim();
  const name=(brand && !raw.toLowerCase().includes(brand.toLowerCase())?brand+' '+raw:raw).trim();
  p.item={name,readerNote:String(item.reader_note||''),category:item.category,condition:item.condition,missing:item.missing_parts,brand:String(item.brand||''),model:String(item.model||''),evidence:String(item.evidence||'')};
  if(p.asking==='' && /^\d+(?:\.\d{1,2})?$/.test(String(item.tag_price||''))){p.asking=String(item.tag_price);p.tagDetected=true;}
  p.choices=null;state.sel=photoSelection(p.item);
  if(['new','like','good','fair','rough'].includes(item.condition))state.sel.cond=item.condition;
  if(item.missing_parts && !/^(none|unknown|null|n\/a|no visible missing parts)\.?$/i.test(item.missing_parts))state.sel.complete='missing';
  startPhotoResearch(seq);
  requestAnimationFrame(()=>{if($('view'))$('view').scrollTop=0;});
}

function startPhotoResearch(seq){
  const p=state.photo,sel=state.sel,valid=()=>state.photoSeq===seq && state.photo===p && state.sel===sel;
  p.status='Checking sold prices and retail listings…';p.report=null;p.soldCount=0;p.errors=[];state.live=null;
  sel.liveMid=0;sel.live=false;sel.n=0;render();
  let remaining=2;
  const finish=()=>{if(valid() && --remaining===0){p.status=p.errors.length?'Some price research was unavailable.':'Price research complete.';render();}};
  photoResearch(p.item,p.image,valid).then(report=>{
    if(!valid()||!report)return;
    p.report=report;
    const norm=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
    const brand=norm(p.item.brand),model=norm(p.item.model);
    const seen=new Set(), rows=(report.offers||[]).filter(o=>{
      const title=' '+norm(o.title)+' ';
      let key='';try{const u=new URL(o.url);if(u.protocol==='https:')key=u.hostname+u.pathname.replace(/\/$/,'');}catch{}
      if(!brand||!model||!title.includes(' '+brand+' ')||!title.includes(' '+model+' ')||o.kind!=='Sold'||o.condition!==(sel.cond==='new'?'New':'Used')||o.variant_match!=='exact'||!['exact_model','same_product'].includes(o.match_level)||!/^\d{4}-\d{2}-\d{2}$/.test(o.sold_date||'')||!(+o.price>0)||!key||seen.has(key))return false;
      seen.add(key);return true;
    }).map(o=>({price:+o.price,title:o.title,date:o.sold_date,condition:o.condition,url:o.url})).sort((a,b)=>a.price-b.price);
    if(rows.length>=4 && rows.length>p.soldCount){
      const prices=rows.map(o=>o.price),n=prices.length;
      const sold={n,mid:(prices[Math.floor((n-1)/2)]+prices[Math.floor(n/2)])/2,lo:prices[Math.floor(n*.25)],hi:prices[Math.min(n-1,Math.floor(n*.75))],basis:'sold',source:'verified sales',listings:rows};
      applyPhotoSold(sel,p,sold);
    }
    render();
  }).catch(()=>{if(valid())p.errors.push('web');}).finally(finish);
  (sel.catId==='guns'?Promise.resolve(null):soldPrices(p.item,sel.cond)).then(sold=>{
    if(!valid()||!sold||sel.catId==='guns')return;
    if(sold.n>p.soldCount){p.soldCount=sold.n;if(sold.n>=4)applyPhotoSold(sel,p,sold);}
    render();
  }).catch(()=>{if(valid())p.errors.push('sold');}).finally(finish);
}

function applyPhotoSold(sel,p,sold){
  p.soldCount=sold.n;state.live=sold;sel.live=true;sel.liveMid=sold.mid;sel.lo=sold.lo;sel.hi=sold.hi;sel.n=sold.n;sel.date=new Date().toISOString().slice(0,10);sel.url=sold.url||'';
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
  let photos=[];try{photos=loadPhotoHistory();}catch{}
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
    <details class="math" id="photoHistory" ${state.photoHistoryOpen?'open':''}><summary>Saved Scout searches (${photos.length})</summary><p class="hint">Saved searches are separate from purchases and pawn deals.</p><label class="btn ghost photoUpload">Import Scout field log<input id="importPhotoHistory" type="file" accept="application/json,.json" hidden></label><p role="status">${esc(state.photoImportMsg||'')}</p>${photos.map((r,i)=>`<button type="button" class="btn ghost savedPhoto" data-saved-photo="${i}">${esc(r.product)} · ${esc(new Date(Number(r.time)).toLocaleDateString())}</button>`).join('')}</details>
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
      <div class="lbl">Shop service</div>
      <p class="hint">The shop address is filled in automatically. Save your token once per browser. Address and token stay on this device. They never go in a backup file.</p>
      <label class="lbl" for="srvUrl">Railway server URL</label>
      <input id="srvUrl" class="num" value="${esc(srv.url)}" placeholder="https://…">
      <label class="lbl" for="srvTok">Token</label>
      <input id="srvTok" class="num" type="password" value="${esc(srv.token)}" placeholder="PAWN_TOKEN">
      <div class="row">
        <button type="button" class="btn" id="saveSrv">Save</button>
        <button type="button" class="btn ghost" id="testSrv">Test connection</button>
        <span id="connectionStatus">${pill}</span>
      </div>
    </div>
    <div class="card">
      <div class="lbl">Price book</div>
      <p class="hint">${book.filter(r=>freshness(r,today).id!=="fresh").length} of ${book.length} prices need review · Latest entry ${esc(latest || "unknown")}</p>
      ${overdue?'<p class="variantAlert">No new prices in the past week. Check the scheduled update.</p>':""}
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

function wirePhoto(){
  for(const id of ['photoCamera','photoFile','photoBarcode']) if($(id))$(id).onchange=e=>startPhoto(Array.from(e.target.files||[]),id==='photoBarcode');
  if($('photoHistory'))$('photoHistory').ontoggle=e=>{state.photoHistoryOpen=e.target.open;};
  if($('importPhotoHistory'))$('importPhotoHistory').onchange=async e=>{
    const file=e.target.files?.[0];if(!file)return;
    try{if(file.size>5000000)throw Error('File too large');const added=importPhotoHistory(JSON.parse(await file.text()));state.photoImportMsg=added+' saved searches imported.';}
    catch{state.photoImportMsg='Could not import this field log. The existing records were kept.';}
    render();
  };
  document.querySelectorAll('[data-saved-photo]').forEach(b=>b.onclick=()=>{
    const row=loadPhotoHistory()[Number(b.dataset.savedPhoto)];if(!row)return;
    state.photoSeq=(state.photoSeq||0)+1;
    const item={name:row.product,brand:'',model:'',evidence:'Previously saved search'};
    const offers=(Array.isArray(row.rows)?row.rows:[]).map(o=>({shop:'Saved reference',title:row.product,price:Number(o.price)||0,condition:o.condition||'',kind:o.kind||'Asking',url:o.url||''}));
    state.photo={active:true,item,image:'',status:'Saved search. Research again for current prices.',asking:String(row.cost??''),expenses:String(row.fees??'0'),manual:0,soldCount:0,details:true,report:{offers}};
    state.sel=photoSelection(item);state.live=null;state.market=null;state.mode='buy';setTab('price');
  });
  const p=state.photo;if(!p?.active)return;
  if($('photoBack'))$('photoBack').onclick=()=>{state.photoSeq++;state.photo=null;state.sel=null;state.live=null;state.q='';render();};
  document.querySelectorAll('[data-photo-choice]').forEach(b=>b.onclick=()=>selectPhotoItem(p.choices[Number(b.dataset.photoChoice)],state.photoSeq));
  if($('photoDetails'))$('photoDetails').ontoggle=e=>{p.details=e.target.open;};
  if($('photoAsk'))$('photoAsk').oninput=e=>{p.asking=e.target.value;p.tagDetected=false;refreshPhotoNumbers();};
  if($('photoEvaluate'))$('photoEvaluate').onclick=()=>{
    refreshPhotoNumbers();
    if(p.asking==='' && photoValues()){$('photoVerdict').textContent='Enter the asking price first.';$('photoAsk').focus();}
    else if(!photoValues()){$('photoDetails').open=true;$(state.sel.catId?'photoSell':'photoCategory').focus();}
  };
  if($('photoSell'))$('photoSell').oninput=e=>{p.manual=Math.max(0,Number(e.target.value)||0);state.sel.customResale=p.manual;refreshPhotoNumbers();};
  if($('photoFees'))$('photoFees').oninput=e=>{p.expenses=e.target.value;refreshPhotoNumbers();};
  for(const [id,key] of [['photoName','name'],['photoBrand','brand'],['photoModel','model']]) if($(id))$(id).oninput=e=>{p.draft=p.draft||{...p.item};p.draft[key]=e.target.value;};
  if($('photoCategory'))$('photoCategory').onchange=e=>{state.sel.catId=e.target.value;state.sel.catLabel=e.target.value?catById(e.target.value).label:'';render();};
  if($('photoCond'))$('photoCond').onchange=e=>{const changed=(state.sel.cond==='new')!==(e.target.value==='new');state.sel.cond=e.target.value;if(changed)startPhotoResearch(++state.photoSeq);else render();};
  if($('photoComplete'))$('photoComplete').onchange=e=>{state.sel.complete=e.target.value;render();};
  if($('photoResearchAgain'))$('photoResearchAgain').onclick=()=>{
    const draft=p.draft||p.item;
    if(!draft.name.trim())return;
    p.item={...p.item,name:draft.name.trim().slice(0,180),brand:draft.brand.trim().slice(0,80),model:draft.model.trim().slice(0,100)};
    p.draft=null;state.sel.name=p.item.name;state.sel.model=p.item.model;
    state.photoSeq++;startPhotoResearch(state.photoSeq);
  };
  if($('photoLog'))$('photoLog').onclick=()=>{
    const sel=state.sel,v=photoValues(),paid=Number(p.asking);
    if(!v||p.asking===''||!Number.isFinite(paid)||paid<0)return;
    if(!persist(()=>addDeal({catId:sel.catId,catLabel:sel.catLabel,itemId:'',itemName:sel.name,model:sel.model,cond:sel.cond,complete:sel.complete,
      resale:v.sale,suggested:v.cap,loan:paid,dealKind:'buy',expenses:Number(p.expenses)||0,
      source:p.manual?'Your selling estimate':p.soldCount+' matching sold listings',charge:0,pawnPct:0,ticket:'',status:'open'})))return;
    state.photoSeq++;state.photo=null;state.sel=null;state.live=null;state.q='';setTab('log');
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
      state.conn = { ok: false, say: "Check your token in Setup." };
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
