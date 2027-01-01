import test from 'node:test';
import assert from 'node:assert/strict';
import {photoRoute} from '../server/photo.js';

const env={PAWN_TOKEN:'test'},auth={env,token:'test'};
test('photo endpoints require the desk token and reject invalid images',async()=>{
  assert.equal((await photoRoute({path:'/photo/identify',method:'POST',body:{frames:['YWJj']},env,token:''})).status,403);
  assert.equal((await photoRoute({path:'/photo/identify',method:'POST',body:{frames:['https://bad']},...auth})).status,422);
});
test('recognition runs as a pollable job and only reaches the configured engine',async()=>{
  let got;
  const transport=async(url,options)=>{got={url,body:JSON.parse(options.body)};return new Response(JSON.stringify({items:[{name:'Ranger'}]}));};
  const start=await photoRoute({path:'/photo/identify',method:'POST',body:{frames:['YWJj']},transport,...auth});
  assert.equal(start.status,202);
  await new Promise(resolve=>setTimeout(resolve,10));
  const done=await photoRoute({path:'/photo/job/'+start.body.job,method:'GET',...auth});
  assert.equal(done.body.items[0].name,'Ranger');
  assert.equal(got.url,'https://lamars-scout-production.up.railway.app/vision');
  assert.equal(got.body.single,true);
  assert.deepEqual(got.body.frames,['YWJj']);
});
test('research keeps the identity and photo and does not accept a remote URL',async()=>{
  let got;
  const transport=async(url,options)=>{got={url,body:JSON.parse(options.body)};return new Response(JSON.stringify({lookup:'a'.repeat(64)}),{status:202});};
  const start=await photoRoute({path:'/photo/research',method:'POST',body:{q:'Ooni Koda 2 Pro',identity:{model:'Koda 2 Pro'},image:'data:image/jpeg;base64,YWJj'},transport,...auth});
  assert.equal(start.status,202);
  assert.equal(got.body.identity.model,'Koda 2 Pro');
  assert.match(got.url,/^https:\/\/lamars-scout-production\.up\.railway\.app\/valuation\?/);
  const denied=await photoRoute({path:'/photo/research/../../example.com',method:'GET',transport,...auth});
  assert.equal(denied.status,404);
});
test('barcode lookup forwards only image bytes and a valid code',async()=>{
  const seen=[];
  const transport=async(url,options)=>{seen.push({url,body:options.body});return new Response(JSON.stringify(url.endsWith('/read')?{codes:['123456789012']}:{offers:[]}));};
  const scan=await photoRoute({path:'/photo/barcode',method:'POST',body:{image:'data:image/jpeg;base64,YWJj'},transport,...auth});
  assert.equal(scan.body.codes[0],'123456789012');
  assert.equal(seen[0].body.toString(),'abc');
  const found=await photoRoute({path:'/photo/barcode-lookup',method:'POST',body:{code:'123456789012'},transport,...auth});
  assert.equal(found.status,200);
  assert.match(seen[1].url,/q=123456789012/);
  assert.equal((await photoRoute({path:'/photo/barcode-lookup',method:'POST',body:{code:'bad'},transport,...auth})).status,422);
});
