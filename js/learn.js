/* What the Pawn Desk picks up from being used.
   1. Fixes: a name or item type you correct, or the AI answer you pick.
   2. Your own sales: what things really brought, against what it guessed.
   Names and types fix themselves. Money only moves DOWN on its own; paying
   more waits for a tap in Setup. Nothing here is about customers. */
import { KEYS, read, write, loadDeals, loadServer } from './storage.js';
import { catById, itemById } from './catalog.js';
import { tidy, median } from './scanlib.js';

export const ENOUGH = 5, LOWEST = .75, HIGHEST = 1.25, SURE = 2;
const DAY = 864e5;

export const allLessons = () => { const rows = read(KEYS.lessons, []); return Array.isArray(rows) ? rows : []; };
const lessons = kind => allLessons().filter(l => !l.gone && l.kind === kind);

function put(row) {
  const rows = allLessons(), old = rows.find(l => l.id === row.id);
  const next = { ...old, ...row, gone:false, ts:Math.max(Date.now(), (old?.ts || 0) + 1) };
  write(KEYS.lessons, [next, ...rows.filter(l => l.id !== row.id)].slice(0, 1500));
  syncLessons().catch(() => {});
  return next;
}
export function forget(id) {
  write(KEYS.lessons, allLessons().map(l => l.id === id ? { id, kind:l.kind, gone:true, ts:Math.max(Date.now(), l.ts + 1) } : l));
  syncLessons().catch(() => {});
}

/* One item, however it was worded. Brand and model when there is a model, the name when not. */
export const itemKey = item => tidy(item.model) ? tidy(item.brand) + '|' + tidy(item.model) : '|' + tidy(item.name);
const only = item => ({ name:String(item.name || '').slice(0, 160), brand:String(item.brand || '').slice(0, 80), model:String(item.model || '').slice(0, 100) });
const safe = s => s.slice(0, 140);

/* ---------- fixes ---------- */

export function learnName(read, right, code = '') {
  const saw = itemKey(read), is = itemKey(right);
  if (!saw || (saw === is && tidy(read.name) === tidy(right.name))) return;
  const id = safe('name:' + saw + '>' + is), old = allLessons().find(l => l.id === id && !l.gone);
  put({ id, kind:'name', saw, read:only(read), right:only(right), times:(old?.times || 0) + 1 });
  if (code) put({ id:'code:' + code, kind:'code', code, right:only(right) });
}
/* You bought or saved it under the name it came up with, so that reading was right. */
export function learnKept(item) {
  const saw = itemKey(item), id = safe('kept:' + saw), old = allLessons().find(l => l.id === id && !l.gone);
  put({ id, kind:'kept', saw, times:(old?.times || 0) + 1 });
}
export function learnType(item, catId) { put({ id:safe('type:' + itemKey(item)), kind:'type', saw:itemKey(item), name:only(item).name, catId }); }
export function learnPick(winner, losers) {
  if (winner.reader) { const id = 'pick:' + Date.now(); put({ id, kind:'pick', reader:winner.reader }); }
  for (const l of losers) learnName(l, winner);
}

/* What to do with a fresh reading. `use` swaps the name in; `ask` only offers it,
   because the real one of what it misread could be on the counter next time. */
export function recall(item, code = '') {
  const byCode = code && lessons('code').find(l => l.code === code);
  if (byCode && itemKey(byCode.right) !== itemKey(item)) return { use:byCode.right, why:'You named this barcode before.' };
  const saw = itemKey(item), kept = lessons('kept').find(l => l.saw === saw)?.times || 0;
  const fixes = lessons('name').filter(l => l.saw === saw).sort((a, b) => b.times - a.times);
  if (!fixes.length) return null;
  const best = fixes[0];
  return best.times >= SURE && fixes.length === 1 && !kept && tidy(item.model) ? { use:best.right, why:'You fixed this ' + best.times + ' times before.' } : { ask:best.right };
}
export const recallType = item => lessons('type').find(l => l.saw === itemKey(item))?.catId || '';

