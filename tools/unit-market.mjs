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
assert.equal(model("Kobalt Sliding Miter Saw 120V 0857240"),"0857240");
assert.equal(model("Kobalt 12 inch Miter Saw 120V"),"");
assert.equal(model("Kobalt 10 in model SM1816LW"),"SM1816LW");
globalThis.fetch=async()=>Response.json({ok:true,basis:"asking",comps:[
  "Slide Bar Off Of A Kobalt SM3055LW Miter Saw","Kobalt Miter Saw Lever Lock Handle",
  "Ridgid Sliding Miter Saw","DeWalt Miter Saw And Kobalt Stand",
  "Kobalt SM1816LW Corded Miter Saw","Kobalt 12 inch miter saw and stand"
].map(what=>({what,price:50}))});
const {fetchSold}=await import("../js/api.js");
const active=await fetchSold("Kobalt miter saw","","browse");
assert.equal(active.n,2);
assert.equal(active.excluded.length,4);
const exactCalls=[];
globalThis.fetch=async (_,opts)=>{
  const {q,via}=JSON.parse(opts.body);
  exactCalls.push([q,via]);
  return Response.json({ok:true,basis:via==="browse"?"asking":"sold",comps:[
    {what:"Kobalt SM1816LW 10 inch miter saw",price:via==="browse"?990:190},
    {what:"Kobalt 1234567 saw SM1816LW",price:250},
    {what:"Kobalt SM1816LWX",price:50},
    {what:"Kobalt SM1816LW blade guard",price:10}
  ]});
};
const exact=await research("Kobalt miter saw",()=>true,()=>{},{code:"SM1816LW",kind:"Kobalt miter saw"});
assert.deepEqual(exactCalls,[["Kobalt SM1816LW","soldcomps"],["Kobalt SM1816LW","browse"]]);
assert.equal(exact.groups[0].sold.n,2);
assert.equal(exact.groups[0].sold.mid,220);
assert.equal(exact.groups[0].active.mid,620);
console.log("Exact searches, part removal, suffix rejection and sold median passed");
