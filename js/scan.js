/* Price one item, however it arrived: a photo, a barcode, a typed name or a pick from the price list.
   One screen for all of them, so buying and pawning read the same rates and the same evidence.
   find.js draws the first screen and starts items here. ui.js hands in the shared state and helpers
   once, so this file never imports the screens back. */
import { CATALOG, CATALOG_AT_GOOD, LIQ_ADJ, catById, itemById, ebayBlindReason, isFirearm } from './catalog.js';
import { money, midOf, freshness, fmtShortDay, pawnCharge, pawnLadder } from './pricing.js';
import { retailCheck, offer, decide, decideLoan, evidence, classify, bookRow, usableSales, NEEDED } from './deal.js';
import { median, tidy, isEbay, adoptSaved, productLines, pickLine, titleParts, sensible } from './scanlib.js';
import { framesFromFile, shrink, soldPrices, namedSales } from './photo.js';
import { identifyPhoto, matchPhoto, askingPrices, barcodeListings, researchPhoto, fetchGunComps } from './api.js';
import { trueGunValueKind, gunLookupQuery, trueGunValueUrl, gunBrokerUrl, gunWatcherUrl, brandIn } from './search.js';
import { model as modelCode } from './market.js';
import { homeHTML, wireHome } from './find.js';
import { itemKey, learnName, learnKept, learnType, learnPick, recall, recallType, hints, rank, ownSales, track } from './learn.js';
import { addDeal, loadRates, saveRates, loadPhotoHistory, importPhotoHistory, removePhotoHistory } from './storage.js';

let state, render, setTab, persist, esc;
const $ = id => document.getElementById(id);
export function setupScan(tools) { ({ state, render, setTab, persist, esc } = tools); }

const STEPS = [['photo','Photo loaded'],['label','Reading the label and barcode'],['item','Working out what it is']];
const GRADES = [['new','New, sealed'],['like','Like new'],['good','Good'],['fair','Fair'],['rough','Rough / parts']];
const DONE = [['complete','Everything'],['missing','Missing parts'],['untested','Not tested']];
const short = n => n % 1 ? '$' + n.toLocaleString('en-US', { minimumFractionDigits:2, maximumFractionDigits:2 }) : '$' + n.toLocaleString('en-US');
const spread = rows => { const p = rows.map(r => +r.price), lo = Math.min(...p), hi = Math.max(...p); return lo === hi ? short(lo) : short(lo) + ' to ' + short(hi); };
const count = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);
const https = url => { try { const u = new URL(url); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };
const options = (rows, picked) => rows.map(([v, t]) => `<option value="${esc(v)}"${v === picked ? ' selected' : ''}>${esc(t)}</option>`).join('');

/* ---------- starting a scan ---------- */

export const camera = (label, cls = 'primary') => `<label class="btn ${cls} photoUpload">${label}<input class="photoPick" type="file" accept="image/*" capture="environment" hidden></label>`;

const scan = () => state.photo;
const current = s => state.photo === s;

export function startPhotos(files) {
  if (!files.length) return;
  closePhoto(false);
  const s = state.photo = { active:true, view:'work', files, groups:[], items:[], states:{photo:'now'}, notes:{}, title:'Opening your photo', started:Date.now(), image:'', message:'' };
  if (state.tab !== 'price') setTab('price');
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
      let online = false;
      /* Nobody could name it, so look for the same picture online before giving up. */
      if (!found.length) {
        step(s, 'item', 'now', 'Looking for the same thing online');
        found = fromPhotos((await matchPhoto(preview, {}, live).catch(() => ({})))?.titles);
        online = found.length > 0;
      }
      if (!live()) return;
      if (!found.length && result.note) s.note = result.note;
      const code = found.length === 1 && result.barcodes?.length === 1 ? result.barcodes[0].code : '';
      if (result.choose) { for (const item of found) item.reader = /^(OpenAI|Claude) says/.exec(item.reader_note || '')?.[1] || ''; found = rank(found); }
      for (const item of found) s.items.push(makeItem(item, found.length === 1 || result.choose ? preview : item.thumbnail || preview, code, !result.choose));
      if (!many) s.choose = online ? 'online' : result.choose ? 'ai' : !result.items?.length && found.length ? 'barcode' : '';
    }
  } catch (error) {
    if (live()) fail(s, error.message || 'Could not read this photo. Try again.');
    return;
  }
  if (!s.items.length) return fail(s, 'Could not tell what this is. ' + (s.note ? s.note + ' ' : '') + 'Try a closer photo of the label, or type the name instead.');
  if (s.items.length === 1 && s.choose !== 'online') return openItem(s, s.items[0]);
  s.view = 'list';
  top();
}

function fromPhotos(titles) {
  const names = (titles || []).map(t => String(t).split(/\s[|–—-]\s/)[0].trim()).filter(t => t.length >= 6);
  return [...new Map(names.map(n => [tidy(n), n])).values()].slice(0, 5).map(name => ({ name, brand:'', model:'', evidence:'A picture online looks like your photo.', reader_note:'A picture online looks like your photo.' }));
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
  const clean = { brand:text('brand'), model:text('model'), size:text('size'), label_text:text('label_text'), evidence:text('evidence'), reader_note:text('reader_note'), confidence:text('confidence'), support:text('model_support'), looks:/^(null|none|unknown)$/i.test(text('looks_like')) ? '' : text('looks_like') };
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
    /* Which lookups run by themselves. A photo or a typed name runs them all. A pick from the price list
       starts from the saved price, and the store search waits for a tap because each one is paid for. */
    plan:{ live:true, stores:true }, pick:null, variant:'', actual:'', ticket:'',
    seen:[text('condition_evidence'), missing && 'Looks to be missing: ' + missing].filter(Boolean).join('. ').replace(/\.$/, ''),
    lines:[], hold:false, match:null, sold:{}, offers:[], asks:[], gun:null, busy:{}, missed:[], turn:0, fresh:false };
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

/* ---------- items that did not come from a photo ---------- */

function begin(p) {
  closePhoto(false);
  state.photo = { active:true, view:'item', items:[p], groups:[], files:[], states:{}, notes:{} };
  if (state.tab !== 'price') setTab('price');
  openItem(state.photo, p);
}
const made = (name, model = '') => { const brand = brandIn(name); const p = makeItem({ name, brand, model }, '', '', false); p.item.typed = true; return p; };

export function lookUpName(name) { const p = made(name); p.item.line = ''; begin(p); }

/* A row from the price list, or one of the general kinds of item. */
export function pickRow(row) {
  const p = made(row.name);
  p.pick = { kind:row.kind, id:row.id, name:row.name, lo:row.lo || 0, hi:row.hi || 0, value:row.value || 0, date:row.date || '', note:row.note || '', url:row.url || '', conf:row.conf || '', n:row.n || 0 };
  p.type = { catId:row.catId, itemId:row.itemId || '', liq:row.liq || 'normal', name:row.name };
  p.item.picked = true;
  const saved = row.kind === 'model' && freshness(p.pick).id === 'fresh';
  p.plan = { live:!saved, stores:false };
  begin(p);
}

/* A gun or optic that is not on the list: the maker and model off the item itself. */
export function unlisted(maker, model, itemId) {
  const p = made(maker + ' ' + model, model);
  p.item.brand = maker;
  p.type = { catId:itemId === 'h1' ? 'hunt' : 'guns', itemId, liq:itemById(itemId)?.item.liq || 'normal', name:'' };
  if (itemId !== 'h1') p.item.model = '';
  p.plan = { live:true, stores:itemId === 'h1' };
  begin(p);
}

