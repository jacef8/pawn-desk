import { loadServer } from "./storage.js";
import { quote, money } from "./pricing.js";

export async function historyData() {
  for (const url of [loadServer().url.replace(/\/+$/, "") + "/metal-history", "./metal-closes.json"]) {
    try {
      const response = await fetch(url, {signal:AbortSignal.timeout(11000)});
      if (!response.ok) continue;
      const data = await response.json();
      if (data.gold?.length && data.silver?.length) return data;
    } catch {}
  }
  return {};
}

export function trend(data, metal) {
  if (!data) return "Loading 30-day trend…";
  const rows = (data[metal] || []).filter(([date,v]) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(v) && v>0);
  if (rows.length < 2) return "30-day history unavailable";
  const end = Date.parse(rows.at(-1)[0]);
  const points = rows.filter(([day]) => end-Date.parse(day) < 30*86400000);
  if (points.length < 2) return "Too few daily prices";
  const values = points.map(r=>r[1]);
  const lo = Math.min(...values), hi = Math.max(...values);
  const delta = 100*(values.at(-1)/values[0]-1);
  const color = metal === "gold" ? "#794500" : "#245475";
  const usd = n=>n.toLocaleString("en-US",{style:"currency",currency:"USD"});
  const path = points.map(([date,v])=>[
    5+590*(Date.parse(date)-Date.parse(points[0][0]))/(end-Date.parse(points[0][0])),
    94-84*(v-lo)/(hi-lo||1)
  ]);
  const line = path.map(p=>p.join(",")).join(" ");
  const stale = Date.now()-end > 5*86400000 ? "Historical data only · " : "";
  return `<div class="trendHead"><span>${stale}</span><b>30-day trend · ${metal} futures</b>
    <strong style="color:${color}">${delta>=0?"+":""}${delta.toFixed(2)}%</strong>
    <span>Low ${usd(lo)} · High ${usd(hi)}</span></div>
    <svg viewBox="0 0 600 104" preserveAspectRatio="none" role="img" aria-label="Daily ${metal} futures prices in USD per troy ounce">
      <path d="M5 10H595 M5 52H595 M5 94H595" stroke="currentColor" opacity=".14"/>
      <polygon points="5,100 ${line} 595,100" fill="${color}" opacity=".09"/>
      <polyline points="${line}" fill="none" stroke="${color}" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
      ${path.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="3" fill="${color}"><title>${points[i][0]} · ${usd(values[i])}</title></circle>`).join("")}
    </svg>
    <div class="trendHead hint"><span>${points[0][0]}</span><span>Yahoo Finance · ${metal==="gold"?"GC":"SI"}=F · USD/oz</span><span>${points.at(-1)[0]} · ${usd(values.at(-1))}</span></div>
    ${Date.now()-end>4*86400000?"<p>Saved history · latest market data unavailable</p>":""}`;
}

export function jewelryQuote(prices, costs, rates) {
  if (prices.some(v=>v!=="" && (!Number.isFinite(+v) || +v<=0))) return "Check each sold price.";
  const values = prices.map(Number).filter(v=>Number.isFinite(v)&&v>0).sort((a,b)=>a-b);
  if (!values.length) return "Enter a comparable sold price to start.";
  const median = (values[Math.floor(values.length/2)] + values[Math.floor((values.length-1)/2)])/2;
  if (!Number.isFinite(+costs) || +costs<0 || +costs>=median) return "Check costs against the resale price.";
  const net = median - Number(costs);
  const q = quote({catId:"jewel",customResale:net,cond:"good",complete:"complete",liq:"normal"},rates);
  return {values,median,net,q};
}

export function jewelryResult(prices,costs,rates) {
  const result = jewelryQuote(prices,costs,rates);
  if (typeof result === "string") return result;
  const {values,median,net,q} = result;
  return `<p>${values.length} comparable sale${values.length===1?"":"s"} · Median ${money(median)} · Net resale ${money(net)}</p>
    <b>${q.buyTooThin?"Margin too thin": "Buy "+money(q.buy)+" · Loan "+money(q.loan)}</b>
    <p class="hint">Uses your jewelry rates and margin limits. ${values.length<3?"Limited evidence. Check more sales.":""}</p>`;
}
