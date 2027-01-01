/* Instant search across the 559-row book, the catalog, and the walk-in
   price book. Picking a row always replaces the box with that row's
   name. "kitchen aid" is KitchenAid before anything else looks at it,
   so the leftover "aid" never gets glued on as a model. */

import { CATALOG, PRICEBOOK, ITEM_SYN, BOOK_SYN, catForRef, itemById, isFirearm } from "./catalog.js";
import { soldCountFromNote } from "./pricing.js";

const ALIAS = [
  [/\bkitchen\s*aid\b/g, "kitchenaid"],
  [/\bkitchenaid\b/g, "kitchenaid"]
];

export function norm(s) {
  let t = String(s || "").toLowerCase()
    .replace(/[—–’']/g, " ")
    .replace(/[^a-z0-9.&\/+\- ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  for (const [re, to] of ALIAS) t = t.replace(re, to);
  return t;
}

export function words(s) {
  return Array.from(new Set(
    norm(s).replace(/[\/\-]/g, " ").split(" ")
      .map((w) => w.replace(/^\.+|\.+$/g, ""))
      .filter((w) => w && (w.length > 1 || /\d/.test(w)))
  ));
}

function lev(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const m = a.length, n = b.length;
  const row = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= n; j++) {
      const cur = row[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + cost);
      prev = cur;
    }
  }
  return row[n];
}

function tokenScore(qw, hayWords, hay) {
  let score = 0;
  for (const q of qw) {
    if (hay.includes(q)) { score += q.length >= 4 ? 8 : 5; continue; }
    let best = 99;
    for (const h of hayWords) {
      if (h.startsWith(q) || q.startsWith(h) && h.length >= 3) { best = 0; break; }
      if (q.length >= 4 && h.length >= 4) best = Math.min(best, lev(q, h));
    }
    if (best === 0) score += 4;
    else if (best === 1 && q.length >= 5) score += 2;
    else return -1;
  }
  return score;
}

export function bookRows(prices) {
  const rows = (prices && prices.rows) || [];
  return rows.map((r) => {
    const ref = String(r[1] || "");
    const cat = catForRef(ref);
    const found = itemById(ref.split("|")[0]);
    return {
      kind: "model",
      id: "m:" + r[0],
      bookId: r[0],
      ref,
      itemId: found ? found.item.id : ref.split("|")[0],
      catId: cat.id,
      catLabel: cat.label,
      name: r[2],
      lo: Number(r[3]) || 0,
      hi: Number(r[4]) || 0,
      conf: r[5] || "",
      date: r[6] || "",
      url: r[7] || "",
      note: r[8] || "",
      n: soldCountFromNote(r[8] || ""),
      liq: found ? found.item.liq : "normal",
      hay: norm(r[2] + " " + cat.label)
    };
  });
}

export function catalogEntries() {
  const out = [];
  CATALOG.forEach((c) => c.items.forEach((it) => {
    out.push({
      kind: "item",
      id: "i:" + it.id,
      itemId: it.id,
      ref: it.id,
      catId: c.id,
      catLabel: c.label,
      name: it.name,
      value: it.value,
      liq: it.liq,
      lo: 0, hi: 0, date: "", url: "", conf: "", note: "",
      hay: norm(it.name + " " + (ITEM_SYN[it.id] || "") + " " + c.label)
    });
  }));
  PRICEBOOK.forEach((e) => {
    const cat = catForRef(e[2]);
    out.push({
      kind: "book",
      id: "b:" + e[0],
      itemId: "",
      ref: e[0],
      catId: e[2],
      catLabel: cat.label,
      name: e[0],
      value: e[1],
      liq: e[3] || "normal",
      lo: 0, hi: 0, date: "", url: "", conf: "", note: "",
      hay: norm(e[0] + " " + (BOOK_SYN[e[0]] || "") + " " + cat.label)
    });
  });
  CATALOG.forEach((c) => {
    out.push({
      kind: "cat",
      id: "c:" + c.id,
      itemId: "",
      ref: c.id,
      catId: c.id,
      catLabel: c.label,
      name: c.label,
      value: 0,
      liq: "normal",
      lo: 0, hi: 0, date: "",
      hay: norm(c.label)
    });
  });
  return out;
}

// Directory entries only suggest names. No price or rate belongs to a maker.
const additionalAR = [
  "Franklin Armory","Adams Arms","Alexander Arms","Alex Pro Firearms|APF","Andro Corp Industries|Andro Corp|ACI",
  "ArmaLite|Arma Lite","Ballistic Advantage","Barrett","Battle Arms Development|BAD",
  "Black Rain Ordnance|BRO","Blackout Defense",
  "Caracal","Centurion Arms","Christensen Arms","Cobalt Kinetics","Core15|Core 15",
  "Del-Ton|Del Ton|Delton|DTI","DPMS|Panther Arms|DPMS Panther Arms","DS Arms|DSA",
  "DRD Tactical","Eagle Arms","F-1 Firearms|F1 Firearms","Faxon Firearms|Faxon",
  "Fulton Armory","Grey Ghost Precision|GGP","Great Lakes Firearms|GLFA|Great Lakes Firearms and Ammunition",
  "Griffin Armament","Harrington & Richardson|H&R","HM Defense","JP Enterprises|JP Rifles",
  "Kaiser US","KE Arms","LaRue Tactical|LaRue","Lancer Systems",
  "Les Baer","Lone Star Armory","Matrix Arms","Midwest Industries",
  "Nemo Arms","New Frontier Armory|NFA","Nordic Components","Olympic Arms",
  "Patriot Ordnance Factory|POF|POF USA|POF-USA","Plum Crazy","Primary Weapons Systems|PWS",
  "Pro2A Tactical","Q LLC","Rainier Arms","Radian Weapons|Radian","Rise Armament",
  "Roam","San Tan Tactical","Schmeisser","Seekins Precision|Seekins",
  "Sharps Bros","Sionics Weapon Systems|Sionics","Sons of Liberty Gun Works|SOLGW",
  "Spike's Tactical|Spikes Tactical|Spikes","Standard Manufacturing",
  "Tactical Edge","Troy Industries|Troy","Type-A Rifles|BG Defense",
  "V Seven","VLTOR","War Sport","White Oak Armament","Wilson Combat",
  "Yankee Hill Machine|YHM","ZEV Technologies|ZEV","ZRODelta"
];
const directory = [
  ...additionalAR,
  "Rock River Arms|RRA|Rock River", "Palmetto State Armory|PSA|Palmetto State|Palmetto State Armoury",
  "Primary Arms|PA Optics|Primary Arms Optics", "Smith & Wesson|S&W|Smith and Wesson|Smith Wesson",
  "Springfield Armory|Springfield", "Heckler & Koch|HK|H&K|Heckler and Koch",
  "Sig Sauer|Sig|SigSauer", "Fabrique Nationale|FN|FN America", "Rock Island Armory|RIA",
  "Daniel Defense|DD", "Bravo Company Manufacturing|BCM|Bravo Company", "Lewis Machine & Tool|LMT",
  "Aero Precision|Aero", "Anderson Manufacturing|Anderson", "Diamondback Firearms|DB Firearms",
  "Savage Arms|Savage", "Henry Repeating Arms|Henry", "Ruger|Sturm Ruger", "Thompson/Center|T/C",
  "American Tactical|ATI", "Kel-Tec|KelTec", "Hi-Point|Hi Point", "CZ|CZ USA", "Wilson Combat",
  "Bear Creek Arsenal|BCA", "Radical Firearms", "Stag Arms", "Bushmaster", "Windham Weaponry",
  "Geissele", "Noveske", "LWRC|LWRC International|LWRCI", "CMMG", "Knight's Armament|KAC", "IWI", "Century Arms",
  "Zastava", "Arsenal", "Bergara", "Christensen Arms", "Weatherby", "Howa", "Sako", "Tikka",
  "Kimber","Colt","Browning","Winchester","Benelli","Beretta","Remington","Marlin","Mossberg",
  "Maverick","Glock","Taurus","Canik","Walther","Stoeger","CVA","SCCY","Tisas","Rossi","Heritage",
  "Stevens","Franchi","TriStar","Hatsan","Girsan","Bersa","Kahr","SAR USA",
  "North American Arms|NAA","Charter Arms","Chiappa","Uberti","Pedersoli","Traditions","Cimarron",
  "Bul Armory","Staccato","Shadow Systems","GForce Arms","B&T","Derya","Bond Arms",
  "Vortex|Vortex Optics","Leupold","Holosun","Trijicon","EOTech","Aimpoint","Burris","Bushnell",
  "Athlon Optics","Nightforce","Swampfox","Steiner","Zeiss","Swarovski Optik","Nikon","Simmons",
  "UTG","Sightmark","Vector Optics","Meprolight","Crimson Trace","Hawke","Arken Optics"
];
export const manufacturers = [...new Set(directory)].map(entry => {
  const [name,...aliases] = entry.split("|");
  return {name,keys:[name,...aliases].map(norm)};
});

/* The brand a typed name starts with, as it was typed. */
const COMMON = "craftsman kobalt dewalt milwaukee ryobi makita bosch ridgid porter-cable metabo skil hercules bauer stihl husqvarna honda generac apple samsung sony lg jbl bose microsoft nintendo dell hp lenovo asus acer canon nikon gopro garmin fender gibson yamaha ibanez martin taylor kitchenaid ninja dyson turtlebox yeti coleman penn shimano".split(" ");
export function brandIn(name) {
  const typed = String(name || "").trim(), n = norm(typed);
  const key = [...manufacturers.flatMap(m => m.keys), ...COMMON].filter(k => n === k || n.startsWith(k + " ")).sort((a,b) => b.length - a.length)[0];
  return key ? typed.split(/\s+/).slice(0, key.split(" ").length).join(" ") : "";
}

const arNames = new Set([
  ...additionalAR.map(entry=>entry.split("|")[0]),
  "Rock River Arms","Palmetto State Armory","Smith & Wesson","Springfield Armory","Heckler & Koch",
  "Sig Sauer","Fabrique Nationale","Daniel Defense","Bravo Company Manufacturing","Lewis Machine & Tool",
  "Aero Precision","Anderson Manufacturing","Diamondback Firearms","Savage Arms","Ruger","American Tactical",
  "Bear Creek Arsenal","Radical Firearms","Stag Arms","Bushmaster","Windham Weaponry","Geissele","Noveske",
  "LWRC","CMMG","Knight's Armament","IWI","Colt","Mossberg","Remington"
]);
export const arMakers = manufacturers.filter(m=>arNames.has(m.name)).sort((a,b)=>a.name.localeCompare(b.name));

function makerHits(raw, q, index) {
  if (/\bar[ -]?15\b/i.test(raw)) {
    const term = raw.replace(/\bar[ -]?15\b/i," ").trim().replace(/\s+/g," ");
    const hits = arMakers.flatMap(m=>{
      const key = m.keys.find(k=>norm(term)===k || norm(term).startsWith(k+" "));
      if (!key && !m.keys.some(k=>k.startsWith(norm(term)))) return [];
      const tail = key ? term.split(" ").slice(key.split(" ").length).join(" ") : "";
      return [{kind:"maker",id:"ar:"+m.name,maker:m.name,name:[m.name,"AR-15",tail].filter(Boolean).join(" "),tail,ar:true,exact:!!key}];
    });
    hits.sort((a,b)=>Number(b.exact)-Number(a.exact));
    if (!term || !hits.length) hits.unshift({kind:"maker",id:"ar:all",maker:term,name:"Browse AR-15 manufacturers",ar:true,tail:"",exact:true});
    return hits;
  }
  if (q.length < 2) return [];
  const hits = [];
  for (const maker of manufacturers) {
    const key = maker.keys.find(k => q === k || q.startsWith(k+" "));
    if (!key && !(q.length >= 3 && maker.keys.some(k => k.startsWith(q)))) continue;
    const tail = key ? raw.trim().replace(/\s+/g," ").split(" ").slice(key.split(" ").length).join(" ") : "";
    const name = [maker.name,tail].filter(Boolean).join(" ");
    const match = tail && index.find(r=>r.kind==="model" && norm(r.name)===norm(name));
    if (match) {
      if (norm(name)!==q) hits.push({...match,exact:true,maker:maker.name});
      continue;
    }
    hits.push({kind:"maker",id:"maker:"+maker.name,name,maker:maker.name,tail,exact:!!key});
  }
  return hits.sort((a,b)=>Number(b.exact)-Number(a.exact) || b.maker.length-a.maker.length);
}

export function buildIndex(prices) {
  const rows = bookRows(prices).concat(catalogEntries());
  const brands = ["Craftsman","Kobalt","DeWalt","Milwaukee","Ryobi","Makita","Bosch","Ridgid","Porter Cable","Metabo","Skil","Hercules","Bauer","Black & Decker"];
  const types = ["drill","impact driver","impact wrench","chop saw","miter saw","table saw","circular saw","reciprocating saw","jigsaw","drill press","angle grinder","router","shop vac","torque wrench","socket set","bench grinder","tile saw","laser level","finish nail gun","band saw"];
  for (const type of types) {
    const base = rows.find(r => r.catId === "tools" && r.value && (type === "drill" || type === "impact driver" ? r.itemId === "t1" : r.name.toLowerCase().includes(type)));
    if (!base) continue;
    for (const brand of brands) {
      const name = brand + " " + type;
      if (rows.some(r => norm(r.name) === norm(name))) continue;
      rows.push({...base, name, hay:norm(name), id:"tool:"+name, note:"General tool estimate. Check sold listings for the model and included accessories."});
    }
  }
  return rows;
}

export function search(query, index, limit) {
  const q = norm(query);
  if (!q) return [];
  const qw = words(q);
  if (!qw.length) return [];
  const cap = limit || 12;
  const scored = [];
  for (const row of index) {
    if (row.kind === "cat") continue;
    const hayWords = words(row.hay);
    let s = tokenScore(qw, hayWords, row.hay);
    if (s < 0) continue;
    if (row.hay === q || norm(row.name) === q) s += 40;
    else if (norm(row.name).startsWith(q) || row.hay.startsWith(q)) s += 18;
    if (row.kind === "model") s += 6;
    if (q === "kitchenaid" && /kitchenaid|stand mixer/i.test(row.name + " " + row.hay)) s += 30;
    scored.push({ row, s });
  }
  scored.sort((a, b) => b.s - a.s || a.row.name.localeCompare(b.row.name));
  const seen = new Set();
  const out = [];
  for (const x of scored) {
    const key = x.row.kind + ":" + x.row.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(x.row);
    if (out.length >= cap) break;
  }
  const makers = makerHits(String(query),q,index);
  if (makers.length && makers[0].exact && !out.some(r => norm(r.name)===q)) {
    const pos = makers[0].tail && out.some(r => r.kind === "model" && norm(r.name).startsWith(q)) ? 1 : 0;
    out.splice(pos,0,makers.shift());
  }
  return out.concat(makers).slice(0,cap);
}

export function pickName(row) {
  return row && row.name ? String(row.name) : "";
}

/* Query the live lookup should send. Never a leftover fragment. */
export function lookupQuery(sel, typed) {
  if (!sel) return String(typed || "").trim();
  const model = String(sel.model || "").trim();
  const name = String(sel.name || "").trim();
  if (/kitchenaid/i.test(name) || /stand mixer/i.test(name)) {
    return model ? ("KitchenAid " + model + " stand mixer") : "KitchenAid stand mixer";
  }
  if (model && name.toLowerCase().indexOf(model.toLowerCase()) < 0) return name + " " + model;
  return name;
}

export function gunSearchQuery(sel) {
  return lookupQuery(sel, sel && sel.name);
}

/* GunWatcher drops the slash in 10/22 and lands on Mark IV pistols. 1022
   is the name that actually returns 10/22 sold prices. Measured 24 Dec
   2026: itemName=ruger+10%2F22 came back as Mark IV, itemName=ruger+1022
   came back as 10/22 carbines. */
export function gunWatcherQuery(q) {
  return String(q || "").replace(/\b10\s*\/\s*22\b/gi, "1022");
}

export { isFirearm };

export function gunWatcherUrl(sel) {
  const model = String(sel && sel.model || "").trim();
  const book = String(sel && sel.url || "");
  if (!model && /gunwatcher\.com/i.test(book)) return book;
  const q = gunWatcherQuery(gunSearchQuery(sel));
  return "https://gunwatcher.com/gun-value-sold-information/market-price?itemName="
    + encodeURIComponent(q).replace(/%20/g, "+");
}

export function gunBrokerUrl(sel) {
  const q = gunSearchQuery(sel);
  return "https://www.gunbroker.com/All/search/completed?Keywords=" + encodeURIComponent(q);
}

/* TrueGunValue has no GET search. The SEARCH button writes a path:
     category + "/" + encodeURIComponent(term)
       .replace(/%20/g, "-").replace(/%2F/g, "-")
       + "/price-historical-value"
   Measured 24 Dec 2026 in site.min.js, then opened:
     rifle/Ruger-10-22          used avg $363.02, 7698 sold
     rifle/Ruger-10-22-Takedown used avg $438.89
     pistol/Glock-19            used avg $440.43
     shotgun/Remington-870-Express used avg $411.44
   A raw slash 404s: rifle/ruger-10/22. rifle/ruger-1022 is a different
   thin record (used $273.92, 296 sold). The wrong category still returns
   200: pistol/ruger-10-22 is a pistol page of Mark IV guns, the same
   mix-up GunWatcher makes with a bare 10/22. */
const TGV_KIND = {
  g1: "shotgun", g2: "shotgun",
  g3: "rifle", g4: "rifle", g5: "rifle", g6: "rifle", g9: "rifle", g10: "rifle",
  g7: "pistol", g8: "pistol"
};

export function trueGunValueKind(sel) {
  const id = String(sel && sel.itemId || "");
  if (TGV_KIND[id]) return TGV_KIND[id];
  const n = String(sel && sel.name || "");
  if (/\b(shotgun|scattergun)\b/i.test(n)) return "shotgun";
  if (/\b(pistol|revolver|handgun|derringer)\b/i.test(n)) return "pistol";
  return "rifle";
}

export function trueGunValueSlug(q) {
  return encodeURIComponent(String(q || "").trim())
    .replace(/%20/g, "-")
    .replace(/%2F/g, "-");
}

/* A typed caliber is a filter, not a different TrueGunValue page.
   Browning-A5-12-ga is not a record. Takedown still is. */
export function isCaliberLike(raw) {
  const s = String(raw || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (/\bgen(?:eration)?[\s.-]*(ii|i|[12])\b/.test(s)) return true;
  if (/^\.?30\s*[-–—]?\s*(06|30)$/.test(s)) return true;
  if (!s) return false;
  if (/^\d+\s*(?:ga|g|gauge)$/.test(s)) return true;
  if (/^\d+\s*mm$/.test(s) || /^\d+mm$/.test(s)) return true;
  if (/^(?:\.?\d+\s*)?(?:lr|acp)$/.test(s) || /^\.?\d+\s*lr$/.test(s)) return true;
  if (/sweet\s*(?:sixteen|16)/.test(s) || s === "stainless") return true;
  if (/^\.?\d{2,3}(?:\s*(?:acp|win|wsm|special|magnum|blackout|creedmoor))?$/.test(s)) return true;
  if (/^\.\d+/.test(s)) return true;
  return false;
}

export function gunLookupQuery(sel) {
  const name = String(sel && sel.name || "").trim();
  const model = String(sel && sel.model || "").trim();
  if (/Super Black Eagle/i.test(name) && /^(?:sbe|super black eagle)[ -]*(?:original|i{1,3}|[123])$/i.test(model)) return name;
  if (model && !isCaliberLike(model) && name.toLowerCase().indexOf(model.toLowerCase()) < 0) {
    return name + " " + model;
  }
  return name;
}

export function trueGunValueUrl(sel) {
  const q = isFirearm(sel) ? gunLookupQuery(sel) : gunSearchQuery(sel);
  const kind = trueGunValueKind(sel);
  return "https://truegunvalue.com/" + kind + "/" + trueGunValueSlug(q)
    + "/price-historical-value";
}