/* A brand with no model could be any of its products. Work out which before pricing anything. */
function lookUp(s, p) {
  const turn = ++p.turn, live = () => current(s) && p.turn === turn;
  p.fresh = true; p.started = Date.now(); p.missed = []; p.busy = {};
  p.match = null; p.matched = false; p.lines = []; p.hold = false; p.sold = {}; p.offers = []; p.asks = []; p.gun = null;
  if (p.item.model || p.item.typed || !p.item.brand || gun(p) || blind(p)) return prices(s, p);
  p.busy.which = true;
  (async () => {
    const plainName = p.item.name.split(/\s+(?:with|including|includes)\s+/i)[0].slice(0, 80);
    const [found, broad] = await Promise.all([
      p.image ? matchPhoto(p.image, identityOf(p), live).catch(() => ({})) : {},
      askingPrices(plainName, identityOf(p), live).catch(() => [])]);
    if (!live()) return;
    p.matched = true; p.match = found?.match || null;
    p.broad = broad.filter(o => +o.price > 0);
    p.lines = productLines([...p.broad, ...(found?.titles || []).map(title => ({ title }))], p.item);
    const pick = pickLine(p.lines, p.item.looks, p.match?.title);
    p.guess = pick.guess || '';
    if (pick.label) setLine(p, pick.label, pick.why);
    else if (p.lines.filter(l => l.rows.length > 1).length > 1 || p.guess) p.hold = true;
    p.busy.which = false;
    if (p.hold) return paintItem(s, p);
    prices(s, p);
    paintItem(s, p);
  })();
}

function setLine(p, label, why) {
  p.base = p.base || { ...p.item };
  const b = p.base, at = b.name.toLowerCase().indexOf(b.brand.toLowerCase());
  const name = at < 0 ? b.brand + ' ' + label + ' ' + b.name : b.name.slice(0, at + b.brand.length) + ' ' + label + b.name.slice(at + b.brand.length);
  p.item = { ...b, name:name.slice(0, 160), model:label, line:why };
  p.hold = false;
}

const identityOf = p => ({ name:p.item.name, brand:p.item.brand, model:p.item.model, label_text:p.item.label_text, size:p.item.size, evidence:p.item.evidence.slice(0, 600),
  user_notes:p.item.typed ? 'The user typed these product details.' : '', user_correction:p.item.typed ? 'yes' : '',
  ...(p.match ? { selected_source:p.match.url, match_verification:'AI photo comparison: ' + p.match.reason } : {}) });

/* Every source runs on its own. What comes back first shows first. `only` adds one kind and keeps the rest. */
function prices(s, p, only = '') {
  const turn = ++p.turn, live = () => current(s) && p.turn === turn;
  p.missed = []; p.busy = {}; p.started = Date.now();
  if (!only) { p.sold = {}; p.offers = []; p.asks = []; p.gun = null; }
  const identity = () => identityOf(p);
  const task = async (name, label, work) => {
    p.busy[name] = true;
    try { await work(); } catch { if (live()) p.missed.push(label); }
    if (!live()) return;
    p.busy[name] = false;
    paintItem(s, p);
  };
  const stores = async () => {
    /* A photo match makes the store search sharper, so it goes first unless the label already settled it. */
    if (!p.matched && p.image && !p.item.typed && p.item.support !== 'OCR corroborated') {
      const match = (await matchPhoto(p.image, identity(), live).catch(() => ({})))?.match;
      p.matched = true;
      if (!live()) return;
      if (match && !/\b(?:lot of|mixed lot|bundle|set of)\b/i.test(match.title || '')) { p.match = match; paintItem(s, p); }
    }
    const report = await researchPhoto(p.item.name.slice(0, 180), identity(), p.image, live);
    if (live() && report) p.offers = (report.offers || []).filter(o => +o.price > 0 && https(o.url) && (!p.item.line || tidy(o.title + o.url).includes(tidy(p.item.model))));
  };
  if (p.plan.stores && only !== 'live' && p.item.name.length >= 3) task('stores', 'stores and Google', stores);
  if (!p.plan.live || only === 'stores') return;
  if (gun(p)) task('sold', 'gun sales', async () => {
    const sel = selection(p), got = await fetchGunComps(gunLookupQuery(sel), trueGunValueKind(sel), sel.model);
    const price = Number(got?.suggested) || Number(got?.usedAvg) || 0;
    if (live() && price > 0) p.gun = { price, n:got.filterMatched >= 2 ? got.filterMatched : Number(got.soldCount) || 0, lo:got.filteredRange?.lo, hi:got.filteredRange?.hi, raw:got };
  });
  else {
    task('sold', 'eBay sales', () => sales(p, live));
    if ((p.item.brand || p.item.typed) && !blind(p)) task('asks', 'eBay listings', async () => {
      const mine = (p.broad || []).filter(o => p.item.model && tidy(o.title).includes(tidy(p.item.model)));
      const rows = mine.length >= 4 ? mine : await askingPrices(p.item.name.split(/\s+(?:with|including|includes)\s+/i)[0].slice(0, 80), identity(), live);
      if (live()) p.asks = rows.filter(o => o.kind === 'Asking' && +o.price > 0 && isEbay(o) && tidy(o.title).includes(tidy(p.item.brand)) && (!p.item.model || tidy(o.title).includes(tidy(p.item.model)))).slice(0, 12);
    });
  }
}

async function sales(p, live) {
  const want = wanted(p);
  if (p.sold[want] || blind(p)) return;
  const grade = p.grade === 'new' ? 'new' : 'good';
  const got = p.item.brand && p.item.model || !p.item.typed ? await soldPrices(p.item, grade) : await namedSales(p.item.name, grade);
  if (live()) p.sold[want] = (got?.listings || []).map(r => ({ ...r, shop:'eBay', kind:'Sold', condition:want }));
}

const once = rows => [...new Map(rows.map(r => [String(r.url).split('?')[0], r])).values()];
const exact = o => o.variant_match === 'exact' && !['OutOfStock','Discontinued'].includes(o.availability);

/* What the price list holds for the row that was picked. */
const savedRow = k => k.lo > 0 && k.hi > 0 ? { name:k.name, price:midOf(k.lo, k.hi), lo:k.lo, hi:k.hi, date:k.date, url:k.url, sales:/eBay sales/i.test(k.note) ? k.n : 0, sold:k.conf === 'h' && /eBay sales/i.test(k.note) && k.n > 0 } : null;
/* No model, so only a general figure for the kind of item. A measured one beats the one typed into the list. */
const guess = k => +state.prices?.book?.[k.name] || (k.value > 0 ? k.value * CATALOG_AT_GOOD : 0);

/* Everything the screen shows, worked out from what has been found so far. */
// A dollar limit is a buying preference, never a sale or a loan valuation.
function limitKey(p) {
  return JSON.stringify([p.type.catId,itemKey(p.item),p.item.size||'',p.variant||'',p.grade,p.complete,p.units]);
}
function canRemember(p) {
  return p.units===1 && !!p.type.catId && !!tidy(p.item.brand) && !!tidy(p.item.model) && !p.hold && !p.busy.which;
}
function buyLimit(p) {
  const key=limitKey(p);
  if(p.once?.key===key)return p.once;
  const amount=canRemember(p) && state.rates.modelLimits?.[key];
  return Number.isFinite(amount) && amount>0 ? {amount,saved:true} : null;
}

