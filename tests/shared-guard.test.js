import test from 'node:test';
import assert from 'node:assert/strict';
import { createSharedGuard } from '../server/shared-guard.js';
import { guardRequest } from '../server/http.js';
const env={AXONRING_RATE_LIMIT_REDIS_URL:'https://fixture.upstash.io',AXONRING_RATE_LIMIT_REDIS_TOKEN:'fixture-secret'};
const response=result=>({ok:true,json:async()=>({result})});
test('missing/insecure shared limiter config fails closed; disabled mode uses no provider', async()=>{
 for (const bad of [{},{...env,AXONRING_RATE_LIMIT_REDIS_URL:'http://fixture.upstash.io'},{...env,AXONRING_RATE_LIMIT_REDIS_URL:'https://bad.example'}]) assert.throws(()=>createSharedGuard({env:bad}),{status:503});
 await guardRequest({headers:{}},'checkout',{AXONRING_COMMERCE_ENABLED:'false'},()=>assert.fail('network'));
});
test('atomic per-IP/global limiter blocks before commerce calls, uses hashed IP', async()=>{
 let args;
 const guard=createSharedGuard({env,fetchImpl:async(url,init)=>{args=JSON.parse(init.body);return response(0);}});
 await assert.rejects(guard.request('checkout','192.0.2.1'),{status:429});
 assert.equal(args[0],'EVAL'); assert.equal(args[2],'2'); assert.ok(!JSON.stringify(args).includes('192.0.2.1'));
 assert.deepEqual(args.slice(-2),['30','6']);
});
test('provider failure and malformed limiter results fail closed', async()=>{
 for(const f of [async()=>{throw Error('secret');},async()=>response('unexpected'),async()=>({ok:false})]){
   const guard=createSharedGuard({env,fetchImpl:f});
   await assert.rejects(guard.request('catalog'),{status:503});
 }
});
test('CJ lease prevents upstream call if another instance owns it',async()=>{
 let calls=0;const guard=createSharedGuard({env,leaseWaitMs:0,fetchImpl:async()=>{calls++;return response(null);}});
 await assert.rejects(guard.cjFetch('https://provider.example',{}),{status:503});assert.equal(calls,1);
});
test('CJ lease is acquired, transport invoked, then owner-checked cooldown applied',async()=>{
 const calls=[];const guard=createSharedGuard({env,idFactory:()=> 'fixture-owner',fetchImpl:async(url,init)=>{
  if(url==='https://provider.example'){calls.push('provider');return {ok:true};}
  const args=JSON.parse(init.body);calls.push(args);return response(args[0]==='SET'?'OK':1);
 }});
 assert.equal((await guard.cjFetch('https://provider.example',{})).ok,true);
 assert.deepEqual(calls[0].slice(2),['fixture-owner','NX','PX','15000']);assert.equal(calls[1],'provider');
 assert.equal(calls[2][0],'EVAL');assert.equal(calls[2].at(-1),'fixture-owner');
});
test('failed CJ transport does not release or retry the lease',async()=>{
 let calls=0;const guard=createSharedGuard({env,fetchImpl:async(url)=>{calls++;if(url==='https://provider.example')throw Error('transport');return response('OK');}});
 await assert.rejects(guard.cjFetch('https://provider.example',{}));assert.equal(calls,2);
});

test('a short shared cooldown is waited out without retrying any CJ call', async()=>{
 let acquired=0, provider=0, clock=0;
 const guard=createSharedGuard({env,now:()=>clock,wait:async(ms)=>{clock+=ms;},fetchImpl:async(url,init)=>{
  if(url==='https://provider.example'){provider++;return {ok:true};}
  const args=JSON.parse(init.body);
  return response(args[0]==='SET'?(++acquired===1?null:'OK'):1);
 }});
 await guard.cjFetch('https://provider.example',{});
 assert.equal(acquired,2);assert.equal(provider,1);assert.equal(clock,200);
});
