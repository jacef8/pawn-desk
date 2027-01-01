import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../server/core.js';
import {pairRoute,LIFE,TRIES} from '../server/pair.js';
const env={PAWN_TOKEN:'secret'};
const fresh=(extra={})=>pairRoute({path:'/pair/new',method:'POST',env,token:'secret',...extra}).body.code;
const claim=(code,extra={})=>pairRoute({path:'/pair/claim',method:'POST',env,token:'',body:{code},...extra});
const wrong=code=>code==='111111'?'222222':'111111';
test('only a signed-in device can make a code',async()=>{
  for(const token of ['','nope']){const r=await handle({path:'/pair/new',method:'POST',env,token,body:{}});assert.equal(r.status,403);assert.equal(r.body.code,'bad_token');}
  assert.match((await handle({path:'/pair/new',method:'POST',env,token:'secret',body:{}})).body.code,/^\d{6}$/);
  assert.equal(pairRoute({path:'/pair/new',method:'POST',env:{},token:''}).status,404);
  assert.equal(pairRoute({path:'/pair/claim',method:'GET',env,body:{}}).status,404);
});
test('a code works once',async()=>{
  const code=fresh({body:{rates:{buyFloor:10}}});
  const r=claim(code.slice(0,3)+' '+code.slice(3));assert.equal(r.body.token,'secret');assert.deepEqual(r.body.rates,{buyFloor:10});
  assert.equal(claim(code).status,403);
});
test('it runs out, and a new code replaces the old one',()=>{
  const now=Date.now();let code=fresh({now});assert.equal(claim(code,{now:now+LIFE}).status,403);
  code=fresh();let next=fresh();while(next===code)next=fresh();
  assert.equal(claim(code).status,403);assert.equal(claim(next).status,200);
});
test('guessing burns the code',()=>{
  const code=fresh();
  for(let i=0;i<TRIES;i++){const r=claim(wrong(code));assert.equal(r.status,403);assert.ok(!JSON.stringify(r.body).includes('secret'));}
  assert.equal(claim(code).status,403);
});
test('short or odd codes are turned away',()=>{const code=fresh();for(const bad of ['',null,'12',code+'1',{}])assert.equal(claim(bad).status,403);assert.equal(claim(code).status,200);});