function work(p) {
  const want = wanted(p), no = blind(p), isGun = gun(p);
  if ((p.hold || p.busy.which) && !p.typed) return { own:[], learned:null, want, no, isGun, sold:[], stores:[], asks:[], book:null, basis:null, deal:null, proof:{}, answer:{ word:'', tone:'', line:'' }, all:[], unsettled:true };
  const ok = r => r.condition === want && !(no && isEbay(r));
  const own = ownSales(p.item);
  const soldAll = once([...own, ...(p.sold[want] || []), ...p.offers.filter(o => o.kind === 'Sold' && exact(o) && ['same_product','exact_model'].includes(o.match_level))]).filter(ok);
  const sold = sensible(soldAll);
  const recent = usableSales(sold), enough = recent.length >= NEEDED;
  const storesAll = p.offers.filter(o => o.kind === 'Asking' && exact(o) && !isEbay(o));
  const asksAll = no ? [] : once([...p.asks, ...p.offers.filter(o => o.kind === 'Asking' && exact(o) && isEbay(o))]);
  const every = [...asksAll, ...storesAll], stores = sensible(storesAll, every), asks = sensible(asksAll, every);
  const odd = soldAll.length + every.length - sold.length - stores.length - asks.length;
  const book = p.pick ? savedRow(p.pick) : isGun ? null : bookRow(state.prices, p.item.brand, p.item.model);
  const rough = p.pick && want === 'Used' ? guess(p.pick) : 0;
  const asking = [...asks, ...stores.filter(o => ['same_product','exact_model'].includes(o.match_level))].filter(ok);
  let basis = null;
  if (p.typed) basis = { kind:'manual', price:+p.price };
  else if (p.gun) basis = { kind:'gun', price:p.gun.price, count:p.gun.n };
  else if (!enough && book?.sold && want === 'Used') basis = { kind:'book', sold:true, count:book.sales, price:book.price, date:book.date };
  else if (sold.length) basis = { kind:'sold', recent:enough, price:median(enough ? recent : sold), count:(enough ? recent : sold).length };
  else if (book && want === 'Used') basis = { kind:'book', sold:false, count:0, price:book.price, date:book.date };
  else if (asking.length) basis = { kind:'asking', price:median(asking), count:asking.length };
  else if (rough && !busy(p)) basis = { kind:'rough', price:rough };
  /* Your own sales already carry what this shop gets, so only outside prices are corrected. */
  const learned = basis && basis.kind !== 'manual' && !own.length ? track(p.type.catId, state.rates) : null;
  if (basis) { basis.raw = basis.price; if (learned?.state === 'on') basis.price *= learned.factor; basis.price = Math.round(basis.price * 100) / 100; }
  let deal = basis?.price > 0 ? offer({ ...p.type, resale:basis.price, kind:basis.kind, grade:p.grade, complete:p.complete, fees:p.fees, units:p.units }, state.rates) : null;
  const proof = basis?.kind === 'gun' ? basis.count >= NEEDED ? { ok:true, why:'Based on ' + basis.count + ' gun sales.' } : { ok:false, why:'Only ' + count(basis.count, 'sale') + ' found for this gun. Check it yourself first.' } : evidence(basis);
  const retail = !basis && !isGun && !busy(p) ? retailCheck(p, stores, state.rates) : null;
  const loan = state.mode === 'loan';
  let answer = loan ? decideLoan(p.asking, deal, proof) : retail?.answer || decide(p.asking, deal, proof);
  const limit = !loan && buyLimit(p);
  if(limit) {
    const amount=limit.amount;
    if(deal)deal={...deal,buy:amount};
    if(p.asking!=='' && +p.asking>amount)
      answer={word:'PASS',tone:'pass',line:short(+p.asking-amount)+' above your '+short(amount)+' limit.'};
    else if(!answer.word || answer.word.startsWith('OFFER '))
      answer={word:'CHECK FIRST',tone:'check',line:proof.ok?'Check the shop rule before buying.':'Your limit does not verify resale.'};
  }
  return { limit, loan, retail, odd, own, learned, want, no, isGun, sold, stores, asks, book, basis, deal, proof, answer, all:[...sold, ...gunSales(p), ...asks, ...stores].sort((a, b) => (b.kind === 'Sold') - (a.kind === 'Sold') || (b.condition === want) - (a.condition === want)) };
}

const gunSales = p => (p.gun?.raw?.recentSales || []).filter(r => +r.price > 0 && (!r.condition || /^used$/i.test(r.condition)))
  .map(r => ({ price:+r.price, title:[r.caliber, r.title].filter(Boolean).join(' · '), shop:r.marketplace || 'TrueGunValue', condition:'Used', kind:'Sold', date:r.soldDate || r.date || '', url:r.url || '' }));

const busy = p => Object.values(p.busy).some(Boolean);

function foundHTML(p, w) {
  if (p.hold) return '<p class="holdSay">Pick which one it is above. Then the prices fill in.</p>';
  if (p.busy.which) return '<p class="holdSay"><span class="waiting">Working out which model…</span></p>';
  const mine = w.own.length ? [['You sold it for', spread(w.own), count(w.own.length, 'time'), false]] : [];
  const rows = mine, add = (label, list, note, waiting) => rows.push([label, list.length ? spread(list) : '', list.length ? note : '', !list.length && waiting]);
  if (w.isGun) {
    const g = p.gun;
    rows.push(['Gun sales', g ? g.lo && g.hi ? short(g.lo) + ' to ' + short(g.hi) : short(g.price) : '', g ? count(g.n, 'sale') : '', !g && p.busy.sold]);
  } else if (p.plan.live || w.sold.length) add(w.own.length ? 'Others sold for' : 'Sold for', w.sold.filter(r => !r.own), count(w.sold.filter(r => !r.own).length, 'sale'), p.busy.sold || p.busy.stores);
  if (w.book) rows.push(['Your price list', w.book.lo < w.book.hi ? short(w.book.lo) + ' to ' + short(w.book.hi) : money(w.book.price), w.book.date ? 'Checked ' + fmtShortDay(w.book.date) : '', false]);
  if (w.basis?.kind === 'rough') rows.push(['Rough guess', money(w.basis.price), 'For this kind of item', false]);
  if (!w.no && p.plan.live && !w.isGun) for (const c of ['Used','New']) {
    const list = w.asks.filter(o => o.condition === c);
    if (list.length || c === w.want) add('eBay asking, ' + c.toLowerCase(), list, count(list.length, 'listing'), p.busy.asks || p.busy.stores);
  }
  if (!p.plan.stores && !w.stores.length) return rowsHTML(rows);
  const used = w.stores.filter(o => o.condition === 'Used');
  if (used.length || w.want === 'Used') add('Used, other sites', used, count(new Set(used.map(o => o.shop)).size, 'site'), p.busy.stores);
  const fresh = w.stores.filter(o => o.condition === 'New');
  add('New in stores', fresh, count(new Set(fresh.map(o => o.shop)).size, 'store'), p.busy.stores);
  return rowsHTML(rows);
}
const rowsHTML = rows => rows.map(([label, value, note, waiting]) => `<div><dt>${esc(label)}</dt><dd>${waiting ? '<span class="waiting">Looking…</span>'
    : `<strong${value ? '' : ' class="none"'}>${esc(value || 'None found')}</strong>${note ? `<small>${esc(note)}</small>` : ''}`}</dd></div>`).join('');

