/* Small helpers for the photo screen that need no page, so they can be tested alone. */
export const tidy = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
export const isEbay = row => { try { return /(^|\.)ebay\.com$/.test(new URL(row.url).hostname); } catch { return false; } };
export function median(rows) {
  const p = rows.map(r => +r.price).sort((a, b) => a - b), n = p.length;
  return n ? (p[Math.floor((n - 1) / 2)] + p[Math.floor(n / 2)]) / 2 : 0;
}

/* Put a saved row back on the screen. Rows from Scout hold less than rows saved here. */
export function adoptSaved(p, row, typeFor) {
  const s = row.scan;
  p.fresh = p.saved = p.kept = true;
  p.asking = row.cost == null ? '' : String(row.cost);
  p.fees = String(row.fees || '0');
  const rows = (Array.isArray(row.rows) ? row.rows : []).filter(o => +o?.price > 0 && /^https:/.test(o.url || ''));
  p.offers = rows.map(o => ({ ...o, price:+o.price, sold_date:o.date || o.sold_date || '', variant_match:'exact', match_level:o.match_level || 'same_product' }));
  if (s?.item) {
    p.item = { ...p.item, ...s.item };
    Object.assign(p, { type:s.type || p.type, grade:s.grade || 'good', complete:s.complete || 'complete', units:s.units || 1, seen:s.seen || '', image:s.image || '', gun:s.gun || null, pick:s.pick || null, variant:s.variant || '' });
    if (+s.price > 0) { p.price = String(s.price); p.typed = true; }
  } else {
    /* Scout kept these on the row itself. */
    p.type = typeFor(p.item.name, row.category || '');
    if (row.grade) p.grade = row.grade;
    if (row.complete) p.complete = row.complete;
    if (+row.units > 1) p.units = +row.units;
    if (+row.expectedResale > 0 && row.sellingPriceEdited === true) { p.price = String(row.expectedResale); p.typed = true; }
  }
  p.item.reader_note = 'Saved ' + new Date(Number(row.time)).toLocaleDateString() + '. Check prices again before you buy.';
  return p;
}

/* ---------- telling a brand's products apart ----------
   "Turtlebox portable speaker" found Rangers, Gen 3s and a Grande and priced them as one thing.
   Listings name the product right after the brand, so that is where to look. */
const PLAIN = new Set(`portable waterproof outdoor outdoors audio bluetooth wireless loud rugged new nib bnib sealed brand oem genuine authentic original heavy duty premium
  professional deluxe electric cordless digital smart mini large small medium big the a an with for and in of by usb rechargeable limited edition special series model version item set kit lot used
  black white red blue green gray grey orange tan ivory brown silver gold pink purple yellow camo olive navy beige color colors all free shipping open box great good excellent condition
  mens womens men women unisex size pack pair inch`.split(/\s+/));
const plain = w => PLAIN.has(w) || PLAIN.has(w.replace(/s$/, ''));
const cap = w => /\d/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1);

function lineOf(title, brand, own) {
  const words = String(title).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ');
  let at = -1;
  for (let i = 0; i < words.length && at < 0; i++) for (let j = i + 1; j <= Math.min(words.length, i + 4); j++) if (words.slice(i, j).join('') === brand) { at = j; break; }
  if (at < 0) return '';
  for (let i = at; i < Math.min(words.length, at + 3); i++) {
    const w = words[i];
    if (/^(gen|generation|mark|mk)$/.test(w) && /^(\d+|i{1,3}|iv|v)$/.test(words[i + 1] || '')) return (w === 'generation' ? 'gen' : w) + ' ' + words[i + 1];
    if (plain(w) || own.has(w) || w.length < 2 || /^\d+(v|w|oz|qt|in|ft|gb|tb|lb|ah|mah)?$/.test(w)) continue;
    return w;
  }
  return '';
}

