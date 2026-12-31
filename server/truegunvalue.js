/* Live TrueGunValue prices, read through Firecrawl.
 *
 * TrueGunValue is the used sold average the counter already opens by hand.
 * The site answers this host with a Cloudflare 403, so a browser on the
 * desk can see the page and this service cannot. Firecrawl can.
 *
 * Settings, from the host environment. Never in this file, never in the
 * repository, never on a phone:
 *   FIRECRAWL_API_KEY  — Firecrawl scrape key
 *
 * Repeat lookups of the same gun stay in memory for six hours so a clerk
 * checking 12 gauge and then 20 gauge does not burn a second credit.
 */

const FIRECRAWL = "https://api.firecrawl.dev/v2/scrape";
const CACHE_MS = 6 * 60 * 60 * 1000;
const cache = new Map();

export function gunCompsReady(env) {
  const key = env && env.FIRECRAWL_API_KEY && String(env.FIRECRAWL_API_KEY).trim();
  return { gunComps: !!key, gunSource: key ? "firecrawl" : undefined };
}

export function gunCacheClear() {
  cache.clear();
}

export function gunCacheSize() {
  return cache.size;
}

const moneyNum = (s) => {
  const n = Number(String(s || "").replace(/[$,]/g, ""));
  return n > 0 ? n : 0;
};

const KINDS = new Set(["rifle", "pistol", "shotgun"]);

export function trueGunValueKind(category, q) {
  const c = String(category || "").trim().toLowerCase();
  if (KINDS.has(c)) return c;
  const n = String(q || "");
  if (/\b(shotgun|scattergun|gauge|\d+\s*ga)\b/i.test(n)) return "shotgun";
  if (/\b(pistol|revolver|handgun|derringer)\b/i.test(n)) return "pistol";
  return "rifle";
}

export function trueGunValueSlug(q) {
  return encodeURIComponent(String(q || "").trim().replace(/\s+/g, " "))
    .replace(/%20/g, "-")
    .replace(/%2F/g, "-");
}

export function trueGunValueUrl(q, category) {
  const kind = trueGunValueKind(category, q);
  const slug = trueGunValueSlug(q);
  if (!slug) return "";
  return "https://truegunvalue.com/" + kind + "/" + slug + "/price-historical-value";
}

/* Gauge and caliber shorthands the counter actually types. */
function normalizeGeneration(text) {
  return text.replace(/\bgen(?:eration)?[\s.-]*(ii|i|[12])\b/gi,
    (_, n) => /^(ii|2)$/i.test(n) ? "gen 2" : "gen 1");
}

export function normalizeVariant(raw) {
  let s = normalizeGeneration(String(raw || "").trim().toLowerCase());
  if (!s) return "";
  s = s.replace(/[_/]+/g, " ").replace(/\s+/g, " ").trim();
  s = s.replace(/\bsweet\s*16\b/g, "sweet sixteen");
  const ga = s.match(/^(\d+)\s*(?:ga|g|gauge)$/);
  if (ga) return ga[1] + " gauge";
  const ga2 = s.match(/^(\d+)\s*ga(?:uge)?$/);
  if (ga2) return ga2[1] + " gauge";
  if (/^(\d+)\s*mm$/.test(s) || /^(\d+)mm$/.test(s)) {
    return s.replace(/\s+/g, "");
  }
  s = s.replace(/^\./, "");
  s = s.replace(/\b(\d+)\s*mm\b/g, "$1mm");
  s = s.replace(/\b(\d+)\s*(?:ga|gauge)\b/g, "$1 gauge");
  s = s.replace(/\b(\d+)\s*g\b/g, "$1 gauge");
  s = s.replace(/\b22\s*lr\b/g, "22 lr");
  s = s.replace(/\b45\s*acp\b/g, "45 acp");
  s = s.replace(/\b40\s*s\s*&?\s*w\b/g, "40 s&w");
  s = s.replace(/\b30\s*-?\s*06\b/g, "30-06");
  s = s.replace(/\b30\s*-?\s*30\b/g, "30-30");
  return s.replace(/\s+/g, " ").trim();
}

export function isCaliberLike(raw) {
  const n = normalizeVariant(raw);
  if (!n) return false;
  if (/\b\d+\s*gauge\b/.test(n)) return true;
  if (/\b\d+mm\b/.test(n)) return true;
  if (/\b(22 lr|45 acp|40 s&w|30-06|30-30|sweet sixteen|stainless)\b/.test(n)) return true;
  if (/^\d{2,3}$/.test(n) || /^\d\.\d+$/.test(n)) return true;
  if (/\b(lr|acp|win|wsm|creedmoor|blackout|special|magnum)\b/.test(n)) return true;
  return /^(9mm|10mm|40|45|357|38|380|308|223|243|270|300|22)$/.test(n);
}