/* Past mix-ups, for the AIs to look harder at next time. */
export const hints = () => lessons('name').sort((a, b) => b.ts - a.ts).slice(0, 12).map(l => ({ read:l.read.name, right:l.right.name }));

export function readers() {
  const score = { OpenAI:0, Claude:0 };
  for (const l of lessons('pick')) if (l.reader in score) score[l.reader]++;
  return { ...score, total:score.OpenAI + score.Claude };
}
/* Put the AI that is right more often first once there is enough to go on. */
export function rank(items) {
  const s = readers();
  if (s.total < ENOUGH) return items;
  return [...items].sort((a, b) => (s[b.reader] || 0) - (s[a.reader] || 0));
}

/* ---------- your own sales ---------- */

const done = () => loadDeals().filter(d => d.sold > 0 && !d.deleted);
const dayOf = d => d.soldDay || d.day || '';

/* Times this shop sold the same thing. The best evidence there is. */
export function ownSales(item) {
  const brand = tidy(item.brand), model = tidy(item.model), name = tidy(item.name);
  return done().filter(d => model.length >= 2 && brand ? tidy(d.model) === model && tidy(d.itemName).includes(brand) : name.length > 5 && tidy(d.itemName) === name)
    .filter(d => !/\(\d+\)$/.test(d.itemName || ''))
    .map(d => ({ price:+d.sold, date:dayOf(d), title:d.itemName, condition:d.cond === 'new' ? 'New' : 'Used', kind:'Sold', own:true, url:'shop:' + d._id }));
}

/* How this category's guesses have turned out. Each sale is compared with the guess
   before any correction, or the correction would slowly cancel itself. Prices you
   typed yourself are left out: they were never its guess. */
export function track(catId, rates = {}, now = Date.now()) {
  const rows = done().filter(d => d.catId === catId && +(d.rawResale || d.resale) > 0 && !/price you typed|custom/i.test(d.source || '') && now - Date.parse(dayOf(d) + 'T12:00:00Z') < 365 * DAY)
    .sort((a, b) => dayOf(b).localeCompare(dayOf(a))).slice(0, 20);
  const n = rows.length;
  if (n < ENOUGH) return { catId, n, factor:1, seen:0, state:'watching' };
  const seen = median(rows.map(d => ({ price:+d.sold / +(d.rawResale || d.resale) })));
  const pct = Math.round((seen - 1) * 100);
  if (Math.abs(pct) < 5) return { catId, n, factor:1, seen:pct, state:'right' };
  const factor = Math.min(HIGHEST, Math.max(LOWEST, Math.round(seen * 100) / 100));
  if (rates.learnOff?.[catId]) return { catId, n, factor:1, seen:pct, state:'off' };
  if (factor > 1 && !rates.learnUp?.[catId]) return { catId, n, factor:1, seen:pct, state:'waiting', would:factor };
  return { catId, n, factor, seen:pct, state:'on' };
}
export const tracked = rates => [...new Set(done().map(d => d.catId).filter(Boolean))].map(c => ({ ...track(c, rates), label:catById(c).label }));

/* ---------- shared between the phone and the desk ---------- */

let running = null, again = false;
export function syncLessons() {
  if (running) { again = true; return running; }
  const go = async () => {
    const { url, token } = loadServer();
    if (!token || !String(url).startsWith('https://')) return;
    do {
      again = false;
      const r = await fetch(url.replace(/\/+$/, '') + '/sync', { method:'POST', headers:{ 'content-type':'application/json', 'x-pawn-token':token }, body:JSON.stringify({ store:'lessons', rows:allLessons(), since:0 }), signal:AbortSignal.timeout(20000) });
      const data = await r.json();
      if (!data.ok) return;
      addLessons(data.rows);
    } while (again);
  };
  return running = go().finally(() => { running = null; });
}
export function addLessons(rows) {
  const all = new Map(allLessons().map(l => [l.id, l]));
  for (const l of rows || []) if (l && typeof l.id === 'string' && typeof l.kind === 'string' && Number.isFinite(l.ts) && !(all.get(l.id)?.ts >= l.ts)) all.set(l.id, l);
  write(KEYS.lessons, [...all.values()].sort((a, b) => b.ts - a.ts).slice(0, 1500));
}