const from = b => ({ manual:'From the price you typed', gun:'From ' + count(b.count, 'gun sale'), sold:'From ' + count(b.count, 'sale'), book:'From your price list', asking:'Estimate from asking prices. Check what one sold for.', rough:'Only a rough guess. Check what one sold for.' })[b.kind];

function payHTML(p, w) {
  const d = w.deal, waiting = busy(p), all = p.units > 1 ? ' for all ' + p.units : '';
  if(w.limit)return `<span>Pay up to${all}</span><strong id="photoCap">${short(w.limit.amount)}</strong><small>${w.limit.saved?'Saved for this model':'Your limit for this item'}${w.proof.ok?'':' · Resale unverified'}</small>`;
  if (w.retail && !w.loan) {
    const {cap,answer} = w.retail;
    const label = answer.word === 'PASS' ? 'PASS' : cap == null ? answer.word : cap > 0 ? money(cap) : 'Pass';
    const note = answer.word === 'CHECK MATCH' ? 'Verify model and size' : cap == null ? 'Choose the item type below' :
      (answer.word === 'PASS' ? 'Retail scenario: '+money(cap) : 'Retail scenario only')+' · Resale unverified';
    return `<span>${answer.word === 'PASS' ? 'At their price' : 'Pay up to'}</span><strong id="photoCap">${label}</strong><small>${note}</small>`;
  }
  const why = w.unsettled ? p.hold ? 'Pick which one it is first' : 'Working out which model' : d ? from(w.basis) : waiting && !w.basis ? 'Checking prices first' : w.basis && !p.type.catId ? 'Pick the item type below' : 'No price yet. Type what it sells for below.';
  const big = d && (w.loan ? d.loan : d.buy), other = d && (w.loan ? d.buy : d.loan);
  return `<span>${w.loan ? 'Loan up to' : 'Pay up to'}${all}</span><strong id="photoCap">${d ? big > 0 ? money(big) : 'Pass' : waiting && !w.basis ? '…' : '—'}</strong>${other > 0 ? `<b id="photoOther">${w.loan ? 'Or buy it for ' : 'Or loan '}${money(other)}</b>` : ''}<small>${esc(why)}</small>`;
}

const ruleHTML = (d, w) => w.limit ? '' : `<p class="hint">Your rule for ${esc(d.label)}: ${esc(w.loan ? d.loanWhy : d.why)}.${d.blind && !w.isGun ? ' ' + esc(d.blind) : ''}${w.learned?.state === 'on' ? ` Selling price ${w.learned.factor < 1 ? 'lowered' : 'raised'} ${Math.abs(Math.round((w.learned.factor - 1) * 100))}% because of what your last ${w.learned.n} sales in this type really brought.` : ''}</p>`;

/* The amount that will go in the log: what was typed as final, or their price, or the offer. */
const settled = (p, w) => { const offer = w.deal ? w.loan ? w.deal.loan : w.deal.buy : 0, want = p.asking === '' ? 0 : +p.asking || 0;
  return +p.actual > 0 ? +p.actual : want > 0 ? w.loan && offer ? Math.min(want, offer) : want : offer; };
const logLabel = (p, w) => { const n = settled(p, w); return !w.deal || !(n > 0) ? w.loan ? 'Log the loan' : 'I bought it' : (w.loan ? 'I loaned ' : 'I bought it for ') + short(n); };

function numbersHTML(p, w) {
  const d = w.deal; if (!d) return '';
  const paid = p.asking !== '' && +p.asking >= 0 ? +p.asking : d.buy;
  const profit = d.net - paid;
  if (w.loan) { const on = settled(p, w), fee = pawnCharge(on, state.rates.pawnPct);
    return `<div class="photoNumbers"><div><span>Sells for</span><b id="photoSale">${money(d.revenue)}</b></div><div><span>Charge every 30 days</span><b id="photoProfit">${money(fee)}</b></div></div>
    <details class="math" id="terms" ${p.termsOpen ? 'open' : ''}><summary>What they pay to get it back</summary><dl class="terms">${[{ k:'Loan amount', due:on }, ...pawnLadder(on, fee)].map(t => `<div><dt>${esc(t.k)}</dt><dd>${money(t.due)}</dd></div>`).join('')}</dl></details>${ruleHTML(d, w)}`; }
  return `<div class="photoNumbers"><div><span>Sells for</span><b id="photoSale">${money(d.revenue)}</b></div>
    <div><span>${p.asking !== '' ? 'Profit at their price' : 'Profit if you pay that'}</span><b id="photoProfit">${profit < 0 ? '-' + money(-profit) : money(profit)}</b></div></div>${ruleHTML(d, w)}`;
}

function listingsHTML(w) {
  if (!w.all.length) return '';
  return `<h3>Where these prices came from</h3><p class="hint">${w.all.some(o => o.kind !== 'Sold') ? 'Asking prices are not sales. Most things sell for less.' : 'What people paid.'}${w.odd ? ' Left out ' + count(w.odd, 'price') + ' far off from the rest.' : ''}</p>
    <ul class="photoSources">${w.all.slice(0, 16).map(o => `<li><a ${o.own || !https(o.url) ? '' : `href="${esc(https(o.url))}" target="_blank" rel="noopener noreferrer"`}><strong>${esc(short(+o.price))}</strong><span>${esc(o.title || o.shop || 'Listing')}<small>${esc([o.own ? 'Your sale' : o.shop || (isEbay(o) ? 'eBay' : ''), o.condition, o.kind === 'Sold' ? 'Sold' : 'Asking', o.date || o.sold_date].filter(Boolean).join(' · '))}</small></span></a></li>`).join('')}</ul>`;
}

const noteFor = p => p.item.picked ? 'From your list.' : p.item.line ? p.item.line + (/(\S+’s account is out of money|\S+ has used up this month’s limit)\./.exec(p.item.reader_note)?.[0].replace(/^/, ' ') || '') : p.item.learned && !p.item.typed ? p.item.learned + ' It first read as ' + p.read.name + '.' : p.item.typed ? 'Using the details you typed.' : p.item.reader_note || ({ high:'Confident about this.', medium:'Fairly sure. Check the name.' }[p.item.confidence] || 'Not sure. Check the name.');

function statusHTML(p) {
  if (busy(p)) return `<span class="spin" aria-hidden="true"></span><span>${p.busy.which ? 'Working out which model' : 'Checking prices'} · <span id="scanTime"></span></span>`;
  return p.missed.length ? `<span>Could not reach ${esc(p.missed.join(' or '))}.</span>` : '';
}

/* One button per product the brand sells that showed up, with what each goes for. */
function linesHTML(p) {
  const shown = p.lines.filter(l => l.rows.length > 1 || l.label === p.item.model || l.label === p.guess).sort((a, b) => (b.label === p.guess) - (a.label === p.guess)).slice(0, 6);
  if (!p.hold && shown.length < 2) return '';
  return `<h3>${p.hold ? 'Which one is it?' : 'Not the ' + esc(p.item.model) + '? Tap the right one'}</h3><div class="lineGrid">${shown.map(l => { const priced = l.rows.filter(r => +r.price > 0);
    return `<button type="button" data-line="${esc(l.label)}" aria-pressed="${l.label === p.item.model}"><b>${esc(l.label)}</b><small>${priced.length ? spread(priced) : 'No price yet'}${l.label === p.guess ? ' · Closest photo' : ''}</small></button>`; }).join('')}<button type="button" id="lineOther"><b>Something else</b><small>Type the name</small></button></div>`;
}