function hayOf(sale) {
  return [sale.caliber, sale.title, sale.model].filter(Boolean).join(" ");
}

function variantNeedles(variant) {
  const n = normalizeVariant(variant);
  if (!n) return [];
  const out = new Set([n]);
  const ga = n.match(/^(\d+) gauge$/);
  if (ga) {
    out.add(ga[1] + " gauge");
    out.add(ga[1] + " ga");
    out.add(ga[1] + "ga");
    out.add(ga[1] + "g");
    out.add(ga[1] + "-gauge");
  }
  if (n === "sweet sixteen") {
    out.add("sweet sixteen");
    out.add("sweet 16");
    out.add("16 gauge");
    out.add("16 ga");
    out.add("16ga");
  }
  if (n === "9mm") { out.add("9mm"); out.add("9 mm"); out.add("9x19"); }
  if (n === "22 lr") { out.add("22 lr"); out.add("22lr"); out.add(".22 lr"); out.add(".22lr"); }
  if (n === "45 acp") { out.add("45 acp"); out.add("45acp"); out.add(".45 acp"); out.add(".45acp"); }
  if (/^\d+$/.test(n) || /^\d+\.\d+$/.test(n)) {
    out.add(n);
    out.add("." + n);
  }
  return [...out];
}

function hayNorm(s) {
  return String(s || "").toLowerCase()
    .replace(/[_/,]+/g, " ")
    .replace(/(\d+)\s*(?:ga|gauge)\b/g, "$1 gauge")
    .replace(/(\d+)\s*mm\b/g, "$1mm")
    .replace(/\s+/g, " ")
    .trim();
}

export function saleMatchesVariant(sale, variant) {
  const normalized = normalizeVariant(variant);
  const sbe = /\b(?:sbe|super black eagle)[ -]*(original|iii|ii|i|[123])\b/i;
  const generationOf = text => {
    const value = text.match(sbe)?.[1].toLowerCase();
    return ({original:"1",i:"1",ii:"2",iii:"3"})[value] || value;
  };
  if (generationOf(normalized)) {
    const title = [sale.title,sale.model].filter(Boolean).join(" ");
    if (generationOf(title)!==generationOf(normalized)) return false;
    const rest = normalized.replace(sbe,"").trim();
    return !rest || saleMatchesVariant(sale,rest);
  }
  const generation = normalized.match(/\bgen [12]\b/);
  if (generation) {
    const hay = normalizeGeneration(hayOf(sale));
    if (!new RegExp("\\b" + generation[0] + "\\b","i").test(hay)) return false;
    variant = normalized.replace(generation[0], "").replace(/^[ ,+]+|[ ,+]+$/g,"");
  }
  const needles = variantNeedles(variant);
  if (!needles.length) return true;
  const hay = hayNorm(hayOf(sale)).replace(/\b30\s*[-–]?\s*06\b/g,"30-06");
  return needles.some((nd) => {
    const n = hayNorm(nd);
    if (!n) return false;
    if (n.length <= 2) return new RegExp("(?:^|\\s|\\.)" + n.replace(".", "\\.") + "(?:\\s|$)", "i").test(hay);
    return hay.includes(n);
  });
}

