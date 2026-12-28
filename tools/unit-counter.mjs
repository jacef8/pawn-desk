import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { search, buildIndex, lookupQuery } from "../js/search.js";
import { fetchSold } from "../js/api.js";
import { trend, jewelryResult } from "../js/metals.js";
const index = buildIndex(JSON.parse(readFileSync("prices.json")));
for (const q of ["Craftsman drill","Kobalt chop saw"]) {
  const hit = search(q,index,1)[0];
  assert.equal(hit.name,q);
  assert.equal(lookupQuery(hit),q);
}
const history = JSON.parse(readFileSync("metal-closes.json"));
for (const metal of ["gold","silver"]) {
  const html = trend(history,metal);
  assert.match(html,/polyline/);
  assert.ok(html.includes(history[metal].at(-1)[0]));
  assert.ok(!html.includes(history[metal][0][0]));
}
assert.match(jewelryResult([500,300,400],30,{}),/Net resale \$370/);
assert.match(jewelryResult([500],550,{}),/Check costs/);
globalThis.localStorage = {getItem:()=>null};
globalThis.fetch = async ()=> Response.json({ok:true,basis:"sold",comps:[
  {what:"Model B",price:60},{what:"Model C",price:80},{what:"Model A",price:40},{what:"Model D",price:100},{what:"Invalid",price:0}
]});
const sold = await fetchSold("Craftsman drill");
assert.equal(sold.mid,70);
assert.deepEqual(sold.listings.map(r=>r.title),["Model A","Model B","Model C","Model D"]);
console.log("Tool search, metal history, jewelry math, eBay evidence passed");
globalThis.fetch = async ()=>Response.json({ok:true,basis:"sold",comps:[
  {what:"Craftsman 20V Drill Driver",price:50},{what:"Craftsman Drill Bit Set",price:8},
  {what:"Craftsman Drill Index",price:9},{what:"Craftsman Drill Driver Attachment Only",price:10}
]});
const tools = await fetchSold("Craftsman drill");
assert.equal(tools.excluded.length,3);
assert.equal(tools.mid,50);
assert.equal((await fetchSold("drill bit set")).n,4);