/* Listings name exact model numbers. Tapping one prices that model instead of the whole kind. */
function codesHTML(p) {
  if (p.image || p.item.model || gun(p)) return '';
  const seen = new Map();
  for (const r of [...(p.sold.Used || []), ...p.asks]) { const c = modelCode(r.title || ''); if (c && !tidy(p.item.name).includes(tidy(c))) seen.set(c, [...(seen.get(c) || []), r]); }
  const top = [...seen].sort((a, b) => b[1].length - a[1].length).slice(0, 6);
  return top.length < 2 ? '' : `<h3>Know the model? Tap it</h3><div class="lineGrid">${top.map(([c, rows]) => `<button type="button" data-code="${esc(c)}"><b>${esc(c)}</b><small>${spread(rows)}</small></button>`).join('')}</div>`;
}

/* Guns price by model and caliber, from gun sales only. */
function gunChoices(p) {
  const out = new Set();
  if (/Super Black Eagle/i.test(p.item.name)) ['SBE Original','SBE II','SBE III'].forEach(v => out.add(v));
  if (/Ruger American Rifle/i.test(p.item.name)) ['Gen 1','Gen 2','30-06','Predator','Ranch'].forEach(v => out.add(v));
  for (const sale of p.gun?.raw?.recentSales || []) {
    if (sale.condition && !/^used$/i.test(sale.condition)) continue;
    const caliber = String(sale.caliber || '').trim();
    if (caliber && caliber.length <= 24) out.add(caliber);
    for (const m of (sale.title || '').matchAll(/\b(gen\s*(?:ii|i|[12])|predator|ranch|takedown|stainless|compact|magnum|hunter|sporting|sweet sixteen|LT-20)\b/gi)) out.add(m[0]);
  }
  return [...out].slice(0, 8);
}
function gunHTML(p) {
  if (!gun(p)) return '';
  const sel = selection(p), few = p.variant && p.gun?.raw && !(p.gun.raw.filterMatched >= 2);
  return `<form id="gunForm" class="gunForm"><label for="gunVariant">Caliber or version</label><div><input id="gunVariant" type="text" autocomplete="off" value="${esc(p.variant)}" placeholder="12 ga, 9mm, Gen 2"><button class="btn" type="submit">Search</button></div></form>
    ${few ? `<p class="variantAlert">Too few ${esc(p.variant)} sales. This is the average for every version.</p>` : ''}
    ${gunChoices(p).length ? `<div class="gunPicks">${gunChoices(p).map(v => `<button type="button" data-variant="${esc(v)}">${esc(v)}</button>`).join('')}</div>` : ''}
    <div class="gunLinks"><a href="${esc(trueGunValueUrl(sel))}" target="_blank" rel="noopener noreferrer">TrueGunValue</a><a href="${esc(gunBrokerUrl(sel))}" target="_blank" rel="noopener noreferrer">GunBroker</a><a href="${esc(gunWatcherUrl(sel))}" target="_blank" rel="noopener noreferrer">GunWatcher</a></div>`;
}

/* Lookups that wait for a tap. */
function moreHTML(p) {
  if (busy(p) || p.hold || p.saved) return '';
  const live = !p.plan.live && !blind(p), stores = !p.plan.stores && !gun(p);
  return !live && !stores ? '' : `<div class="sButtons one">${live ? '<button type="button" class="btn" id="moreLive">Check today’s sold prices</button>' : ''}${stores ? '<button type="button" class="btn" id="moreStores">Check stores and other sites</button>' : ''}</div>`;
}

const gradeHTML = p => `<label class="lbl">Condition<select id="photoCond" class="num">${options(GRADES, p.grade)}</select></label>
          <label class="lbl">What’s with it<select id="photoComplete" class="num">${options(DONE, p.complete)}</select></label>`;

function rateHTML(p) {
  const item = p.type.itemId && itemById(p.type.itemId)?.item?.name, cat = p.type.catId && catById(p.type.catId).label;
  return `<details class="math" id="photoRate" ${p.rateOpen ? 'open' : ''}><summary>Set your buy limit</summary>
    <label class="lbl">Your maximum for ${p.units>1?"the whole lot":"this item"} ($)<input id="rateAmount" class="num" type="number" inputmode="decimal" min="0.01" step="0.01"></label>
    <div class="sButtons one"><button type="button" class="btn primary" id="limitOnce" disabled>Use for this item</button>
    <button type="button" class="btn" id="limitModel" disabled>Remember for this model</button>
    <button type="button" class="btn ghost" id="limitReset" hidden>Remove limit</button></div>
    <p class="hint" id="rateSay" role="status"></p>
    <div class="sButtons">${item ? `<button type="button" class="btn" data-rate="item" disabled>For every ${esc(item.split(' — ')[0].replace(' / ', ' or ').toLowerCase())}</button>` : ''}<button type="button" class="btn" data-rate="cat" disabled>For all ${esc((cat||"items").toLowerCase())}</button></div></details>`;
}

/* What the folded box holds, so it only needs opening when one of these is wrong. */
const guessed = p => [!p.type.catId && 'Pick the item type', ...[[GRADES, p.grade], [DONE, p.complete]].map(([rows, v]) => rows.find(([id]) => id === v)?.[1]),
  count(p.units, 'item'), p.typed && 'You typed ' + short(+p.price), +p.fees > 0 && short(+p.fees) + ' selling costs'].filter(Boolean).join(' · ');
/* Without a price or a type there is no answer until someone fills it in. */
const needsFix = (p, w) => !busy(p) && !p.hold && (!w.basis || !p.type.catId);

