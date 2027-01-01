/* Buy, offer or pass for a photographed item. Came over from Scout.
   The rates and caps are the ones in pricing.js, with what is saved in Setup. */
import {quote,capWhy,money,midOf,soldCountFromNote} from './pricing.js'
import {CATALOG,PRICEBOOK,ITEM_SYN,BOOK_SYN,COND,COMPLETE,catById,catForRef,itemById,ebayBlindReason} from './catalog.js'

export const SOLD_DAYS=90, BOOK_DAYS=45, NEEDED=3
const squash=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'')
const words=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().split(' ').filter(Boolean)
const stem=w=>w.length>3&&w.endsWith('s')&&!w.endsWith('ss')?w.slice(0,-1):w
const days=(date,now)=>Math.floor((now-Date.parse(String(date).slice(0,10)+'T12:00:00Z'))/864e5)

const entries=[
  ...CATALOG.flatMap(c=>c.items.map(i=>({catId:c.id,itemId:i.id,liq:i.liq,name:i.name,bag:i.name+' '+(ITEM_SYN[i.id]||'')}))),
  ...PRICEBOOK.map(([name,,catId,liq])=>({catId,itemId:'',liq:liq||'normal',name,bag:name+' '+(BOOK_SYN[name]||'')}))
].map(e=>({...e,bag:new Set(words(e.bag).map(stem)),own:words(e.name.split('—')[0]).map(stem)}))
const seen={}
for(const e of entries)for(const w of e.bag)seen[w]=(seen[w]||0)+1
const weight=w=>Math.log(1+entries.length/(seen[w]||entries.length))

/* Words that describe nearly anything. Sharing one of these does not make two items the same. */
const LOOSE=new Set('of in to my or qt gb mm ft portable outdoor cordless electric wireless smart mini pro max plus gen class small large heavy duty retro apple samsung sony milwaukee dewalt bosch set kit case new used black red blue power digital iron steel cast gas hand pan gun home'.split(' '))
/* Names that end in a big item's word but are something much smaller. */
const NOT_BIG=/\b(dutch|pizza|toaster|easy bake) ovens?\b|\b(stand|holder|cover|mount|bag|strap|charger|parts?|cable|filter) for\b/i

/* The listed item nearest to this name. Category from the photo reader narrows it. */
export function classify(name,catId=''){
  const query=new Set(words(name).map(stem))
  let best=null
  for(const e of entries){
    if(catId&&e.catId!==catId)continue
    const hits=[...query].filter(w=>e.bag.has(w)&&w.length>1)
    if(!hits.some(w=>!LOOSE.has(w)&&/[a-z]{2}/.test(w)))continue
    if(e.itemId==='a1'&&NOT_BIG.test(name))continue
    const score=hits.reduce((n,w)=>n+weight(w),0)-e.own.filter(w=>!query.has(w)).reduce((n,w)=>n+.35*weight(w),0)
    if(!best||score>best.score)best={...e,score}
  }
  if(best&&best.score>=(catId?1:3.2))return {catId:best.catId,itemId:best.itemId,liq:best.liq,name:best.name}
  return catId?{catId,itemId:'',liq:'normal',name:''}:null
}

/* A price-book row only answers for the exact brand and model. */
export function bookRow(prices,brand,model){
  const maker=squash(brand),code=squash(model)
  if(!maker||code.length<3||!/\d/.test(code))return null
  for(const r of prices?.rows||[]){
    const title=squash(r[2])
    if(!title.includes(maker))continue
    const list=words(r[2]),keys=new Set(words(String(r[9]||'')).concat(list))
    for(let i=0;i<list.length;i++)for(let n=2;n<=4;n++)keys.add(list.slice(i,i+n).join(''))
    if(!keys.has(code))continue
    const ref=String(r[1]).split('|')[0],found=itemById(ref)
    const count=/eBay sales/i.test(r[8]||'')?soldCountFromNote(r[8]):0
    return {name:r[2],price:midOf(r[3],r[4]),lo:r[3],hi:r[4],date:r[6],url:r[7],note:r[8],sales:count,sold:r[5]==='h'&&count>0,
      catId:catForRef(r[1]).id,itemId:found?ref:'',liq:found?found.item.liq:'normal'}
  }
  return null
}

export function usableSales(rows,now=Date.now()){
  return rows.filter(r=>{const d=days(r.date||r.sold_date||'',now);return d>=0&&d<=SOLD_DAYS})
}

/* Is the selling price backed by sales? Only then may the answer be BUY. */
export function evidence(basis,now=Date.now()){
  if(!basis)return {ok:false,why:'No selling price yet.'}
  if(basis.kind==='manual')return {ok:true,why:'Based on the selling price you typed.'}
  if(basis.kind==='sold')return basis.count>=NEEDED&&basis.recent!==false?{ok:true,why:'Based on '+basis.count+' sales in the last '+SOLD_DAYS+' days.'}
    :{ok:false,why:'Only '+basis.count+' sale'+(basis.count===1?'':'s')+' found. You need '+NEEDED+' from the last '+SOLD_DAYS+' days.'}
  if(basis.kind==='book'){
    if(!basis.sold||basis.count<NEEDED)return {ok:false,why:'Your saved price for this is not from enough sales.'}
    const age=days(basis.date,now)
    return age<=BOOK_DAYS?{ok:true,why:'Based on '+basis.count+' sales in your price list, checked '+basis.date+'.'}
      :{ok:false,why:'Your saved price is from '+basis.date+'. Check it again before you buy.'}
  }
  if(basis.kind==='rough')return {ok:false,why:'This is only a rough guess for the kind of item. Check what one sold for first.'}
  return {ok:false,why:'These are asking prices, not sales. Check what one sold for first.'}
}