function median(nums) {
  const a = nums.slice().sort((x, y) => x - y);
  if (!a.length) return 0;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

function makeOf(q) {
  const w = String(q || "").trim().split(/\s+/)[0] || "";
  return w.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

function isClone(sale, q) {
  const make = makeOf(q);
  const mfr = String(sale.manufacturer || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (make && mfr && mfr !== make) return true;
  if (/\bclone\b/i.test(sale.title || "") && make && mfr && mfr !== make) return true;
  if (/\bclone\b/i.test(sale.title || "") && make && !new RegExp("\\b" + make + "\\b", "i").test(sale.title || "")) return true;
  return false;
}

function field(block, name) {
  const re = new RegExp(name + ":\\s*([^|\\n]*)", "i");
  const m = String(block || "").match(re);
  return m ? m[1].replace(/<br\s*\/?>/gi, " ").replace(/\s+/g, " ").trim() : "";
}

function parseSoldDate(raw) {
  const m = String(raw || "").match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
  return m ? m[1] : String(raw || "").trim();
}

function parseRecentSales(md, q) {
  const src = String(md || "");
  const start = src.search(/^## Recently Sold\b/im);
  if (start < 0) return [];
  let rest = src.slice(start);
  const next = rest.slice(3).search(/\n## /);
  if (next >= 0) rest = rest.slice(0, next + 3);
  const sales = [];
  const tables = rest.split(/\n\|[^\n]*\|\n\|[^\n]*---/);
  for (let i = 1; i < tables.length; i++) {
    const before = tables[i - 1];
    const table = tables[i];
    const lines = before.split("\n").map((l) => l.trim()).filter(Boolean);
    let title = "";
    for (let j = lines.length - 1; j >= 0; j--) {
      const l = lines[j];
      if (/^[-*]/.test(l) || /^!\[/.test(l) || /^\[!\[/.test(l) || /^## /.test(l)) continue;
      title = l;
      break;
    }
    const price = moneyNum((table.match(/PRICE:\s*(?:<br\s*\/?>)?\s*\$?([\d,]+(?:\.\d+)?)/i) || [])[1]
      || (table.match(/\$([\d,]+(?:\.\d+)?)/) || [])[1]);
    if (!(price > 0) || !title) continue;
    // Only trust explicit venue fields in this sale's table.
    const venue = table.split(/\n\s*\n/)[0].match(/\|\s*(?:SOLD ON|MARKETPLACE|AUCTION SITE|SALE SITE):\s*([^|\n]+)/i);
    const marketplace = venue?.[1].replace(/<br\s*\/?>/gi,"").trim();
    const sale = {
      marketplace: marketplace && !/^(?:unknown|n\/a|none|-)$/i.test(marketplace) ? marketplace.slice(0,64) : undefined,
      title,
      price,
      condition: field(table, "CONDITION"),
      soldDate: parseSoldDate(field(table, "SOLD")),
      caliber: field(table, "CALIBER"),
      model: field(table, "MODEL"),
      barrelLength: field(table, "BARREL LENGTH"),
      location: field(table, "LOCATION"),
      manufacturer: field(table, "MANUFACTURER")
    };
    if (isClone(sale, q)) continue;
    sales.push(sale);
  }
  return sales;
}

function blockedMarkdown(md) {
  const t = String(md || "");
  if (t.trim().length < 80) return true;
  if (/just a moment|cf-browser-verification|attention required|captcha|access denied/i.test(t)
      && !/Private Party/i.test(t) && !/average price of \$/i.test(t)) return true;
  return false;
}

export function parseTrueGunValue(md, q) {
  const src = String(md || "").replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ");
  const usedNow = src.match(/and\s+\$([\d,]+(?:\.\d+)?)\s+used\b/i);
  const party = src.match(/Private Party\s*\|\s*\$([\d,]+(?:\.\d+)?)/i);
  const used12 = src.match(/12 month average price is[\s\S]{0,80}?and\s+\$([\d,]+(?:\.\d+)?)\s+used/i);
  const neu = src.match(/average price of\s+\$([\d,]+(?:\.\d+)?)\s+new/i);
  const trade = src.match(/Trade In\s*\|\s*\$([\d,]+(?:\.\d+)?)/i);
  const sold = src.match(/Sold\s*\\?\[(\d+)\\?\]/i);
  const usedAvg = moneyNum((usedNow && usedNow[1]) || (party && party[1]));
  const recentSales = parseRecentSales(src, q).map((s) => ({
    title: s.title,
    price: s.price,
    condition: s.condition,
    soldDate: s.soldDate,
    marketplace: s.marketplace,
    caliber: s.caliber,
    model: s.model,
    barrelLength: s.barrelLength,
    location: s.location
  }));
  return {
    usedAvg,
    used12mo: moneyNum(used12 && used12[1]),
    newAvg: moneyNum(neu && neu[1]),
    tradeIn: moneyNum(trade && trade[1]),
    soldCount: sold ? Number(sold[1]) : 0,
    recentSales
  };
}

export function applyVariantFilter(parsed, variant) {
  const used = (parsed.recentSales || []).filter((s) => !s.condition || /^used$/i.test(s.condition));
  const v = String(variant || "").trim();
  if (!v) {
    return {
      filterMatched: 0,
      filteredCount: 0,
      filteredAvg: 0,
      filteredMedian: 0,
      filteredRange: null,
      suggested: parsed.usedAvg || 0
    };
  }
  const hits = used.filter((s) => saleMatchesVariant(s, v) && s.price > 0);
  const prices = hits.map((s) => s.price);
  if (hits.length >= 2) {
    const mid = median(prices);
    return {
      filterMatched: hits.length,
      filteredCount: hits.length,
      filteredAvg: Math.round((prices.reduce((a, b) => a + b, 0) / prices.length) * 100) / 100,
      filteredMedian: Math.round(mid * 100) / 100,
      filteredRange: { lo: Math.min(...prices), hi: Math.max(...prices) },
      suggested: Math.round(mid * 100) / 100
    };
  }
  return {
    filterMatched: hits.length,
    filteredCount: hits.length,
    filteredAvg: 0,
    filteredMedian: 0,
    filteredRange: null,
    suggested: parsed.usedAvg || 0
  };
}

async function firecrawlScrape(url, key, proxy, fetchImpl, refresh) {
  const r = await fetchImpl(FIRECRAWL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + key
    },
    body: JSON.stringify({
      url,
      formats: ["markdown"],
      onlyMainContent: true,
      ...(refresh ? { maxAge: 0 } : {}),
      proxy
    })
  });
  let body = null;
  try { body = await r.json(); } catch (e) { body = null; }
  const md = body && body.data && (body.data.markdown || body.data.content) || "";
  return { ok: r.ok, status: r.status, markdown: String(md || ""), body };
}

function cacheGet(url) {
  const hit = cache.get(url);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_MS) { cache.delete(url); return null; }
  return hit.parsed;
}

function cacheSet(url, parsed) {
  cache.set(url, { at: Date.now(), parsed });
}

export async function gunCompsLookup({ q, category, variant, env, refresh = false, fetchImpl }) {
  const key = env && env.FIRECRAWL_API_KEY && String(env.FIRECRAWL_API_KEY).trim();
  if (!key) return { ok: false, code: "no_firecrawl_key", status: 501 };
  const query = String(q || "").trim().replace(/\s+/g, " ").slice(0, 120);
  if (!query) return { ok: false, code: "bad_request", status: 400 };
  const url = trueGunValueUrl(query, category);
  if (!url) return { ok: false, code: "bad_request", status: 400 };

  const fetchFn = fetchImpl || fetch;
  let parsed = refresh ? null : cacheGet(url);
  let cached = !!parsed;
  if (!parsed) {
    let got;
    try {
      got = await firecrawlScrape(url, key, "auto", fetchFn, refresh);
    } catch (e) {
      return { ok: false, code: "gun_comps_error", status: 502 };
    }
    if (!got.ok || blockedMarkdown(got.markdown)) {
      try {
        got = await firecrawlScrape(url, key, "stealth", fetchFn, refresh);
      } catch (e) {
        return { ok: false, code: "gun_comps_error", status: 502 };
      }
    }
    if (!got.ok) {
      const code = got.status === 401 || got.status === 403 ? "firecrawl_auth"
        : got.status === 429 ? "firecrawl_quota"
        : "gun_comps_error";
      return { ok: false, code, status: got.status === 429 ? 429 : 502 };
    }
    if (blockedMarkdown(got.markdown)) return { ok: false, code: "blocked", status: 502 };
    parsed = parseTrueGunValue(got.markdown, query);
    if (!(parsed.usedAvg > 0) && !(parsed.recentSales && parsed.recentSales.length)) {
      return { ok: false, code: "unreadable", status: 502 };
    }
    cacheSet(url, parsed);
    cached = false;
  }

  const filtered = applyVariantFilter(parsed, variant);
  return {
    ok: true,
    status: 200,
    source: "truegunvalue",
    via: "firecrawl",
    url,
    cached,
    q: query,
    category: trueGunValueKind(category, query),
    variant: String(variant || "").trim(),
    variantNorm: normalizeVariant(variant),
    usedAvg: parsed.usedAvg,
    used12mo: parsed.used12mo,
    newAvg: parsed.newAvg,
    tradeIn: parsed.tradeIn,
    soldCount: parsed.soldCount,
    recentSales: parsed.recentSales,
    filterMatched: filtered.filterMatched,
    filteredCount: filtered.filteredCount,
    filteredAvg: filtered.filteredAvg,
    filteredMedian: filtered.filteredMedian,
    filteredRange: filtered.filteredRange,
    suggested: filtered.suggested,
    at: new Date().toISOString()
  };
}
