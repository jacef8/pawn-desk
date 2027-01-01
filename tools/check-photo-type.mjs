/* A photographed item must get the buy rate for what it is, not for something that shares a loose word.
   A Turtlebox speaker once priced as an old Game Boy, and a Dutch oven as a kitchen range. */
import assert from 'node:assert/strict';
import {classify,offer} from '../js/deal.js';
for(const [name,cat,item] of [['Turtlebox Ranger portable speaker','elec','e6'],['Samsung 65 inch TV','elec','e1'],['HP laptop 15 inch','elec','e2'],
  ['Nintendo Game Boy Color','elec','e5d'],['Whirlpool gas range','appl','a1'],['Lodge Enameled Cast Iron Dutch Oven 6 Quart','appl',''],['Ooni Koda 2 pizza oven','appl',''],
  ['Portable power station 1000W','elec',''],['DeWalt DCD771 cordless drill','tools','t1'],['Remington 870 Express shotgun','guns','g1']])
  assert.equal(classify(name,cat).itemId,item,name);
/* Rates saved in Setup decide the offer. */
const speaker={catId:'elec',itemId:'e6',liq:'normal',resale:115};
assert.equal(offer(speaker).buy,30);
assert.ok(offer(speaker,{buys:{elec:60}}).buy>30);
console.log('PASS photo item types and saved rates');
