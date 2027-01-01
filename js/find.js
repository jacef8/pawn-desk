/* The first screen: take a photo, or type a name and pick it from the list.
   Starts an item in scan.js. Nothing here looks anything up by itself. */
import { money, freshness } from './pricing.js';
import { arMakers, search, isFirearm, trueGunValueKind } from './search.js';
import { camera, lookUpName, pickRow, unlisted } from './scan.js';

let state, render, esc;
const $ = id => document.getElementById(id);
export function setupFind(tools) { ({ state, render, esc } = tools); }

const price = h => h.lo && h.hi ? money(h.lo) + ' to ' + money(h.hi) : h.value ? 'about ' + money(h.value) : '';
function hitHTML(h) {
  const say = h.kind === 'maker' ? ['Pick the type and model'] : [h.catLabel, price(h), h.kind === 'model' ? freshness(h).id === 'fresh' ? 'checked lately' : 'older price' : ''];
  return `<button type="button" class="pickRow" data-pick="${esc(h.id)}"><b>${esc(h.name)}</b><small>${esc(say.filter(Boolean).join(' · '))}</small></button>`;
}
function hitsHTML() {
  const typed = state.q.trim();
  if (typed.length < 2) return '';
  return state.hits.map(hitHTML).join('') + (typed.length > 2 ? `<button type="button" class="pickRow look" id="lookUp"><b>Look up “${esc(typed)}”</b><small>Searches eBay sales and stores now</small></button>` : '');
}

const TYPES = [['Rifle','g10'],['Pistol','g7'],['Shotgun','g2'],['Optic','h1']];
function makerHelp(m) {
  return m.ar || /^ar[ -]?15$/i.test(m.tail.trim())
    ? 'AR-15 is a style, not a maker. Use the maker and model marked on the gun. If ' + (m.maker || 'the brand') + ' is only on the scope, pick Optic and price it by itself.'
    : 'Use the maker and model marked on the item.';
}
function makerHTML(m) {
  const ready = m.maker && m.tail.trim();
  return `<section class="sCard"><h3>Which one is it?</h3>
    ${m.ar ? `<label class="lbl" for="arDirectory">AR-15 makers<select id="arDirectory" class="num"><option value="">Pick one, or type it below</option>${arMakers.map(a => `<option${a.name === m.maker ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>` : ''}
    <div class="photoEdit"><label class="lbl">Maker<input class="num" id="makerName" value="${esc(m.maker)}"></label><label class="lbl">Model<input class="num" id="makerModel" value="${esc(m.tail)}"></label></div>
    <p class="hint" id="makerHelp">${esc(makerHelp(m))}</p>
    <div class="lineGrid makerTypes">${TYPES.map(([t], i) => `<button type="button" data-type="${i}" ${ready ? '' : 'disabled'}><b>${t}</b></button>`).join('')}</div>
    <div class="sButtons one makerBack"><button type="button" class="btn" id="makerBack">Back</button></div></section>`;
}

export function homeHTML(saved) {
  const start = state.maker ? makerHTML(state.maker) : `<section class="sCard scoutStart">
      <h2>What is it?</h2><p>Take a picture of the item, its label or its barcode.</p>
      <div class="sButtons one">${camera('Take photo')}<label class="btn photoUpload">Choose photos or video<input class="photoPick" id="photoFile" multiple type="file" accept="image/*,video/*" hidden></label></div>
      <form id="scoutSearch" class="scoutSearch"><label for="q">Type the name</label><input id="q" type="search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="Remington 870, KitchenAid, drill" value="${esc(state.q)}"><div id="hits" class="hitList">${hitsHTML()}</div></form>
    </section>`;
  return `<div class="scout scoutHome">${start}${saved}</div>`;
}

/* Things with a price first. A bare maker name goes under them. */
const ordered = hits => hits.some(h => h.ar) ? hits : [...hits.filter(h => h.kind !== 'maker'), ...hits.filter(h => h.kind === 'maker').slice(0, 2)];
const clear = () => { state.q = ''; state.hits = []; state.maker = null; };
function look() { const name = state.q.trim(); if (name.length < 3) return $('q').focus(); clear(); lookUpName(name); }
function choose(h) {
  if (h.kind === 'maker') { state.maker = { maker:h.maker || '', tail:h.tail || '', ar:!!h.ar }; render(); return ($('makerModel').value || !$('makerName').value ? $('makerName') : $('makerModel')).focus(); }
  clear(); pickRow(h);
}

export function wireHome() {
  const wireHits = () => {
    document.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { const h = state.hits.find(x => x.id === b.dataset.pick); if (h) choose(h); });
    if ($('lookUp')) $('lookUp').onclick = look;
  };
  wireHits();
  if ($('q')) {
    $('q').oninput = e => { state.q = e.target.value; state.hits = ordered(search(state.q, state.index, 9)); $('hits').innerHTML = hitsHTML(); wireHits(); };
    /* Enter takes an exact name from the list. Anything else gets looked up. */
    $('scoutSearch').onsubmit = e => { e.preventDefault(); const same = state.hits.find(h => h.kind !== 'maker' && h.name.toLowerCase() === state.q.trim().toLowerCase()); if (same) choose(same); else look(); };
  }
  const m = state.maker; if (!m) return;
  const sync = () => { m.maker = $('makerName').value.trim(); m.tail = $('makerModel').value; $('makerHelp').textContent = makerHelp(m);
    document.querySelectorAll('[data-type]').forEach(b => { b.disabled = !m.maker || !m.tail.trim(); }); };
  $('makerName').oninput = $('makerModel').oninput = sync;
  if ($('arDirectory')) $('arDirectory').onchange = e => { $('makerName').value = e.target.value; sync(); $('makerModel').focus(); };
  $('makerBack').onclick = () => { state.maker = null; render(); $('q').focus(); };
  document.querySelectorAll('[data-type]').forEach(b => b.onclick = () => {
    const itemId = m.ar && b.dataset.type === '0' ? 'g5' : TYPES[+b.dataset.type][1], name = m.maker + ' ' + m.tail.trim();
    const known = state.index.find(x => x.kind === 'model' && x.name.toLowerCase() === name.toLowerCase() && (itemId === 'h1' ? x.catId === 'hunt' : isFirearm(x) && trueGunValueKind(x) === trueGunValueKind({ itemId })));
    clear(); if (known) pickRow(known); else unlisted(m.maker, m.tail.trim(), itemId);
  });
}
