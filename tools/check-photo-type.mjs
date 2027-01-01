/* A photographed item must get the buy rate for what it is, not for something that shares a loose word.
   A Turtlebox speaker once priced as an old Game Boy, and a Dutch oven as a kitchen range. */
import assert from 'node:assert/strict';
import {classify,offer} from '../js/deal.js';
import {quote} from '../js/pricing.js';
import {CATALOG} from '../js/catalog.js';
for(const [name,cat,item] of [['Turtlebox Ranger portable speaker','elec','e6'],['Samsung 65 inch TV','elec','e1'],['HP laptop 15 inch','elec','e2'],
  ['Nintendo Game Boy Color','elec','e5d'],['Whirlpool gas range','appl','a1'],['Lodge Enameled Cast Iron Dutch Oven 6 Quart','appl',''],['Ooni Koda 2 pizza oven','appl',''],
  ['Portable power station 1000W','elec',''],['DeWalt DCD771 cordless drill','tools','t1'],['Remington 870 Express shotgun','guns','g1']])
  assert.equal(classify(name,cat).itemId,item,name);
/* Jace, Jan 1 2027: both tabs use Pawn Desk's own rates, set by type of item, not always double.
   So Scout and Price must give the same answer for the same thing, whatever is saved in Setup. */
const speaker={catId:'elec',itemId:'e6',liq:'normal',resale:115};
assert.equal(offer(speaker).buy,30);
assert.match(offer(speaker).why,/^30% from Setup, less 5/);
assert.ok(offer(speaker,{buys:{elec:60}}).buy>30);
assert.equal(offer(speaker,{scoutPays:'double',scoutBuys:{elec:50}}).buy,30,'an old Scout-only setting is ignored');
assert.equal(offer(speaker,{itemBuys:{e6:35}}).buy,40);
assert.equal(new Set(['guns','elec','jewel','tools','fit'].map(catId=>offer({catId,resale:400}).buy)).size,5,'each type has its own rate');
let same=0;
for(const rates of [{},{buys:{elec:60,guns:30},ltvs:{guns:20},buyMult:1.5,buyFloor:25},{itemBuys:{t1:42},buyMult:3}])
  for(const c of CATALOG)for(const i of [...c.items,{id:'',liq:'slow'}])for(const resale of [23,57,115,400,999])
    for(const [grade,complete] of [['good','complete'],['fair','complete'],['like','missing'],['rough','untested']]){
      const scout=offer({catId:c.id,itemId:i.id,liq:i.liq,resale,grade,complete},rates);
      const price=quote({catId:c.id,itemId:i.id,liq:i.liq,cond:grade,complete,lo:resale,hi:resale},rates);
      if(!scout.buy){assert.ok(price.buyTooThin);continue}
      assert.deepEqual([scout.buy,scout.loan],[price.buy,price.loan],[c.id,i.id,resale,grade,complete].join());same++;
    }
assert.ok(same>3000,same);
console.log('PASS photo item types and saved rates');
