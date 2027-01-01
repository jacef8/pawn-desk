import test from 'node:test';
import assert from 'node:assert/strict';
import {photoRoute} from '../server/photo.js';

const env={PAWN_TOKEN:'test'},auth={env,token:'test'};
const JPG='data:image/jpeg;base64,YWJj';
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status});
const finish=async start=>{
  assert.equal(start.status,202);
  for(let i=0;i<50;i++){
    const r=await photoRoute({path:'/photo/job/'+start.body.job,method:'GET',...auth});
    if(r.status!==202)return r;
    await new Promise(resolve=>setTimeout(resolve,5));
  }
  throw Error('never finished');
};
test('every photo route needs the desk token and turns away bad input',async()=>{
  for(const path of ['identify','match','asking','barcode-lookup','research'])
    assert.equal((await photoRoute({path:'/photo/'+path,method:'POST',body:{frames:['YWJj']},env,token:''})).status,403);
  assert.equal((await photoRoute({path:'/photo/identify',method:'POST',body:{frames:['https://bad']},...auth})).status,422);
  assert.equal((await photoRoute({path:'/photo/identify',method:'POST',body:{frames:Array(5).fill('YWJj')},...auth})).status,422);
  assert.equal((await photoRoute({path:'/photo/match',method:'POST',body:{image:'https://bad',identity:{}},...auth})).status,422);
  assert.equal((await photoRoute({path:'/photo/barcode-lookup',method:'POST',body:{code:'bad'},...auth})).status,422);
});
test('barcodes found in the photo go to the readers as clues, and one photo can hold several items',async()=>{
  const seen=[];
  const transport=async(url,options)=>{
    assert.ok(url.startsWith('https://lamars-scout-production.up.railway.app/'));
    seen.push(url);
    if(url.endsWith('/read')){assert.equal(options.body.toString(),'abc');return reply({codes:['012345678905','junk']});}
    if(url.includes('/barcode/'))return reply({names:['Lodge Dutch Oven']});
    const sent=JSON.parse(options.body);
    assert.equal(sent.single,false);
    assert.deepEqual(sent.lessons,[{read:'Gen 2',right:'Ranger'}]);
    assert.deepEqual(sent.barcodes,[{code:'012345678905',names:['Lodge Dutch Oven']}]);
    return reply({items:[{name:'a'},{name:'b'}]});
  };
  const done=await finish(await photoRoute({path:'/photo/identify',method:'POST',body:{frames:['YWJj'],single:false,lessons:[{read:'Gen 2',right:'Ranger'},{read:'x'},null]},transport,...auth}));
  assert.equal(done.body.items.length,2);
  assert.equal(done.body.barcodes[0].code,'012345678905');
  assert.ok(seen.some(u=>u.endsWith('/vision')));
});
test('a barcode reader that is down does not stop the photo',async()=>{
  const transport=async url=>{if(url.endsWith('/read'))throw Error('down');return reply({items:[{name:'Ranger'}]});};
  assert.equal((await finish(await photoRoute({path:'/photo/identify',method:'POST',body:{frames:['YWJj']},transport,...auth}))).body.items[0].name,'Ranger');
});
test('only a checked photo match is passed on',async()=>{
  for(const status of ['verified','needs_confirmation']){
    const transport=async url=>url.endsWith('/status')?reply({configured:true}):url.includes('/image-search')?reply({matches:[{url:'https://a.com/1',title:'x',source:'A',thumbnail:'https://a.com/1.jpg'}]}):reply({status,selected_url:'https://a.com/1',reason:'r'});
    const done=await finish(await photoRoute({path:'/photo/match',method:'POST',body:{image:JPG,identity:{name:'thing',brand:'A'}},transport,...auth}));
    assert.equal(!!done.body.match,status==='verified');
    assert.deepEqual(done.body.titles,['x']);
  }
});
test('research and asking prices keep the item details',async()=>{
  let got;
  const transport=async(url,options)=>{got={url,body:JSON.parse(options.body)};return reply({lookup:'a'.repeat(64),offers:[]},url.includes('/valuation')?202:200);};
  assert.equal((await photoRoute({path:'/photo/research',method:'POST',body:{q:'Ooni Koda 2 Pro',identity:{model:'Koda 2 Pro'},image:JPG},transport,...auth})).status,202);
  assert.equal(got.body.identity.model,'Koda 2 Pro');
  await finish(await photoRoute({path:'/photo/asking',method:'POST',body:{q:'Ooni Koda',identity:{model:'Koda 2 Pro'}},transport,...auth}));
  assert.match(got.url,/\/research\?q=Ooni\+Koda&provider=eBay$/);
  assert.equal(got.body.identity.model,'Koda 2 Pro');
  assert.equal((await photoRoute({path:'/photo/research/../../example.com',method:'GET',transport,...auth})).status,404);
});
