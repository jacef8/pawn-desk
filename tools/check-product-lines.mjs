/* The Jan 1 Turtlebox scan: a Ranger priced against Gen 3s and a Grande. These are the titles it found. */
import assert from 'node:assert/strict';
import {productLines,pickLine} from '../js/scanlib.js';
const rows=[['TurtleBox Thunderhead Gray Waterproof Bluetooth Gen 3 Outdoor Portable Speaker',379.99],['Turtlebox Portable Waterproof Outdoor Audio Speaker Rectangular Ivory- BRAND NEW',199.95],['Turtlebox Ranger Outdoor Bluetooth Speaker - Brand New (Gray)',209.99],['Turtlebox Ranger Loud Outdoor Bluetooth Speaker - Gray Sealed',219],['Turtlebox Ranger Outdoor Bluetooth Speaker - Brand New (Tan)',189.99],['NIB Turtlebox Gen 3 Portable Speaker Mossy Oak BottomlandLimited Edition',455],['TurtleBox Ranger LOUD Outdoor Portable Bluetooth Waterproof Speaker - ALL COLORS',250],['NIB Turtlebox Gen 3 Portable Speaker Mossy Oak Fall Foliage Limited Edition',1099.99],['Turtlebox Portable Speaker Bluetooth USB-C Waterproof Strap Touch Control White',200],['TurtleBox Grande Outdoor Portable Bluetooth 5.4 Waterproof Speaker',650],['New Sealed Turtlebox Ranger Bluetooth Speaker Gray Water Proof',190],['Turtlebox Ranger Waterproof Wireless Portable Speaker Orange TB-RANG-G1-ORG',152.99],['Turtlebox Ranger Loud Outdoor Waterproof Bluetooth 5.4 Speaker Orange',169.99],['Turtlebox Original Gen 3 Speaker',430],['TURTLEBOX RANGER SPEAKER',250]].map(([title,price])=>({title,price}));
const lines=productLines(rows,{brand:'Turtlebox',name:'Turtlebox portable speaker'});
assert.deepEqual(lines.map(l=>[l.label,l.rows.length]),[['Ranger',8],['Gen 3',4],['Grande',1]]);
assert.ok(lines[0].rows.every(r=>/ranger/i.test(r.title)&&r.price<=250));
assert.equal(pickLine(lines,'Ranger','').label,'Ranger');
assert.equal(pickLine(lines,'','Turtlebox Ranger Speaker | Bass Pro').label,'Ranger');
assert.equal(pickLine(lines,'Gen 3','Turtlebox Ranger Speaker').label,undefined,'two sources that disagree must ask');
assert.equal(pickLine(lines,'Grande','').label,undefined,'one listing is not enough on a hunch');
assert.deepEqual(pickLine(lines,'',''),{});
assert.deepEqual(productLines([{title:'Bass Pro Shops Outdoor Turkey Fryer 29 Qt'},{title:'Bass Pro Shops Turkey Fryer Kit'}],{brand:'Bass Pro Shops',name:'Bass Pro Shops Outdoor Turkey Fryer'}),[]);
console.log('PASS product lines');

import {titleParts} from '../js/scanlib.js';
for(const [item,head,sub] of [
  [{name:'Turtlebox Cub portable waterproof speaker Tan',brand:'Turtlebox',model:'Cub',size:'Tan'},'Turtlebox Cub','Portable waterproof speaker · Tan'],
  [{name:'DeWalt DCD771 20V cordless drill',brand:'DeWalt',model:'DCD771'},'DeWalt DCD771','20V cordless drill'],
  [{name:'Ooni Koda 2 Pro gas pizza oven',brand:'Ooni',model:'Koda 2 Pro'},'Ooni Koda 2 Pro','Gas pizza oven'],
  [{name:'Lodge Enameled Cast Iron Dutch Oven Red 6 Quart',brand:'Lodge',size:'Red 6 Quart'},'Lodge Enameled Cast Iron Dutch Oven','Red 6 Quart'],
  [{name:'Bass Pro Shops Outdoor Turkey Fryer Kit with burner and pot 29 qt',brand:'Bass Pro Shops',size:'29 qt'},'Bass Pro Shops Turkey Fryer Kit','Outdoor · 29 qt · With burner and pot 29 qt'],
  [{name:'Turtlebox portable speaker',brand:'Turtlebox'},'Turtlebox speaker','Portable'],
  [{name:'Cast iron skillet'},'Cast iron skillet',''],
  [{name:'Turtlebox Ranger'},'Turtlebox Ranger',''],
])assert.deepEqual(titleParts(item),{head,sub},item.name);
console.log('PASS titles');

import {sensible} from '../js/scanlib.js';
const cost=list=>list.map(price=>({price}));
assert.deepEqual(sensible(cost([288.99,310,330,330,349,5675.76])).map(r=>r.price),[288.99,310,330,330,349]);
assert.deepEqual(sensible(cost([19.99,310,330,330,349])).map(r=>r.price),[310,330,330,349],'a strap is not the speaker');
assert.equal(sensible(cost([100,900])).length,2,'two prices have no middle');
assert.equal(sensible([{price:20,own:true},...cost([300,310,320,330])]).length,5,'his own sale always counts');
console.log('PASS odd prices');