/* [{label, rows}] most common first. `rows` need a title; a price helps. */
export function productLines(rows, item) {
  const brand = tidy(item.brand); if (!brand) return [];
  const own = new Set(String(item.name || '').toLowerCase().split(/[^a-z0-9]+/));
  const groups = new Map(), loose = [];
  for (const row of rows) {
    const line = lineOf(row.title, brand, own);
    if (line) groups.set(line, [...(groups.get(line) || []), row]); else loose.push(row);
  }
  /* A one-off word, like a color name, gives way to a real line named later in the same title. */
  const real = [...groups].filter(([, r]) => r.length > 1).map(([l]) => l);
  for (const [line, list] of [...groups]) if (list.length === 1) {
    const better = real.find(l => tidy(list[0].title).includes(tidy(l)));
    if (better) { groups.get(better).push(list[0]); groups.delete(line); }
  }
  for (const row of loose) { const l = real.find(x => tidy(row.title).includes(brand) && (' ' + row.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ').includes(' ' + x + ' ')); if (l) groups.get(l).push(row); }
  return [...groups].map(([l, list]) => ({ label:l.split(' ').map(cap).join(' '), rows:list })).sort((a, b) => b.rows.length - a.rows.length);
}

/* Name it only on real evidence: a checked photo match, or a shape the AI knows that is also for sale. */
export function pickLine(lines, looks, matched) {
  const named = text => lines.filter(l => tidy(text).includes(tidy(l.label))).sort((a, b) => b.label.length - a.label.length)[0];
  const byPhoto = matched && named(matched), byShape = looks && named(looks);
  if (byPhoto && byShape && byPhoto !== byShape) return { guess:byPhoto.label };
  if (byPhoto) return { label:byPhoto.label, why:byShape ? 'Its shape and an online photo both match the ' + byPhoto.label + '.' : 'An online photo matches the ' + byPhoto.label + '.' };
  if (byShape) return byShape.rows.length > 1 ? { label:byShape.label, why:'Recognized as the ' + byShape.label + ' by its shape.' } : { guess:byShape.label };
  return {};
}

/* ---------- a title you can read at a glance ----------
   "Turtlebox Cub portable waterproof speaker Tan" is a sentence. Show "Turtlebox Cub",
   then "Portable waterproof speaker · Tan" under it. The full name still does the searching. */
const EXTRA = new Set('portable waterproof outdoor indoor bluetooth wireless rechargeable professional premium deluxe heavy-duty electric cordless digital rugged loud black white red blue green gray grey orange tan ivory brown silver gold pink purple yellow camo olive navy beige'.split(' '));
function drop(words, phrase) {
  const want = tidy(phrase); if (!want) return words;
  for (let i = 0; i < words.length; i++) for (let j = i + 1; j <= words.length; j++) {
    const got = tidy(words.slice(i, j).join(''));
    if (got === want) return [...words.slice(0, i), ...words.slice(j)];
    if (got.length >= want.length) break;
  }
  return words;
}
export function titleParts(item) {
  const name = String(item.name || '').trim(), brand = String(item.brand || '').trim(), model = String(item.model || '').trim(), size = String(item.size || '').trim();
  const up = s => s ? s[0].toUpperCase() + s.slice(1) : '';
  let [main, ...tail] = name.split(/\s+(?=with\s|including\s)|,\s+/);
  let words = drop(main.split(/\s+/).filter(Boolean), size);
  const join = bits => bits.map(s => up(s.trim())).filter(Boolean).join(' · ');
  if (model) {
    const head = tidy(model).startsWith(tidy(brand)) ? model : (brand + ' ' + model).trim();
    return { head, sub:join([drop(drop(words, brand), model).join(' '), size, ...tail]) };
  }
  const rest = drop(words, brand), keep = rest.filter(w => !EXTRA.has(w.toLowerCase())), cut = rest.filter(w => EXTRA.has(w.toLowerCase()));
  if (!brand || !keep.length) return { head:words.join(' ') || name, sub:join([size, ...tail]) };
  return { head:(brand + ' ' + keep.join(' ')).trim(), sub:join([cut.join(' ').toLowerCase(), size, ...tail]) };
}

/* Leave out prices nowhere near the rest: another currency, a strap, a case of twelve.
   Judged against the middle price, and only when there are enough to have a middle. */
export function sensible(rows, all = rows) {
  if (all.length < 4) return rows;
  const mid = median(all);
  return rows.filter(r => r.own || (+r.price <= mid * 2.5 && +r.price >= mid * .35));
}
