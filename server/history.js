let cached, pending;
async function series(symbol) {
  const res = await fetch("https://query1.finance.yahoo.com/v8/finance/chart/" + symbol + "%3DF?range=3mo&interval=1d", {signal:AbortSignal.timeout(8500)});
  if (!res.ok) throw Error("Chart unavailable");
  const data = (await res.json()).chart.result[0];
  const closes = data.indicators.quote[0].close;
  const rows = data.timestamp.flatMap((time,i) => {
    const price = closes[i];
    return price > 0 ? [[new Date(time*1000).toISOString().slice(0,10), +price.toFixed(3)]] : [];
  });
  if (rows.length < 2) throw Error("Missing history");
  return rows.slice(-32);
}
export async function metalHistory() {
  if (cached && Date.now()-cached.time < 3600000) return cached;
  if (!pending) pending = Promise.all([series("GC"),series("SI")])
    .then(([gold,silver]) => cached = {time:Date.now(),gold,silver})
    .finally(()=>{ pending = null; });
  return pending;
}