/* The rate in Setup is not always the rate used: things that sell slower take a few points off. Say so. */
const ruleSay=q=>q.buyCapBy==='rate'&&q.buyPct!==q.buyBase&&q.buyPct===q.buyBase+q.liqAdj
  ?q.buyBase+'% from Setup, less '+-q.liqAdj+' because it '+(q.liq==='slow'?'sells slowly':'does not sell fast'):capWhy(q)

const loanSay=q=>{const base=q.ltv-q.liqAdj
  return q.loan>=q.buy?'never more than you would pay to buy it':q.liqAdj?base+'% from Setup, less '+-q.liqAdj+' because it '+(q.liq==='slow'?'sells slowly':'does not sell fast'):q.ltv+'% of resale'}

/* One rule for every item: the buy % for the type of item, the least you clear, and the times-your-money cap, all from Setup. */
export function offer({catId,itemId='',liq='normal',resale,kind='sold',grade='good',complete='complete',fees=0,units=1},rates={}){
  resale=+resale;fees=+fees||0;units=+units
  if(!catId||!Number.isFinite(resale)||resale<=0||fees<0||!Number.isInteger(units)||units<1)return null
  /* A price you typed is taken as it is: you already saw the wear. */
  let mult=1
  if(kind!=='manual'){
    if(grade!=='new')mult*=(COND[grade]||COND.good).mult
    if(complete==='missing')mult*=Number(catById(catId).complete?.mult)||COMPLETE.missing.mult
    else if(complete==='untested')mult*=COMPLETE.untested.mult
  }
  const each=resale*mult,net=each-fees/units
  const base={each,revenue:each*units,net:net*units,label:catById(catId).label,blind:ebayBlindReason(catId,itemId,'')}
  if(net<=0)return {...base,buy:0,loan:0,buyPct:0,why:'selling costs use up the whole price'}
  const q=quote({catId,itemId,liq,cond:'good',complete:'complete',customResale:net},rates)
  const cap=Math.min(net*q.buyPct/100,net-q.buyFloor,net/q.buyMult)
  if(cap<1)return {...base,buy:0,loan:0,buyPct:q.buyPct,why:'it would not clear your '+money(q.buyFloor)+' minimum'}
  return {...base,buy:q.buy*units,loan:q.loan*units,buyPct:q.buyPct,why:ruleSay(q),loanWhy:loanSay(q)}
}

/* The same question for a pawn: they want this much against it. */
export function decideLoan(want,deal,proof){
  if(!deal)return {word:'',tone:'',line:''}
  if(!(deal.loan>0))return {word:'PASS',tone:'pass',line:'Too little room: '+deal.why+'.'}
  if(want===''||want==null||!(+want>0))return {word:'',tone:'',line:''}
  if(+want<=deal.loan)return proof.ok?{word:'LOAN',tone:'buy',line:'That is within your limit. '+proof.why}:{word:'CHECK FIRST',tone:'check',line:proof.why}
  return {word:'OFFER '+money(deal.loan),tone:'check',line:'They want more than your rule lends on this.'}
}

export function decide(cost,deal,proof){
  if(!deal)return {word:'',tone:'',line:''}
  if(deal.buy<=0)return {word:'PASS',tone:'pass',line:'Too little room: '+deal.why+'.'}
  if(cost===''||cost==null||!Number.isFinite(+cost)||+cost<0)return {word:'',tone:'',line:''}
  cost=+cost
  const pct=deal.revenue>0?Math.round(cost/deal.revenue*100):100
  if(cost>=deal.revenue)return {word:'PASS',tone:'pass',line:'They want as much as it sells for, or more.'}
  if(cost<=deal.buy)return proof.ok?{word:'BUY',tone:'buy',line:'You would clear about '+money(deal.net-cost)+'. '+proof.why}
    :{word:'CHECK FIRST',tone:'check',line:proof.why}
  if(pct<=Math.min(95,deal.buyPct+20))return {word:'OFFER '+money(deal.buy),tone:'check',line:'Their price leaves about '+money(deal.net-cost)+'. That is less than your rule allows.'}
  return {word:'PASS',tone:'pass',line:'Not enough room. The most your rule pays is '+money(deal.buy)+'.'}
}
export {catById,CATALOG,ebayBlindReason}

// A retail ceiling can rule a purchase out, but cannot establish resale.
export function retailCheck(p,stores,rates){
  const fresh=stores.filter(o=>o.kind==='Asking' && o.condition==='New' && o.variant_match==='exact' &&
    !['OutOfStock','Discontinued'].includes(o.availability) && (!o.currency || o.currency==='USD') &&
    Number.isFinite(+o.price) && +o.price>0)
  if(!fresh.length)return null
  const matched=fresh.filter(o=>['same_product','exact_model'].includes(o.match_level))
  if(!matched.length)return {answer:{word:'CHECK MATCH',tone:'check',line:'Confirm the model and size before using these store prices.'}}
  const low=Math.min(...matched.map(o=>Math.round(+o.price*100)))
  const total=low*p.units
  const diff=Math.round(+p.asking*100)-total
  const pass=p.asking!=='' && diff>=0
  const dollars=cents=>'$'+(cents/100).toFixed(2)
  const cap=offer({...p.type,resale:low/100,kind:'asking',grade:p.grade,complete:p.complete,fees:p.fees,units:p.units},rates)
  const line=pass?(diff?dollars(diff)+' above':'Same as')+' the lowest new price of '+dollars(total)+'.':
    'New retail starts at '+dollars(total)+' for '+(p.units===1?'one':p.units)+'. Verify a sale before buying.'
  return {cap:cap?.buy,answer:{word:pass?'PASS':'CHECK FIRST',tone:pass?'pass':'check',line}}
}
