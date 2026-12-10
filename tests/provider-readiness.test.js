import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyReadiness} from '../scripts/verify-provider-readiness.mjs';
test('preflight default makes no provider requests and reports missing keys only',async()=>{
 const r=await verifyReadiness({env:{AXONRING_COMMERCE_ENABLED:'false'},fetchImpl:()=>assert.fail('network')});
 assert.equal(r.commerceDisabled,true);assert.ok(r.missing.includes('SHOPIFY_STOREFRONT_PRIVATE_TOKEN'));
 assert.equal(r.shopify,'not-run');
});
test('preflight refuses enabled commerce before any call',async()=>{
 const r=await verifyReadiness({env:{AXONRING_COMMERCE_ENABLED:'true'},live:true,fetchImpl:()=>assert.fail('network')});
 assert.equal(r.error,'refusing-preflight-while-commerce-enabled');
});
test('read-only Shopify identity and policy check does not send cart mutation or expose token',async()=>{
 const calls=[];
 const r=await verifyReadiness({env:{AXONRING_COMMERCE_ENABLED:'false',SHOPIFY_STORE_DOMAIN:'fixture.myshopify.com',SHOPIFY_STOREFRONT_PRIVATE_TOKEN:'fixture-token'},live:true,fetchImpl:async(url,req)=>{
  calls.push(JSON.parse(req.body).query);
  return {ok:true,json:async()=>({data:{shop:{name:'Fixture',privacyPolicy:{body:'policy',url:'https://fixture.myshopify.com/privacy'}}}})};
 }});
 assert.equal(r.shopify,'authenticated');assert.equal(r.policies.shippingPolicy,false);
 assert.equal(calls.length,1);assert.doesNotMatch(calls[0],/mutation|cartCreate/i);assert.doesNotMatch(JSON.stringify(r),/fixture-token/);
});

test('Redis connectivity can be checked separately without merchant credentials',async()=>{
 const calls=[];
 const r=await verifyReadiness({env:{AXONRING_COMMERCE_ENABLED:'false',KV_REST_API_URL:'https://fixture.upstash.io',KV_REST_API_TOKEN:'fixture-secret'},live:true,fetchImpl:async(url,req)=>{
  calls.push(JSON.parse(req.body)); return {ok:true,json:async()=>({result:'PONG'})};
 }});
 assert.equal(r.redis,'authenticated');assert.equal(r.shopify,'not-run');assert.equal(r.catalog,'not-run');
 assert.deepEqual(calls,[['PING']]);assert.doesNotMatch(JSON.stringify(r),/fixture-secret/);
});
