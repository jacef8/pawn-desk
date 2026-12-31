import { fetchSold, summarize } from "./api.js";

export function alternatives(q) {
  const pairs = [
    [/\bchop\s*saw\b/i, ["miter saw","compound miter saw"]],
    [/\b(?:compound )?mit(?:er|re) saw\b/i, ["miter saw","chop saw"]],
    [/\bsawzall\b/i, ["reciprocating saw"]],
    [/\bshop vac\b/i, ["wet dry vacuum"]],
    [/\bweed eater\b/i, ["string trimmer"]],
    [/\bdrill\b/i, ["drill driver","cordless drill"]],
    [/\bskill saw\b/i, ["circular saw"]]
  ];
  for (const [pattern,terms] of pairs) if (pattern.test(q))
    return terms.map(t=>q.replace(pattern,t)).filter(t=>t.toLowerCase()!==q.toLowerCase());
  return [];
}

export function model(title) {
  const clean=title.replace(/\b\d+\s*(?:v|volts?|watts?|w|amps?|rpm)\b/gi," ");
  const codes=clean.match(/\b(?:[a-z]{1,6}-?\d{3,6}[a-z]{0,3}(?:-\d{1,3})?|[a-z]{1,5} \d{3,5}[a-z]{1,3}(?:-\d{1,3})?|\d{3,4}-\d{2}|\d{3}\.\d{5,7}|\d{6,8})\b/gi) || [];
  return (codes.find(c=>!/^TDW\d/i.test(c)) || "").toUpperCase();
}

export function exactQuery(term, code) {
  const brand=term.match(/^(?:kobalt|craftsman|dewalt|makita|milwaukee|bosch|ryobi|ridgid|metabo|skil|hercules|bauer|porter cable|black & decker)\b/i);
  return brand ? brand[0]+" "+code : code;
}

export async function research(q, valid, progress, exact=null) {
  const groups = [];
  for (const term of (exact ? [exactQuery(q,exact.code)] : [q,...alternatives(q)])) {
    if (!valid()) return;
    progress(term);
    const get = async via => {
      try {
        const found=await fetchSold(term,exact?.kind || term,via);
        return exact ? subset(found,exact.code) : found;
      }
      catch(e) { return {error:e.code || "unavailable",listings:[],excluded:[],n:0}; }
    };
    const [sold,active] = await Promise.all([get("soldcomps"),get("browse")]);
    groups.push({term,sold,active});
    if (sold.error==="bad_token" || (term === q && sold.n >= 4)) break;
  }
  const best = groups.reduce((a,b)=>b.sold.n>a.sold.n || (b.sold.n===a.sold.n && b.active.n>a.active.n) ? b:a);
  return {exact,groups, index:groups.indexOf(best), tab:best.sold.n?"sold":"active", filter:""};
}

export function subset(result, code) {
  if (!code) return result;
  const pattern=code.toUpperCase().split(/[^A-Z0-9]+/).join("[ .-]*");
  const re=new RegExp("(?:^|[^A-Z0-9])"+pattern+"(?![A-Z0-9])","i");
  const matches = c=>re.test(c.title);
  return summarize(result.listings.filter(matches),{...result,excluded:result.excluded.concat(
    result.listings.filter(c=>!matches(c)).map(c=>({...c,reason:"Selected model code missing"})))});
}

export function marketHTML(m, applied, esc) {
  if (!m) return "";
  const group=m.groups[m.index];
  const sold=subset(group.sold,m.filter), active=subset(group.active,m.filter);
  const current=m.tab==="sold"?sold:active;
  const priced=applied===group.sold || (applied?.query===group.term && (applied?.filter || "")===m.filter);
  const rows=current.listings.map((c,i)=>{
    const code=model(c.title);
    const tag=m.tab==="sold"?"Sold":c.auction?"Current bid":"Asking";
    return `<article class="marketItem">
      ${c.img?`<button type="button" data-photo="${i}" aria-label="Enlarge photo ${i+1}"><img loading="lazy" referrerpolicy="no-referrer" src="${esc(c.img)}" alt="Listing photo"></button>`:'<small>No photo</small>'}
      <div><strong>${tag} $${c.price.toFixed(2)}</strong>${priced && m.tab==="sold"?" · Included":""}
        ${code?`<button class="modelPick" type="button" data-code="${esc(code)}">Search ${esc(code)}</button>`:""}
        <div>${esc(c.title)}</div><small>${esc([c.condition,c.date].filter(Boolean).join(" · "))}</small>
      </div></article>`;
  }).join("");
  return `<section class="market">
    <b>eBay comparisons</b>
    ${m.exact?.original?`<button type="button" id="backMarket" class="modelPick">← All models</button>`:""}
    ${m.groups.length>1?'<p class="hint">Few exact sales. Check the item type or model before using related results.</p>':""}
    <div class="marketTabs">${m.groups.map((g,i)=>`<button type="button" data-group="${i}" aria-pressed="${i===m.index}">${esc(g.term)} · ${g.sold.error?"—":g.sold.n} sold</button>`).join("")}</div>
    <div class="marketTabs">${[["sold","Sold · 90 days",sold],["active","Active",active]].map(([id,label,r])=>`<button type="button" data-market="${id}" aria-pressed="${m.tab===id}">${label} (${r.error?"—":r.n})</button>`).join("")}</div>

    <p class="hint">${current.error?"Search unavailable. Try again.":m.tab==="active"?"Used listings · Asking prices and bids are for reference only.":sold.n?`Median $${sold.mid.toFixed(2)} · ${priced?"Used for pricing":m.exact?"Reference only.":sold.n<4?"Reference only. Four sales required.":"Review before applying"}`:"No matching used sales."}</p>
    ${!priced && sold.n>=4 && m.tab==="sold"?'<button type="button" class="btn accent" id="applyMarket">Use these sold prices</button>':""}
    <div class="marketRows">${rows || (current.error?"":"No listings in this group.")}</div>
    ${current.excluded.length?`<details><summary>Excluded (${current.excluded.length})</summary>${current.excluded.map(c=>`<p><b>${esc(c.reason)}</b> · ${esc(c.title)}</p>`).join("")}</details>`:""}
    <dialog id="marketPhoto"><form method="dialog"><button class="btn ghost">Close photo</button></form><img alt="Listing photo"><p></p></dialog>
  </section>`;
}
