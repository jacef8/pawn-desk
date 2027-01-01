/* Price an item from photos: pick, working screen, result.
   This is all of Scout, running on the Price tab. ui.js hands in the shared
   state and helpers once, so this file never imports the screens back. */
import { CATALOG, catById, ebayBlindReason, isFirearm } from './catalog.js';
import { money } from './pricing.js';
import { offer, decide, evidence, classify, bookRow, usableSales, NEEDED } from './deal.js';
import { median, tidy, isEbay, adoptSaved } from './scanlib.js';
import { framesFromFile, shrink, soldPrices } from './photo.js';
import { identifyPhoto, matchPhoto, askingPrices, barcodeListings, researchPhoto, fetchGunComps } from './api.js';
import { trueGunValueKind, gunLookupQuery } from './search.js';
import { learnName, learnKept, learnType, learnPick, recall, recallType, hints, rank, ownSales, track, itemKey } from './learn.js';
import { addDeal, loadPhotoHistory, importPhotoHistory, removePhotoHistory } from './storage.js';

let state, render, setTab, persist, esc;
const $ = id => document.getElementById(id);
export function setupScan(tools) { ({ state, render, setTab, persist, esc } = tools); }

const STEPS = [['photo','Photo loaded'],['label','Reading the label and barcode'],['item','Working out what it is']];
const GRADES = [['new','New, sealed'],['like','Like new'],['good','Good'],['fair','Fair'],['rough','Rough / parts']];
const DONE = [['complete','Everything'],['missing','Missing parts'],['untested','Not tested']];
const short = n => n % 1 ? '$' + n.toFixed(2) : '$' + n.toLocaleString('en-US');
const spread = rows => { const p = rows.map(r => +r.price), lo = Math.min(...p), hi = Math.max(...p); return lo === hi ? short(lo) : short(lo) + ' to ' + short(hi); };
const count = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);
const https = url => { try { const u = new URL(url); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };
const options = (rows, picked) => rows.map(([v, t]) => `<option value="${esc(v)}"${v === picked ? ' selected' : ''}>${esc(t)}</option>`).join('');

/* ---------- starting a scan ---------- */

const pickers = first => `<label class="btn primary photoUpload">${first}<input class="photoPick" type="file" accept="image/*" capture="environment" hidden></label>
  <label class="btn ghost photoUpload">Choose photos or video<input class="photoPick" id="photoFile" multiple type="file" accept="image/*,video/*" hidden></label>`;

export function photoStartHTML() {
  return `<div class="photoStart"><strong>Price an item from a photo</strong>
    <p class="hint">Get what it is, what it sells for and what to pay. Labels and barcodes work too.</p>
    <div class="photoActions">${pickers('Take photo')}</div></div>`;
}

const scan = () => state.photo;
const current = s => state.photo === s;

export function startPhotos(files) {
  if (!files.length) return;
  closePhoto(false);
  state.gunSeq++;
  state.sel = null; state.live = null; state.market = null; state.mode = 'buy';
  const s = state.photo = { active:true, view:'work', files, groups:[], items:[], states:{photo:'now'}, notes:{}, title:'Opening your photo', started:Date.now(), image:'', message:'' };
  state.tab = 'price';
  s.url = files[0].type.startsWith('image/') ? URL.createObjectURL(files[0]) : '';
  s.image = s.url;
  top();
  const videos = files.filter(f => f.type.startsWith('video/')).length;
  if (videos && files.length > 1) return fail(s, 'Pick one video by itself, or only photos.');
  if (files.length > 12) return fail(s, 'Pick up to 12 photos at a time.');
  if (files.length > 1 && files.length <= 4) { s.view = 'ask'; return render(); }
  s.groups = files.map(f => [f]);
  run(s);
}

const top = () => { render(); requestAnimationFrame(() => { if ($('view')) $('view').scrollTop = 0; }); };

function step(s, name, mark, note) {
  s.states[name] = mark;
  if (note !== undefined) s.notes[name] = note;
  if (current(s) && s.view === 'work') paintSteps(s);
}

function fail(s, message) {
  if (!current(s)) return;
  const at = STEPS.find(([id]) => s.states[id] === 'now');
  if (at) { s.states[at[0]] = 'bad'; s.notes[at[0]] = ''; }
  s.view = 'failed'; s.message = message;
  top();
}

async function run(s, from = 0) {
  const turn = s.turn = (s.turn || 0) + 1;
  const live = () => current(s) && s.turn === turn;
  s.view = 'work'; s.message = ''; s.at = from;
  try {
    for (; s.at < s.groups.length; s.at++) {
      const files = s.groups[s.at], many = s.groups.length > 1;
      s.states = { photo:'now' }; s.notes = {}; s.started = Date.now();
      s.title = many ? 'Photo ' + (s.at + 1) + ' of ' + s.groups.length : 'Checking your photo';
      top();
      const frames = (await Promise.all(files.map(framesFromFile))).flat();
      if (!live()) return;
      const video = files[0].type.startsWith('video/');
      s.image = frames[0];
      step(s, 'photo', 'done', video ? '3 pictures from your video' : files.length > 1 ? files.length + ' photos of one item' : '');
      if ($('scanImage')) $('scanImage').src = s.image;
      step(s, 'label', 'now');
      const result = await identifyPhoto(frames.map(f => f.split(',')[1]), files.length > 1, hints(), live, data => {
        if (data.stage !== 'item' || s.states.item) return;
        step(s, 'label', 'done', data.codes?.length ? 'Barcode ' + data.codes.join(', ') : 'No barcode. Using the words and shape');
        step(s, 'item', 'now');
      });
      if (!live()) return;
      step(s, 'label', 'done'); step(s, 'item', 'now');
      let found = result.items || [];
      if (!found.length && result.barcodes?.length) found = await fromBarcode(result.barcodes[0]);
      if (!live()) return;
      const preview = await shrink(frames[0]);
      if (!live()) return;
      const code = found.length === 1 && result.barcodes?.length === 1 ? result.barcodes[0].code : '';
      if (result.choose) { for (const item of found) item.reader = /^(OpenAI|Claude) says/.exec(item.reader_note || '')?.[1] || ''; found = rank(found); }
      for (const item of found) s.items.push(makeItem(item, found.length === 1 || result.choose ? preview : item.thumbnail || preview, code, !result.choose));
      if (!many) s.choose = result.choose ? 'ai' : !result.items?.length && found.length ? 'barcode' : '';
    }
  } catch (error) {
    if (live()) fail(s, error.message || 'Could not read this photo. Try again.');
    return;
  }
  if (!s.items.length) return fail(s, 'Could not tell what this is. Try a closer photo of the label, or type the name on the Price screen.');
  if (s.items.length === 1) return openItem(s, s.items[0]);
  s.view = 'list';
  top();
}

async function fromBarcode({ code, names }) {
  let titles = (names || []).filter(Boolean);
  if (!titles.length) titles = (await barcodeListings(code).catch(() => [])).map(o => o.title);
  return [...new Set(titles)].slice(0, 6).map(name => ({ name:String(name), brand:'', model:'', evidence:'Found online for barcode ' + code + '.', reader_note:'Found online for barcode ' + code + '. Check that it matches.' }));
}

/* ---------- one item ---------- */

function fullName(item) {
  let name = String(item.name || '').trim();
  for (const part of [item.model, item.brand]) if (part && !tidy(name).includes(tidy(part))) name = part + ' ' + name;
  if (item.size && !tidy(name).includes(tidy(item.size))) name += ' ' + item.size;
  return name.trim().slice(0, 160);
}

function makeItem(item, image, code = '', learnt = true) {
  const text = k => String(item[k] || '');
  const clean = { brand:text('brand'), model:text('model'), size:text('size'), label_text:text('label_text'), evidence:text('evidence'), reader_note:text('reader_note'), confidence:text('confidence'), support:text('model_support') };
  clean.name = fullName(item);
  clean.reader = text('reader');
  const read = { ...clean }, known = learnt ? recall(clean, code) : null;
  if (known?.use) Object.assign(clean, known.use, { learned:known.why, size:'', label_text:'' });
  const type = recallType(clean);
  const none = /^(none|unknown|null|n\/a|no visible missing parts|none visible)\.?$/i;
  const missing = none.test(text('missing_parts')) ? '' : text('missing_parts');
  const tag = /^\d+(?:\.\d{1,2})?$/.test(text('tag_price')) ? text('tag_price') : '';
  return { item:clean, image, read, code, ask:known?.ask || null, type:typeFor(clean.name, type || text('category')), grade:GRADES.some(([g]) => g === item.condition) ? item.condition : 'good',
    complete:missing ? 'missing' : 'complete', units:1, fees:'0', asking:tag, tagRead:!!tag, price:'', typed:false,
    seen:[text('condition_evidence'), missing && 'Looks to be missing: ' + missing].filter(Boolean).join('. ').replace(/\.$/, ''),
    match:null, sold:{}, offers:[], asks:[], gun:null, busy:{}, missed:[], turn:0, fresh:false };
}

function typeFor(name, catId) {
  const known = CATALOG.some(c => c.id === catId) ? catId : '';
  return classify(name, known) || { catId:known, itemId:'', liq:'normal', name:'' };
}

const wanted = p => p.grade === 'new' ? 'New' : 'Used';
const gun = p => isFirearm({ catId:p.type.catId, name:p.item.name });
const blind = p => p.type.catId ? ebayBlindReason(p.type.catId, p.type.itemId, p.item.name) : '';

function openItem(s, p) {
  s.view = 'item'; s.p = p;
  if (!p.fresh) lookUp(s, p);
  top();
}

/* Every source runs on its own. What comes back first shows first. */
function lookUp(s, p) {
  const turn = ++p.turn, live = () => current(s) && p.turn === turn;
  p.fresh = true; p.missed = []; p.started = Date.now();
  p.match = null; p.sold = {}; p.offers = []; p.asks = []; p.gun = null; p.busy = {};
  const identity = () => ({ name:p.item.name, brand:p.item.brand, model:p.item.model, label_text:p.item.label_text, size:p.item.size, evidence:p.item.evidence.slice(0, 600),
    user_notes:p.item.typed ? 'The user typed these product details.' : '', user_correction:p.item.typed ? 'yes' : '',
    ...(p.match ? { selected_source:p.match.url, match_verification:'AI photo comparison: ' + p.match.reason } : {}) });
  const task = async (name, label, work) => {
    p.busy[name] = true;
    try { await work(); } catch { if (live()) p.missed.push(label); }
    if (!live()) return;
    p.busy[name] = false;
    paintItem(s, p);
  };
  const stores = async () => {
    /* A photo match makes the store search sharper, so it goes first unless the label already settled it. */
    if (p.image && !p.item.typed && p.item.support !== 'OCR corroborated') {
      const match = await matchPhoto(p.image, identity(), live).catch(() => null);
      if (!live()) return;
      if (match && !/\b(?:lot of|mixed lot|bundle|set of)\b/i.test(match.title || '')) { p.match = match; paintItem(s, p); }
    }
    const report = await researchPhoto(p.item.name.slice(0, 180), identity(), p.image, live);
    if (live() && report) p.offers = (report.offers || []).filter(o => +o.price > 0 && https(o.url));
  };
  if (p.item.name.length >= 3) task('stores', 'stores and Google', stores);
  if (gun(p)) task('sold', 'gun sales', async () => {
    const sel = selection(p), got = await fetchGunComps(gunLookupQuery(sel), trueGunValueKind(sel), sel.model);
    const price = Number(got?.suggested) || Number(got?.usedAvg) || 0;
    if (live() && price > 0) p.gun = { price, n:got.filterMatched >= 2 ? got.filterMatched : Number(got.soldCount) || 0, lo:got.filteredRange?.lo, hi:got.filteredRange?.hi, raw:got };
  });
  else {
    task('sold', 'eBay sales', () => sales(p, live));
    if (p.item.brand && !blind(p)) task('asks', 'eBay listings', async () => {
      const rows = await askingPrices(p.item.name.split(/\s+(?:with|including|includes)\s+/i)[0].slice(0, 80), identity(), live);
      if (live()) p.asks = rows.filter(o => o.kind === 'Asking' && +o.price > 0 && isEbay(o) && tidy(o.title).includes(tidy(p.item.brand)) && (!p.item.model || tidy(o.title).includes(tidy(p.item.model)))).slice(0, 12);
    });
  }
}

async function sales(p, live) {
  const want = wanted(p);
  if (p.sold[want] || blind(p)) return;
  const got = await soldPrices(p.item, p.grade === 'new' ? 'new' : 'good');
  if (live()) p.sold[want] = (got?.listings || []).map(r => ({ ...r, shop:'eBay', kind:'Sold', condition:want }));
}

const once = rows => [...new Map(rows.map(r => [String(r.url).split('?')[0], r])).values()];
const exact = o => o.variant_match === 'exact' && !['OutOfStock','Discontinued'].includes(o.availability);

/* Everything the screen shows, worked out from what has been found so far. */
function work(p) {
  const want = wanted(p), no = blind(p), isGun = gun(p);
  const ok = r => r.condition === want && !(no && isEbay(r));
  const own = ownSales(p.item);
  const sold = once([...own, ...(p.sold[want] || []), ...p.offers.filter(o => o.kind === 'Sold' && exact(o) && ['same_product','exact_model'].includes(o.match_level))]).filter(ok);
  const recent = usableSales(sold), enough = recent.length >= NEEDED;
  const stores = p.offers.filter(o => o.kind === 'Asking' && exact(o) && !isEbay(o));
  const asks = no ? [] : once([...p.asks, ...p.offers.filter(o => o.kind === 'Asking' && exact(o) && isEbay(o))]);
  const book = isGun ? null : bookRow(state.prices, p.item.brand, p.item.model);
  const asking = [...asks, ...stores.filter(o => ['same_product','exact_model'].includes(o.match_level))].filter(ok);
  let basis = null;
  if (p.typed) basis = { kind:'manual', price:+p.price };
  else if (p.gun) basis = { kind:'gun', price:p.gun.price, count:p.gun.n };
  else if (!enough && book?.sold && want === 'Used') basis = { kind:'book', sold:true, count:book.sales, price:book.price, date:book.date };
  else if (sold.length) basis = { kind:'sold', recent:enough, price:median(enough ? recent : sold), count:(enough ? recent : sold).length };
  else if (book && want === 'Used') basis = { kind:'book', sold:false, count:0, price:book.price, date:book.date };
  else if (asking.length) basis = { kind:'asking', price:median(asking), count:asking.length };
  /* Your own sales already carry what this shop gets, so only outside prices are corrected. */
  const learned = basis && basis.kind !== 'manual' && !own.length ? track(p.type.catId, state.rates) : null;
  if (basis) { basis.raw = basis.price; if (learned?.state === 'on') basis.price *= learned.factor; basis.price = Math.round(basis.price * 100) / 100; }
  const deal = basis?.price > 0 ? offer({ ...p.type, resale:basis.price, kind:basis.kind, grade:p.grade, complete:p.complete, fees:p.fees, units:p.units }, state.rates) : null;
  const proof = basis?.kind === 'gun' ? basis.count >= NEEDED ? { ok:true, why:'Based on ' + basis.count + ' gun sales.' } : { ok:false, why:'Only ' + count(basis.count, 'sale') + ' found for this gun. Check it yourself first.' } : evidence(basis);
  const answer = decide(p.asking, deal, proof);
  return { own, learned, want, no, isGun, sold, stores, asks, book, basis, deal, proof, answer, all:[...sold, ...asks, ...stores] };
}

const busy = p => Object.values(p.busy).some(Boolean);

function foundHTML(p, w) {
  const mine = w.own.length ? [['You sold it for', spread(w.own), count(w.own.length, 'time'), false]] : [];
  const rows = mine, add = (label, list, note, waiting) => rows.push([label, list.length ? spread(list) : '', list.length ? note : '', !list.length && waiting]);
  if (w.isGun) {
    const g = p.gun;
    rows.push(['Gun sales', g ? g.lo && g.hi ? short(g.lo) + ' to ' + short(g.hi) : short(g.price) : '', g ? count(g.n, 'sale') : '', !g && p.busy.sold]);
  } else add(w.own.length ? 'Others sold for' : 'Sold for', w.sold.filter(r => !r.own), count(w.sold.filter(r => !r.own).length, 'sale'), p.busy.sold || p.busy.stores);
  if (w.book) rows.push(['Your price list', money(w.book.price), 'Checked ' + w.book.date, false]);
  if (!w.no) for (const c of ['Used','New']) {
    const list = w.asks.filter(o => o.condition === c);
    if (list.length || c === w.want) add('eBay asking, ' + c.toLowerCase(), list, count(list.length, 'listing'), p.busy.asks || p.busy.stores);
  }
  const fresh = w.stores.filter(o => o.condition === 'New');
  add('New in stores', fresh, count(new Set(fresh.map(o => o.shop)).size, 'store'), p.busy.stores);
  return rows.map(([label, value, note, waiting]) => `<div><dt>${esc(label)}</dt><dd>${waiting ? '<span class="waiting">Looking…</span>'
    : `<strong${value ? '' : ' class="none"'}>${esc(value || 'None found')}</strong>${note ? `<small>${esc(note)}</small>` : ''}`}</dd></div>`).join('');
}

const from = b => ({ manual:'From the price you typed', gun:'From ' + count(b.count, 'gun sale'), sold:'From ' + count(b.count, 'sale'), book:'From your price list', asking:'Estimate from asking prices. Check what one sold for.' })[b.kind];

function payHTML(p, w) {
  const d = w.deal, waiting = busy(p);
  const why = d ? from(w.basis) : waiting && !w.basis ? 'Checking prices first' : w.basis && !p.type.catId ? 'Pick the item type below' : 'No price yet. Type what it sells for below.';
  return `<span>Pay up to${p.units > 1 ? ' for all ' + p.units : ''}</span><strong id="photoCap">${d ? d.buy > 0 ? money(d.buy) : 'Pass' : waiting && !w.basis ? '…' : '—'}</strong><small>${esc(why)}</small>`;
}

function numbersHTML(p, w) {
  const d = w.deal; if (!d) return '';
  const paid = p.asking !== '' && +p.asking >= 0 ? +p.asking : d.buy;
  const profit = d.net - paid;
  return `<div class="photoNumbers"><div><span>Sells for</span><b id="photoSale">${money(d.revenue)}</b></div>
    <div><span>${p.asking !== '' ? 'Profit at their price' : 'Profit if you pay that'}</span><b id="photoProfit">${profit < 0 ? '-' + money(-profit) : money(profit)}</b></div>
    <div><span>Pawn loan</span><b id="photoLoan">${d.loan > 0 ? money(d.loan) : 'None'}</b></div></div>
    <p class="hint">Your rule for ${esc(d.label)}: ${esc(d.why)}.${d.blind ? ' ' + esc(d.blind) : ''}${w.learned?.state === 'on' ? ` Selling price ${w.learned.factor < 1 ? 'lowered' : 'raised'} ${Math.abs(Math.round((w.learned.factor - 1) * 100))}% because of what your last ${w.learned.n} sales in this type really brought.` : ''}</p>`;
}

function listingsHTML(w) {
  if (!w.all.length) return '';
  return `<h3>Where these prices came from</h3><p class="hint">Asking prices are not sales. Most things sell for less.</p>
    <ul class="photoSources">${w.all.slice(0, 16).map(o => `<li><a ${o.own ? '' : `href="${esc(https(o.url))}" target="_blank" rel="noopener noreferrer"`}><strong>${esc(short(+o.price))}</strong><span>${esc(o.title || o.shop || 'Listing')}<small>${esc([o.own ? 'Your sale' : o.shop || (isEbay(o) ? 'eBay' : ''), o.condition, o.kind === 'Sold' ? 'Sold' : 'Asking', o.date || o.sold_date].filter(Boolean).join(' · '))}</small></span></a></li>`).join('')}</ul>`;
}

const noteFor = p => p.item.learned && !p.item.typed ? p.item.learned + ' It first read as ' + p.read.name + '.' : p.item.typed ? 'Using the details you typed.' : p.item.reader_note || ({ high:'Confident about this.', medium:'Fairly sure. Check the name.' }[p.item.confidence] || 'Not sure. Check the name.');

function statusHTML(p) {
  if (busy(p)) return `<span class="spin" aria-hidden="true"></span><span>Checking prices · <span id="scanTime"></span></span>`;
  return p.missed.length ? `<span>Could not reach ${esc(p.missed.join(' or '))}.</span>` : '';
}

function itemHTML(s) {
  const p = s.p, w = work(p), draft = p.draft || p.item;
  return `<div class="photoDesk photoResult">
    <div class="photoTop">${s.items.length > 1 ? `<button type="button" class="btn ghost" id="photoList">${s.choose === 'ai' ? 'Pick the other answer' : 'Back to your ' + s.items.length + ' items'}</button>` : ''}<button type="button" class="btn ghost" id="photoBack">Done</button><label class="btn ghost photoUpload">New photo<input class="photoPick" type="file" accept="image/*" capture="environment" hidden></label></div>
    <div class="photoLeft">
      <div class="photoItem">${p.image ? `<figure><img src="${esc(p.image)}" alt="Your photo"><figcaption>Your photo</figcaption></figure>` : ''}<figure id="photoMatch" ${p.match ? '' : 'hidden'}></figure>
        <div><h2 class="photoName">${esc(p.item.name)}</h2><p id="photoNote">${esc(noteFor(p))}</p></div></div>
      ${p.ask ? `<div class="askFix"><span>Last time you changed this to <b>${esc(p.ask.name)}</b>.</span><button type="button" class="btn ghost" id="useFix">Use that</button></div>` : ''}
      <div class="photoStatus" id="photoStatus" role="status">${statusHTML(p)}</div>
      <div class="dealBoard">
        <section class="found"><h3>Prices found</h3><dl id="photoFound">${foundHTML(p, w)}</dl></section>
        <div class="yours"><label class="askBox">They’re asking ($)<input id="photoAsk" type="number" inputmode="decimal" min="0" step=".01" value="${esc(p.asking)}" placeholder="0.00"><small id="photoTag" ${p.tagRead ? '' : 'hidden'}>Read from the tag. Check it.</small></label>
          <div class="photoDecision" id="photoPay">${payHTML(p, w)}</div></div>
      </div>
      <p class="photoVerdict ${esc(w.answer.tone)}" id="photoVerdict" aria-live="polite">${verdictHTML(w)}</p>
      <div id="photoNumbers">${numbersHTML(p, w)}</div>
      <div class="photoSave"><button type="button" class="btn primary" id="photoLog">Record purchase</button><button type="button" class="btn ghost" id="photoPawn">Write a pawn loan</button><button type="button" class="btn ghost" id="photoKeep">${p.kept ? 'Saved ✓' : 'Save for later'}</button></div>
      <p class="hint" id="photoSaveMsg" role="status"></p>
    </div>
    <div class="photoRight">
      <div class="photoFacts">
        <label class="lbl wide">Item type<select id="photoCategory" class="num"><option value="">Pick one</option>${options(CATALOG.map(c => [c.id, c.label]), p.type.catId)}</select></label>
        <label class="lbl">Condition<select id="photoCond" class="num">${options(GRADES, p.grade)}</select></label>
        <label class="lbl">What’s with it<select id="photoComplete" class="num">${options(DONE, p.complete)}</select></label>
        <label class="lbl wide">What it sells for ($ each)<input id="photoSell" class="num" type="number" inputmode="decimal" min="0" step=".01" value="${esc(p.typed ? p.price : w.basis?.price ?? '')}" placeholder="Type it if you know"></label>
        <label class="lbl">How many<input id="photoUnits" class="num" type="number" inputmode="numeric" min="1" step="1" value="${esc(p.units)}"></label>
        <label class="lbl">Selling costs ($)<input id="photoFees" class="num" type="number" inputmode="decimal" min="0" step=".01" value="${esc(p.fees)}"></label>
      </div>
      <p class="hint">${p.seen ? 'From the photos: ' + esc(p.seen) + '. ' : ''}Photos can’t show whether it works, so test it.</p>
      <details class="math" id="photoDetails" ${p.details ? 'open' : ''}><summary>Fix the name or search again</summary>
        <div class="photoEdit"><label class="lbl">Item name<input id="photoName" class="num" value="${esc(draft.name)}"></label><label class="lbl">Brand<input id="photoBrand" class="num" value="${esc(draft.brand)}"></label><label class="lbl">Model<input id="photoModel" class="num" value="${esc(draft.model)}"></label><button type="button" class="btn primary" id="photoResearchAgain">Check prices again</button></div>
        ${p.item.evidence ? `<p class="hint">Why it was named this: ${esc(p.item.evidence)}</p>` : ''}</details>
      <div id="photoListings">${listingsHTML(w)}</div>
    </div>
  </div>`;
}

const verdictHTML = w => w.answer.word ? `<strong>${esc(w.answer.word)}</strong><span>${esc(w.answer.line)}</span>` : '';

/* Fill in new numbers without touching the boxes someone may be typing in. */
function paintItem(s, p) {
  if (!current(s) || s.view !== 'item' || s.p !== p || state.tab !== 'price' || !$('photoFound')) return;
  const w = work(p);
  $('photoFound').innerHTML = foundHTML(p, w);
  $('photoPay').innerHTML = payHTML(p, w);
  $('photoVerdict').className = 'photoVerdict ' + w.answer.tone;
  $('photoVerdict').innerHTML = verdictHTML(w);
  $('photoNumbers').innerHTML = numbersHTML(p, w);
  $('photoListings').innerHTML = listingsHTML(w);
  $('photoStatus').innerHTML = statusHTML(p);
  $('photoNote').textContent = noteFor(p);
  $('photoTag').hidden = !p.tagRead;
  if (!p.typed && document.activeElement !== $('photoSell')) $('photoSell').value = w.basis?.price ?? '';
  if ($('photoCategory').value !== p.type.catId) $('photoCategory').value = p.type.catId;
  const m = $('photoMatch'), thumb = p.match && https(p.match.thumbnail);
  m.hidden = !thumb;
  if (thumb && !m.firstChild) m.innerHTML = `<img src="${esc(thumb)}" alt="Online match"><figcaption>${https(p.match.url) ? `<a href="${esc(https(p.match.url))}" target="_blank" rel="noopener noreferrer">Online match</a>` : 'Online match'}</figcaption>`;
  tick();
}

/* ---------- the other screens ---------- */

function paintSteps(s) {
  if (!$('scanSteps')) return;
  $('scanSteps').innerHTML = STEPS.map(([id, label]) => {
    const mark = s.states[id] || '', note = s.notes[id] || ({ now:'Working on it now', done:'Done', bad:'Stopped here' }[mark] || '');
    return `<li class="${mark}" data-step="${id}"><i aria-hidden="true">${mark === 'done' ? '✓' : mark === 'bad' ? '!' : ''}</i><div><b>${esc(label)}</b>${note ? `<span>${esc(note)}</span>` : ''}</div></li>`;
  }).join('');
}

function workHTML(s) {
  const bad = s.view === 'failed';
  return `<div class="photoDesk"><section class="scanCard${bad ? ' bad' : ''}">
    <div class="scanPhoto">${s.image ? `<img id="scanImage" src="${esc(s.image)}" alt="The photo you picked">` : '<img id="scanImage" alt="">'}${bad ? '' : '<b aria-hidden="true"></b>'}</div>
    <h2>${esc(bad ? 'That didn’t work' : s.title)}</h2><p role="status">${bad ? esc(s.message) : '<span id="scanTime"></span> · Usually about a minute'}</p>
    ${bad ? '' : '<ol id="scanSteps"></ol>'}
    <div class="scanButtons">${bad ? `${s.groups.length ? '<button type="button" class="btn" id="scanAgain">Try again</button>' : ''}<button type="button" class="btn ghost" id="photoBack">Start over</button>` : '<button type="button" class="btn ghost" id="photoBack">Stop</button>'}</div>
  </section></div>`;
}

function askHTML(s) {
  return `<div class="photoDesk"><section class="scanCard"><div class="scanPhoto"><img src="${esc(s.image)}" alt="The first photo you picked"></div>
    <h2>Are these ${s.files.length} photos all the same item?</h2><p>Front, label and damage shots of one item work best together.</p>
    <div class="scanButtons"><button type="button" class="btn" id="askSame">Yes, one item</button><button type="button" class="btn ghost" id="askDifferent">No, different items</button></div></section></div>`;
}

function listHTML(s) {
  const say = s.choose === 'ai' ? 'The two AIs disagree. Tap the one that matches what you’re holding.' : s.choose === 'barcode' ? 'The barcode matches these. Tap the right one.' : 'Found ' + s.items.length + ' items. Tap one to get its price.';
  return `<div class="photoDesk"><div class="photoTop"><button type="button" class="btn ghost" id="photoBack">Done</button></div><p class="listSay" role="status">${esc(say)}</p>
    <div class="photoChoices">${s.items.map((p, i) => `<button type="button" data-photo-choice="${i}"><img src="${esc(p.image)}" alt=""><span><b>${esc(p.item.name)}</b><small>${esc(noteFor(p))}</small>${p.fresh && !busy(p) && work(p).deal?.buy > 0 ? `<small>Pay up to ${money(work(p).deal.buy)}</small>` : ''}</span></button>`).join('')}</div></div>`;
}

export function photoHTML() {
  const s = scan();
  return s.view === 'item' ? itemHTML(s) : s.view === 'list' ? listHTML(s) : s.view === 'ask' ? askHTML(s) : workHTML(s);
}

let clock = 0;
function tick() {
  const s = scan(), at = $('scanTime');
  if (!s || !at) { clearInterval(clock); clock = 0; return; }
  const n = Math.max(0, Math.round((Date.now() - (s.view === 'item' ? s.p.started : s.started)) / 1000));
  at.textContent = count(n, 'second');
  if (!clock) clock = setInterval(tick, 1000);
}

function closePhoto(paint = true) {
  const s = scan();
  if (s) { s.turn = (s.turn || 0) + 1; for (const p of s.items || []) p.turn++; if (s.url) URL.revokeObjectURL(s.url); }
  state.photo = null; state.sel = null; state.live = null; state.q = '';
  if (paint) top();
}

/* ---------- saving ---------- */

function selection(p, resale = 0) {
  const c = p.type.catId;
  return { kind:'manual', id:'photo', name:p.item.name, catId:c, catLabel:c ? catById(c).label : '', itemId:p.type.itemId || '', ref:'', lo:0, hi:0, value:0, liq:p.type.liq || 'normal', date:'', url:'', note:'', live:false, liveMid:0, n:0,
    cond:p.grade === 'new' ? 'like' : p.grade, complete:p.complete, customResale:resale, model:p.item.model };
}

function record(p) {
  const w = work(p), paid = Number(p.asking);
  const say = text => { $('photoSaveMsg').textContent = text; };
  if (!w.deal) return say(p.type.catId ? 'Type what it sells for first.' : 'Pick the item type first.');
  if (p.asking === '' || !(paid >= 0)) { say('Type what you paid in “They’re asking” first.'); return $('photoAsk').focus(); }
  const c = catById(p.type.catId);
  if (!persist(() => addDeal({ catId:c.id, catLabel:c.label, itemId:p.type.itemId || '', itemName:p.item.name + (p.units > 1 ? ' (' + p.units + ')' : ''), model:p.item.model, cond:p.grade, complete:p.complete,
    resale:Math.round(w.deal.revenue), rawResale:Math.round(w.deal.revenue * w.basis.raw / w.basis.price), suggested:w.deal.buy, loan:paid, dealKind:'buy', expenses:Number(p.fees) || 0, source:'Photo. ' + from(w.basis), charge:0, pawnPct:0, ticket:'', status:'open' }))) return;
  kept(p);
  closePhoto(false); setTab('log');
}

/* Keeping the name it read is a vote that it read it right. Counted once. */
function kept(p) {
  const s = scan();
  if (s?.choose === 'ai' && s.picked === p && !p.voted && !p.item.typed) try { learnPick({ ...p.read, reader:p.read.reader }, s.items.filter(o => o !== p).map(o => o.read)); } catch {}
  if (p.voted || p.saved || p.item.typed || p.item.learned) return;
  p.voted = true; try { learnKept(p.read); } catch {}
}

async function keep(p) {
  const w = work(p);
  const thumb = p.image ? await shrink(p.image, 200, 40000).catch(() => '') : '';
  const row = { product:p.item.name, time:Date.now(), cost:p.asking, fees:p.fees, rows:w.all.slice(0, 16).map(o => ({ title:String(o.title || '').slice(0, 140), shop:o.shop || '', price:+o.price, condition:o.condition, kind:o.kind, url:o.url, date:o.date || o.sold_date || '', match_level:o.match_level || 'same_product' })),
    buy:w.deal?.buy || 0, scan:{ item:{ ...p.item, evidence:p.item.evidence.slice(0, 300) }, type:p.type, grade:p.grade, complete:p.complete, units:p.units, price:p.typed ? p.price : '', seen:p.seen, image:thumb, gun:p.gun && { ...p.gun, raw:undefined } } };
  if (!persist(() => importPhotoHistory({ version:1, items:[row] }))) return;
  kept(p); p.kept = true;
  if ($('photoKeep')) { $('photoKeep').textContent = 'Saved ✓'; $('photoSaveMsg').textContent = 'Find it in the Deal Log under Saved items.'; }
}

export function savedHTML() {
  let rows = []; try { rows = loadPhotoHistory(); } catch {}
  return `<details class="math" id="photoHistory" ${state.photoHistoryOpen ? 'open' : ''}><summary>Saved items (${rows.length})</summary>
    <p class="hint">Items you looked up but have not bought.</p>
    ${rows.map((r, i) => `<div class="savedRow"><button type="button" class="savedPhoto" data-saved-photo="${i}">${r.scan?.image ? `<img src="${esc(r.scan.image)}" alt="">` : ''}<span><b>${esc(r.product)}</b><small>${esc(new Date(Number(r.time)).toLocaleDateString())}${r.cost !== '' && r.cost != null ? ' · They asked $' + esc(r.cost) : ''}${r.buy > 0 ? ' · Pay up to ' + money(r.buy) : ''}</small></span></button><button type="button" class="btn ghost tiny" data-drop-photo="${i}" aria-label="Delete ${esc(r.product)}">Delete</button></div>`).join('')}
    <label class="btn ghost photoUpload">Bring in a Scout file<input id="importPhotoHistory" type="file" accept="application/json,.json" hidden></label>
    <p role="status">${esc(state.photoImportMsg || '')}</p></details>`;
}

function openSaved(row) {
  closePhoto(false);
  const p = makeItem({ name:row.product }, '');
  adoptSaved(p, row, typeFor);
  state.photo = { active:true, view:'item', items:[p], groups:[], files:[], states:{}, notes:{}, p };
  state.mode = 'buy';
  setTab('price'); top();
}

/* ---------- taps and typing ---------- */

export function wirePhoto() {
  document.querySelectorAll('.photoPick').forEach(el => el.onchange = e => startPhotos(Array.from(e.target.files || [])));
  if ($('photoHistory')) $('photoHistory').ontoggle = e => { state.photoHistoryOpen = e.target.open; };
  if ($('importPhotoHistory')) $('importPhotoHistory').onchange = async e => {
    const file = e.target.files?.[0]; if (!file) return;
    try { if (file.size > 5000000) throw Error(); state.photoImportMsg = count(importPhotoHistory(JSON.parse(await file.text())), 'item') + ' brought in.'; }
    catch { state.photoImportMsg = 'Could not read that file. Nothing was changed.'; }
    render();
  };
  document.querySelectorAll('[data-saved-photo]').forEach(b => b.onclick = () => { const row = loadPhotoHistory()[+b.dataset.savedPhoto]; if (row) openSaved(row); });
  document.querySelectorAll('[data-drop-photo]').forEach(b => b.onclick = () => { if (b.dataset.sure) { persist(() => removePhotoHistory(+b.dataset.dropPhoto)); render(); } else { b.dataset.sure = 1; b.textContent = 'Tap to confirm'; } });
  const s = scan(); if (!s?.active || state.tab !== 'price') return;
  const on = (id, event, work) => { if ($(id)) $(id)['on' + event] = work; };
  on('photoBack', 'click', () => closePhoto());
  on('scanAgain', 'click', () => run(s, s.at || 0));
  on('askSame', 'click', () => { s.groups = [s.files]; run(s); });
  on('askDifferent', 'click', () => { s.groups = s.files.map(f => [f]); run(s); });
  on('photoList', 'click', () => { s.view = 'list'; top(); });
  document.querySelectorAll('[data-photo-choice]').forEach(b => b.onclick = () => {
    const p = s.items[+b.dataset.photoChoice];
    if (s.choose === 'ai') s.picked = p;
    openItem(s, p);
  });
  if (s.view === 'work') paintSteps(s);
  tick();
  if (s.view !== 'item') return;
  const p = s.p, paint = () => paintItem(s, p), live = () => current(s);
  paint();
  on('photoDetails', 'toggle', e => { p.details = e.target.open; });
  on('photoAsk', 'input', e => { p.asking = e.target.value; p.tagRead = false; paint(); });
  on('photoAsk', 'keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  on('photoSell', 'input', e => { p.price = e.target.value; p.typed = +p.price > 0; paint(); });
  on('photoFees', 'input', e => { p.fees = +e.target.value >= 0 ? e.target.value : '0'; paint(); });
  on('photoUnits', 'input', e => { p.units = Math.max(1, Math.floor(+e.target.value) || 1); paint(); });
  for (const [id, key] of [['photoName','name'],['photoBrand','brand'],['photoModel','model']]) on(id, 'input', e => { p.draft = p.draft || { ...p.item }; p.draft[key] = e.target.value; });
  on('photoCategory', 'change', e => {
    const was = gun(p), no = blind(p);
    p.type = typeFor(p.item.name, e.target.value);
    if (e.target.value) try { learnType(p.item, e.target.value); } catch {}
    /* A gun and a drill are priced in different places, so switching looks again. */
    if (was !== gun(p) || !!no !== !!blind(p)) lookUp(s, p);
    paint();
  });
  on('photoCond', 'change', async e => {
    p.grade = e.target.value;
    if (!p.saved && !gun(p) && !p.sold[wanted(p)]) { p.busy.sold = true; paint(); await sales(p, live).catch(() => {}); p.busy.sold = false; }
    paint();
  });
  on('photoComplete', 'change', e => { p.complete = e.target.value; paint(); });
  on('photoResearchAgain', 'click', () => {
    const d = p.draft || p.item, name = d.name.trim().slice(0, 160);
    if (name.length < 3) return;
    if (p.draft) { p.item = { ...p.item, name, brand:d.brand.trim().slice(0, 80), model:d.model.trim().slice(0, 100), label_text:'', size:'', typed:true }; try { learnName(p.read, p.item, p.code); } catch {} p.ask = null; p.type = typeFor(name, p.type.catId); }
    p.draft = null; p.details = false; p.saved = false; p.kept = false;
    lookUp(s, p); top();
  });
  on('useFix', 'click', () => { p.draft = { ...p.item, ...p.ask }; $('photoResearchAgain').click(); });
  on('photoLog', 'click', () => record(p));
  on('photoKeep', 'click', () => keep(p));
  on('photoPawn', 'click', () => {
    const w = work(p);
    if (!w.deal || w.deal.buy <= 0) { $('photoSaveMsg').textContent = p.type.catId ? 'Type what it sells for first.' : 'Pick the item type first.'; return; }
    kept(p);
    const sel = selection(p, Math.round(w.deal.net / p.units * 100) / 100);
    closePhoto(false);
    state.sel = sel; state.q = sel.name; state.mode = 'loan';
    top();
  });
}
