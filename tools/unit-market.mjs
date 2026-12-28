import assert from "node:assert/strict";
import {research,subset,model,marketHTML} from "../js/market.js";
globalThis.localStorage={getItem:()=>null};
const calls=[];
globalThis.fetch=async (_,opts)=>{
  const {q,via}=JSON.parse(opts.body);
  calls.push({q,via});
  const active=via==="browse";
  const prices=active?[900]:q==="Kobalt miter saw"?[40,50,60,70,80]:[];
  return Response.json({ok:true,basis:active?"asking":"sold",comps:prices.map((price,i)=>({
    what:i?"Kobalt SM1816LW Miter Saw":"Kobalt KMS 0724B-03",price,img:"https://i.ebayimg.com/test.jpg"
  }))});
};
const m=await research("Kobalt chop saw",()=>true,()=>{});
assert.equal(calls.length,6);
assert.equal(m.index,1);
const g=m.groups[m.index];
assert.equal(g.sold.mid,60);
assert.equal(g.active.mid,900);
assert.equal(model(g.sold.listings[0].title),"KMS 0724B-03");
const subsetSales=subset(g.sold,"SM1816LW");
assert.equal(subsetSales.mid,65);
assert.equal(subsetSales.excluded.length,1);
assert.match(marketHTML(m,null,s=>s),/Enlarge photo/);
assert.equal((await research("Kobalt miter saw",()=>true,()=>{})).groups.length,1);
console.log("Related searches, separation, filtering and images passed");
