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
    Object.assign(p, { type:s.type || p.type, grade:s.grade || 'good', complete:s.complete || 'complete', units:s.units || 1, seen:s.seen || '', image:s.image || '', gun:s.gun || null });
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