/* ---------- Setup card ---------- */

export function learnedHTML(rates, esc) {
  const cats = tracked(rates), r = readers(), names = lessons('name'), types = lessons('type');
  const say = t => t.state === 'watching' ? `${t.n} of ${ENOUGH} sales needed before it can learn`
    : t.state === 'right' ? `Prices are about right, from your last ${t.n} sales`
    : `Your last ${t.n} sales brought about ${Math.abs(t.seen)}% ${t.seen < 0 ? 'less' : 'more'} than it guessed. ` + (t.state === 'on' ? `It now ${t.factor < 1 ? 'lowers' : 'raises'} its guesses ${Math.abs(Math.round((t.factor - 1) * 100))}%.` : t.state === 'waiting' ? 'It won’t raise what you pay unless you say so.' : 'Turned off.');
  return `<div class="card learned" id="learned"><div class="lbl">What Pawn Desk has learned</div>
    <h3>Prices, from your own sales</h3>
    ${cats.length ? cats.map(t => `<div class="learnRow"><span><b>${esc(t.label)}</b><small>${esc(say(t))}</small></span>${t.state === 'on' || t.state === 'off' ? `<button type="button" class="btn ghost" data-learn-off="${esc(t.catId)}">${t.state === 'on' ? 'Turn off' : 'Turn on'}</button>` : t.state === 'waiting' ? `<button type="button" class="btn ghost" data-learn-up="${esc(t.catId)}">Raise ${Math.round((t.would - 1) * 100)}%</button>` : ''}</div>`).join('') : '<p class="hint">Nothing yet. When something sells, tap Record sale in the Deal Log. That is how it learns what things really bring.</p>'}
    ${Object.entries(rates.scoutBuys || {}).map(([c, pct]) => `<div class="learnRow"><span><b>${esc(catById(c).label)}, in Scout</b><small>Pay up to ${esc(pct)}% of what it sells for</small></span><button type="button" class="btn ghost" data-drop-scout="${esc(c)}">Forget</button></div>`).join('')}
    ${Object.keys(rates.itemBuys || {}).length ? `<h3>Buy rates you set by item</h3>${Object.entries(rates.itemBuys).map(([id, pct]) => `<div class="learnRow"><span><b>${esc(itemById(id)?.item?.name || id)}</b><small>Pay up to ${esc(pct)}% of what it sells for</small></span><button type="button" class="btn ghost" data-drop-rate="${esc(id)}">Forget</button></div>`).join('')}` : ''}
    <h3>Names you fixed</h3>
    ${names.length + types.length ? names.slice(0, 30).map(l => `<div class="learnRow"><span><b>${esc(l.right.name)}</b><small>It read: ${esc(l.read.name)}${l.times > 1 ? ' · ' + l.times + ' times' : ''}</small></span><button type="button" class="btn ghost" data-forget="${esc(l.id)}">Forget</button></div>`).join('') + types.slice(0, 30).map(l => `<div class="learnRow"><span><b>${esc(l.name)}</b><small>Item type: ${esc(l.catId ? catById(l.catId).label : '')}</small></span><button type="button" class="btn ghost" data-forget="${esc(l.id)}">Forget</button></div>`).join('') : '<p class="hint">Nothing yet. Fix a name or item type once and it remembers.</p>'}
    ${r.total ? `<h3>When the two AIs disagreed</h3><p class="hint">OpenAI was right ${r.OpenAI} of ${r.total}. Claude was right ${r.Claude} of ${r.total}.</p>` : ''}</div>`;
}