function itemHTML(s) {
  const p = s.p, w = work(p), draft = p.draft || p.item;
  return `<div class="scout scoutItem">
    <div class="sButtons top">${s.items.length > 1 ? `<button type="button" class="btn" id="photoList">${s.choose === 'ai' ? 'Other answer' : 'All ' + s.items.length + ' items'}</button>` : ''}<button type="button" class="btn" id="photoBack">Done</button>${camera('New photo', '')}</div>
    <div class="sCol">
      <section class="sCard">
        <h2 class="photoName" id="photoTitle">${esc(titleParts(p.item).head)}</h2><p class="photoKind" id="photoKind">${esc(titleParts(p.item).sub)}</p>
        <div class="photoItem">${p.image ? `<figure><img src="${esc(p.image)}" alt="Your photo"><figcaption>Your photo</figcaption></figure>` : ''}<figure id="photoMatch" ${p.match ? '' : 'hidden'}></figure>
          <p id="photoNote">${esc(noteFor(p))}</p></div>
        ${p.ask ? `<div class="askFix"><span>Last time you changed this to <b>${esc(p.ask.name)}</b>.</span><button type="button" class="btn" id="useFix">Use that</button></div>` : ''}
        ${p.image ? '' : `<div class="photoFacts">${gradeHTML(p)}</div>`}
        <div id="photoLines">${linesHTML(p)}</div><div id="photoCodes">${codesHTML(p)}</div><div id="photoGun">${gunHTML(p)}</div>
        <div class="photoStatus" id="photoStatus" role="status">${statusHTML(p)}</div>
      </section>
      <section class="sCard">
        <div class="modePick" role="group" aria-label="Buy or loan"><button type="button" data-deal="buy" aria-pressed="${state.mode !== 'loan'}">Buy it</button><button type="button" data-deal="loan" aria-pressed="${state.mode === 'loan'}">Pawn loan</button></div>
        <div class="dealBoard">
          <div class="found"><h3>Prices found</h3><dl id="photoFound">${foundHTML(p, w)}</dl></div>
          <div class="yours"><label class="askBox"><span id="askSay">${w.loan ? 'They want ($)' : 'They’re asking ($)'}</span><input id="photoAsk" type="number" inputmode="decimal" min="0" step=".01" value="${esc(p.asking)}" placeholder="0.00"><small id="photoTag" ${p.tagRead ? '' : 'hidden'}>Read from the tag. Check it.</small></label>
            <div class="photoDecision" id="photoPay">${payHTML(p, w)}</div></div>
        </div>
        <p class="photoVerdict ${esc(w.answer.tone)}" id="photoVerdict" aria-live="polite">${verdictHTML(w)}</p>
        <div id="photoNumbers">${numbersHTML(p, w)}</div>
        <div id="photoMore">${moreHTML(p)}</div>
        ${rateHTML(p)}
      </section>
    </div>
    <div class="sCol">
      <section class="sCard"><h3>What next?</h3>
        <div class="sButtons one"><button type="button" class="btn primary" id="photoLog">${esc(logLabel(p, w))}</button></div>
        <div class="sButtons one"><button type="button" class="btn" id="photoKeep">${p.kept ? 'Saved ✓' : 'Save for later'}</button></div>
        <details class="math" id="logMore" ${p.logOpen ? 'open' : ''}><summary>Different amount or a ticket number</summary><div class="photoFacts">
          <label class="lbl">Final amount ($)<input id="actual" class="num" type="number" inputmode="decimal" min="0" step=".01" value="${esc(p.actual)}"></label>
          <label class="lbl">Ticket number<input id="ticket" class="num" maxlength="24" value="${esc(p.ticket)}"></label></div></details>
        <p class="hint" id="photoSaveMsg" role="status"></p></section>
      <section class="sCard"><details class="fixBox" id="photoFix" ${p.fixOpen || needsFix(p, w) ? 'open' : ''}><summary><span><b>${p.image ? 'Fix what Scout got wrong' : 'Price, type and name'}</b><small id="photoFixNow">${esc(guessed(p))}</small></span></summary>
        <div class="photoFacts">
          <label class="lbl wide">Item type<select id="photoCategory" class="num"><option value="">Pick one</option>${options(CATALOG.map(c => [c.id, c.label]), p.type.catId)}</select></label>
          ${p.image ? gradeHTML(p) : ''}
          <label class="lbl wide">What it sells for ($ each)<input id="photoSell" class="num" type="number" inputmode="decimal" min="0" step=".01" value="${esc(p.typed ? p.price : w.basis?.price ?? '')}" placeholder="Type it if you know"></label>
          <label class="lbl">How many<input id="photoUnits" class="num" type="number" inputmode="numeric" min="1" step="1" value="${esc(p.units)}"></label>
          <label class="lbl">Selling costs ($)<input id="photoFees" class="num" type="number" inputmode="decimal" min="0" step=".01" value="${esc(p.fees)}"></label>
        </div>
        <p class="hint">${p.seen ? 'From the photos: ' + esc(p.seen) + '. ' : ''}${p.image ? 'Photos can’t show whether it works, so test it.' : 'Test it before you pay.'}</p>
        <details class="math" id="photoDetails" ${p.details ? 'open' : ''}><summary>Fix the name or search again</summary>
          <div class="photoEdit"><label class="lbl">Item name<input id="photoName" class="num" value="${esc(draft.name)}"></label><label class="lbl">Brand<input id="photoBrand" class="num" value="${esc(draft.brand)}"></label><label class="lbl">Model<input id="photoModel" class="num" value="${esc(draft.model)}"></label><button type="button" class="btn primary" id="photoResearchAgain">Check prices again</button></div>
          ${p.item.evidence ? `<p class="hint">Why it was named this: ${esc(p.item.evidence)}</p>` : ''}</details>
      </details></section>
      <section class="sCard" id="photoListings" ${w.all.length ? '' : 'hidden'}>${listingsHTML(w)}</section>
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
  $('photoListings').innerHTML = listingsHTML(w); $('photoListings').hidden = !w.all.length;
  const lines = linesHTML(p);
  if ($('photoLines').dataset.now !== lines) { $('photoLines').innerHTML = $('photoLines').dataset.now = lines; wireLines(s, p); }
  const codes = codesHTML(p), guns = gunHTML(p), more = moreHTML(p);
  if ($('photoCodes').dataset.now !== codes) { $('photoCodes').innerHTML = $('photoCodes').dataset.now = codes; wireCodes(s, p); }
  if ($('photoGun').dataset.now !== guns && document.activeElement?.id !== 'gunVariant') { $('photoGun').innerHTML = $('photoGun').dataset.now = guns; wireGun(s, p); }
  if ($('photoMore').dataset.now !== more) { $('photoMore').innerHTML = $('photoMore').dataset.now = more; wireMore(s, p); }
  if ($('photoRate')) {
    $('photoRate').hidden = w.loan;
    $('rateAmount').dispatchEvent(new Event('input'));
  }
  $('photoLog').textContent = logLabel(p, w);
  $('askSay').textContent = w.loan ? 'They want ($)' : 'They’re asking ($)';
  if ($('terms')) $('terms').ontoggle = e => { p.termsOpen = e.target.open; };
  const title = titleParts(p.item);
  $('photoTitle').textContent = title.head; $('photoKind').textContent = title.sub;
  for (const [id, key] of [['photoName','name'],['photoBrand','brand'],['photoModel','model']]) if (!p.draft && document.activeElement !== $(id)) $(id).value = p.item[key];
  $('photoStatus').innerHTML = statusHTML(p);
  $('photoNote').textContent = noteFor(p);
  $('photoTag').hidden = !p.tagRead;
  if (!p.typed && document.activeElement !== $('photoSell')) $('photoSell').value = w.basis?.price ?? '';
  if ($('photoCategory').value !== p.type.catId) $('photoCategory').value = p.type.catId;
  $('photoFixNow').textContent = guessed(p);
  /* Opens by itself, never shuts by itself: someone may be typing in it. */
  if (p.fixOpen == null && needsFix(p, w)) $('photoFix').open = true;
  const m = $('photoMatch'), thumb = p.match && https(p.match.thumbnail);
  m.hidden = !thumb;
  if (thumb && !m.firstChild) m.innerHTML = `<img src="${esc(thumb)}" alt="Online match"><figcaption>${https(p.match.url) ? `<a href="${esc(https(p.match.url))}" target="_blank" rel="noopener noreferrer">Online match</a>` : 'Online match'}</figcaption>`;
  tick();
}

function wireCodes(s, p) {
  document.querySelectorAll('[data-code]').forEach(b => b.onclick = () => {
    const brand = p.item.brand || brandIn(p.item.name);
    p.item = { ...p.item, brand, model:b.dataset.code, name:(p.item.name + ' ' + b.dataset.code).slice(0, 160), picked:false, line:'You picked model ' + b.dataset.code + '.' };
    p.pick = null; p.plan.live = true;
    prices(s, p); paintItem(s, p);
  });
}
function wireGun(s, p) {
  const go = value => { p.variant = value.trim().slice(0, 60); p.plan.live = true; document.activeElement?.blur(); prices(s, p); paintItem(s, p); };
  if ($('gunForm')) $('gunForm').onsubmit = e => { e.preventDefault(); go($('gunVariant').value); };
  document.querySelectorAll('[data-variant]').forEach(b => b.onclick = () => {
    /* A generation and a caliber can go together. Two generations cannot. */
    const gen = /\bgen(?:eration)?[\s.-]*(ii|i|[12])\b/i, now = $('gunVariant').value.trim(); let v = b.dataset.variant;
    if (gen.test(v)) v = (now.replace(gen, '').trim() + ' ' + v).trim(); else if (gen.test(now)) v += ' ' + now.match(gen)[0];
    go(v);
  });
}
function wireMore(s, p) {
  const go = what => { p.plan[what] = true; prices(s, p, what); paintItem(s, p); };
  if ($('moreLive')) $('moreLive').onclick = () => go('live');
  if ($('moreStores')) $('moreStores').onclick = () => go('stores');
}

function wireLines(s, p) {
  document.querySelectorAll('[data-line]').forEach(b => b.onclick = () => {
    if (b.dataset.line === p.item.model) return;
    setLine(p, b.dataset.line, 'You picked the ' + b.dataset.line + '.');
    p.match = null;
    if ($('photoMatch')) { $('photoMatch').innerHTML = ''; $('photoMatch').hidden = true; }
    try { learnName(p.read, p.item, p.code); } catch {}
    prices(s, p); paintItem(s, p);
  });
  if ($('lineOther')) $('lineOther').onclick = () => { p.fixOpen = $('photoFix').open = $('photoDetails').open = true; $('photoName').focus(); $('photoName').scrollIntoView({ block:'center' }); };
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
  return `<div class="scout"><section class="scanCard${bad ? ' bad' : ''}">
    <div class="scanPhoto">${s.image ? `<img id="scanImage" src="${esc(s.image)}" alt="The photo you picked">` : '<img id="scanImage" alt="">'}${bad ? '' : '<b aria-hidden="true"></b>'}</div>
    <h2>${esc(bad ? 'That didn’t work' : s.title)}</h2><p role="status">${bad ? esc(s.message) : '<span id="scanTime"></span> · Usually about a minute'}</p>
    ${bad ? '' : '<ol id="scanSteps"></ol>'}
    <div class="scanButtons">${bad ? `${s.groups.length ? '<button type="button" class="btn" id="scanAgain">Try again</button>' : ''}<button type="button" class="btn ghost" id="photoBack">Start over</button>` : '<button type="button" class="btn ghost" id="photoBack">Stop</button>'}</div>
  </section></div>`;
}

function askHTML(s) {
  return `<div class="scout"><section class="scanCard"><div class="scanPhoto"><img src="${esc(s.image)}" alt="The first photo you picked"></div>
    <h2>Are these ${s.files.length} photos all the same item?</h2><p>Front, label and damage shots of one item work best together.</p>
    <div class="scanButtons"><button type="button" class="btn" id="askSame">Yes, one item</button><button type="button" class="btn ghost" id="askDifferent">No, different items</button></div></section></div>`;
}

function listHTML(s) {
  const say = s.choose === 'ai' ? 'The two AIs disagree. Tap the one that matches what you’re holding.' : s.choose === 'online' ? 'Not sure what this is. These look like it online. Tap the right one, or tap Done and type the name.' : s.choose === 'barcode' ? 'The barcode matches these. Tap the right one.' : 'Found ' + s.items.length + ' items. Tap one to get its price.';
  return `<div class="scout"><div class="sButtons one"><button type="button" class="btn" id="photoBack">Done</button></div><p class="listSay" role="status">${esc(say)}</p>
    <div class="photoChoices">${s.items.map((p, i) => `<button type="button" data-photo-choice="${i}"><img src="${esc(p.image)}" alt=""><span><b>${esc(titleParts(p.item).head)}</b>${titleParts(p.item).sub ? `<small>${esc(titleParts(p.item).sub)}</small>` : ''}<small>${esc(noteFor(p))}</small>${p.fresh && !busy(p) && work(p).deal?.buy > 0 ? `<small>Pay up to ${money(work(p).deal.buy)}</small>` : ''}</span></button>`).join('')}</div></div>`;
}

export function photoHTML() {
  const s = scan();
  if (!s) return homeHTML(savedHTML());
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
  state.photo = null;
  if (paint) top();
}

/* ---------- saving ---------- */

function selection(p, resale = 0) {
  const c = p.type.catId;
  return { kind:'manual', id:'photo', name:p.item.name, catId:c, catLabel:c ? catById(c).label : '', itemId:p.type.itemId || '', ref:'', lo:0, hi:0, value:0, liq:p.type.liq || 'normal', date:'', url:'', note:'', live:false, liveMid:0, n:0,
    cond:p.grade === 'new' ? 'like' : p.grade, complete:p.complete, customResale:resale, model:p.variant || p.item.model };
}

function record(p) {
  const w = work(p), paid = settled(p, w);
  const say = text => { $('photoSaveMsg').textContent = text; };
  if (!w.deal) return say(p.type.catId ? 'Type what it sells for first.' : 'Pick the item type first.');
  if (!(paid > 0)) { say('Type the amount first.'); $('logMore').open = true; return $('actual').focus(); }
  const c = catById(p.type.catId), pct = state.rates.pawnPct;
  if (!persist(() => addDeal({ catId:c.id, catLabel:c.label, itemId:p.type.itemId || '', itemName:p.item.name + (p.units > 1 ? ' (' + p.units + ')' : ''), model:p.variant || p.item.model, cond:p.grade, complete:p.complete,
    resale:Math.round(w.deal.revenue), rawResale:Math.round(w.deal.revenue * w.basis.raw / w.basis.price), suggested:w.loan ? w.deal.loan : w.deal.buy, loan:paid, dealKind:w.loan ? 'loan' : 'buy', expenses:Number(p.fees) || 0,
    source:(p.image ? 'Photo. ' : 'Typed. ') + from(w.basis), charge:w.loan ? pawnCharge(paid, pct) : 0, pawnPct:w.loan ? pct : 0, ticket:String(p.ticket).trim().slice(0, 24), status:'open' }))) return;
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
    buy:w.deal?.buy || 0, scan:{ item:{ ...p.item, evidence:p.item.evidence.slice(0, 300) }, type:p.type, grade:p.grade, complete:p.complete, units:p.units, price:p.typed ? p.price : '', seen:p.seen, pick:p.pick, variant:p.variant, image:thumb, gun:p.gun && { ...p.gun, raw:undefined } } };
  if (!persist(() => importPhotoHistory({ version:1, items:[row] }))) return;
  kept(p); p.kept = true;
  if ($('photoKeep')) { $('photoKeep').textContent = 'Saved ✓'; $('photoSaveMsg').textContent = 'Find it under Saved items on the first screen.'; }
}

export function savedHTML() {
  let rows = []; try { rows = loadPhotoHistory(); } catch {}
  return `<section class="sCard" id="photoHistory"><h3>Saved items (${rows.length})</h3>
    ${rows.length ? '' : '<p class="hint">Items you save for later show up here.</p>'}
    ${rows.map((r, i) => `<div class="savedRow"><button type="button" class="savedPhoto" data-saved-photo="${i}">${r.scan?.image ? `<img src="${esc(r.scan.image)}" alt="">` : ''}<span><b>${esc(r.scan?.item ? titleParts(r.scan.item).head : r.product)}</b><small>${esc(new Date(Number(r.time)).toLocaleDateString())}${r.cost !== '' && r.cost != null ? ' · They asked $' + esc(r.cost) : ''}${r.buy > 0 ? ' · Pay up to ' + money(r.buy) : ''}</small></span></button><button type="button" class="btn" data-drop-photo="${i}" aria-label="Delete ${esc(r.product)}">Delete</button></div>`).join('')}
    <div class="sButtons one"><label class="btn photoUpload">Bring in an old Scout file<input id="importPhotoHistory" type="file" accept="application/json,.json" hidden></label></div>
    <p class="hint" role="status">${esc(state.photoImportMsg || '')}</p></section>`;
}

function openSaved(row) {
  closePhoto(false);
  const p = makeItem({ name:row.product }, '');
  adoptSaved(p, row, typeFor);
  state.photo = { active:true, view:'item', items:[p], groups:[], files:[], states:{}, notes:{}, p };
  setTab('price'); top();
}

/* ---------- taps and typing ---------- */

export function wirePhoto() {
  document.querySelectorAll('.photoPick').forEach(el => el.onchange = e => startPhotos(Array.from(e.target.files || [])));
  if ($('importPhotoHistory')) $('importPhotoHistory').onchange = async e => {
    const file = e.target.files?.[0]; if (!file) return;
    try { if (file.size > 5000000) throw Error(); state.photoImportMsg = count(importPhotoHistory(JSON.parse(await file.text())), 'item') + ' brought in.'; }
    catch { state.photoImportMsg = 'Could not read that file. Nothing was changed.'; }
    render();
  };
  document.querySelectorAll('[data-saved-photo]').forEach(b => b.onclick = () => { const row = loadPhotoHistory()[+b.dataset.savedPhoto]; if (row) openSaved(row); });
  document.querySelectorAll('[data-drop-photo]').forEach(b => b.onclick = () => { if (b.dataset.sure) { persist(() => removePhotoHistory(+b.dataset.dropPhoto)); render(); } else { b.dataset.sure = 1; b.textContent = 'Tap to confirm'; } });
  if (!scan() && state.tab === 'price') wireHome();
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
  wireLines(s, p);
  on('photoRate', 'toggle', e => { p.rateOpen = e.target.open; });
  const rate = () => {
    const w = work(p), want = +$('rateAmount').value, each = w.deal && w.deal.net / p.units;
    if (!(want > 0) || !each) return null;
    const most = Math.min(each / state.rates.buyMult, each - state.rates.buyFloor);
    return { pct:Math.max(10, Math.min(90, Math.ceil(want / p.units / each * 100))), want, most:most * p.units };
  };
  const amount = () => {
    const input=$('rateAmount');
    return input.validity.valid && input.valueAsNumber>0 ? input.valueAsNumber : 0;
  };
  on('rateAmount','input',()=>{
    const active=buyLimit(p), valid=amount() && !p.hold && !p.busy.which;
    $('limitOnce').disabled=!valid;
    $('limitModel').hidden=!canRemember(p);
    $('limitModel').disabled=!valid;
    $('limitModel').textContent='Remember for '+p.item.brand+' '+p.item.model+' in this condition';
    $('limitReset').hidden=!active;
    const r=valid && p.type.catId && rate();
    const blocked=!r || r.want>r.most+2.5;
    document.querySelectorAll('[data-rate]').forEach(b=>{ b.hidden=!r;b.disabled=blocked; });
    $('rateSay').textContent=!r ? 'Only the buy limit changes. Selling price and loan stay the same.' :
      blocked ? 'Your rule to get back '+state.rates.buyMult+' times your money stops this one at '+money(r.most)+'. Only a personal limit can go higher.' :
      'To change future rates instead, use '+r.pct+'% from now on?';
  });
  function applyLimit(scope){
    const key=limitKey(p), value=amount();
    if(scope!=='reset' && (!value || p.hold || p.busy.which))return;
    if(scope==='model' || (scope==='reset' && buyLimit(p)?.saved)){
      if(!canRemember(p))return;
      const modelLimits={...state.rates.modelLimits};
      if(scope==='reset')delete modelLimits[key];else modelLimits[key]=value;
      if(!persist(()=>saveRates({...state.rates,modelLimits})))return;
      state.rates=loadRates();
    }
    p.once=scope==='once'?{key,amount:value}:null;
    $('rateAmount').value='';
    paint();
  }
  $('rateAmount')?.dispatchEvent(new Event('input'));
  on('limitOnce','click',()=>applyLimit('once'));
  on('limitModel','click',()=>applyLimit('model'));
  on('limitReset','click',()=>applyLimit('reset'));
  document.querySelectorAll('[data-rate]').forEach(b => b.onclick = () => {
    const r = rate(); if (!r) return;
    const next = b.dataset.rate === 'item' ? { ...state.rates, itemBuys:{ ...state.rates.itemBuys, [p.type.itemId]:r.pct } } : { ...state.rates, buys:{ ...state.rates.buys, [p.type.catId]:r.pct - (LIQ_ADJ[p.type.liq] ?? -5) } };
    if (!persist(() => saveRates(next))) return;
    state.rates = loadRates();
    $('rateAmount').value='';paint();
    $('rateSay').textContent = 'Done. It pays up to ' + r.pct + '% on these now. Change it any time in Setup.';

  });
  document.querySelectorAll('[data-deal]').forEach(b => b.onclick = () => {
    state.mode = b.dataset.deal; try { localStorage.setItem('scout_mode', state.mode); } catch {}
    document.querySelectorAll('[data-deal]').forEach(x => x.setAttribute('aria-pressed', x === b));
    paint();
  });
  wireCodes(s, p); wireGun(s, p); wireMore(s, p);
  on('logMore', 'toggle', e => { p.logOpen = e.target.open; });
  on('actual', 'input', e => { p.actual = e.target.value; paint(); });
  on('ticket', 'input', e => { p.ticket = e.target.value; });
  $('photoFix').firstElementChild.addEventListener('click', () => { p.fixOpen = !$('photoFix').open; });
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
    if (p.draft) { p.item = { ...p.item, name, brand:d.brand.trim().slice(0, 80), model:d.model.trim().slice(0, 100), label_text:'', size:'', typed:true, picked:false, line:'' }; p.pick = null; p.plan = { live:true, stores:true }; if (p.image) try { learnName(p.read, p.item, p.code); } catch {} p.ask = null; p.type = typeFor(name, p.type.catId); }
    p.draft = null; p.details = false; p.fixOpen = null; p.saved = false; p.kept = false;
    lookUp(s, p); top();
  });
  on('useFix', 'click', () => { p.draft = { ...p.item, ...p.ask }; $('photoResearchAgain').click(); });
  on('photoLog', 'click', () => record(p));
  on('photoKeep', 'click', () => keep(p));
}
