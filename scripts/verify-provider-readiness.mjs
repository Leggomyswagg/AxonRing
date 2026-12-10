import { pathToFileURL } from 'node:url';
import { readCommerceConfig } from '../server/config.js';
import { createShopifyClient } from '../server/shopify.js';
import { createCommerceService } from '../server/commerce.js';
import { createSharedGuard, resolveRedisConfig } from '../server/shared-guard.js';

const READ_ONLY_QUERY = 'query AxonRingReadiness { shop { name shippingPolicy { body url } refundPolicy { body url } privacyPolicy { body url } termsOfService { body url } } }';
export async function verifyReadiness({env=process.env, live=false, fetchImpl=globalThis.fetch}={}) {
 const result={commerceDisabled:env.AXONRING_COMMERCE_ENABLED!=='true', missing:[], shopify:'not-run', redis:'not-run', catalog:'not-run'};
 if(!result.commerceDisabled) return {...result,error:'refusing-preflight-while-commerce-enabled'};
 for(const key of ['SHOPIFY_STORE_DOMAIN','SHOPIFY_STOREFRONT_PRIVATE_TOKEN','CJ_SHOP_ID','AXONRING_CJ_VARIANTS']) {
  if(!env[key]?.trim() || (key==='AXONRING_CJ_VARIANTS' && env[key].trim()==='[]')) result.missing.push(key);
 }
 if(!env.CJ_API_KEY?.trim()&&!env.CJ_ACCESS_TOKEN?.trim()) result.missing.push('CJ_API_KEY or CJ_ACCESS_TOKEN');
 let redisConfigured=false;
 try { resolveRedisConfig(env); redisConfigured=true; result.redis='configured'; }
 catch { result.missing.push('complete, consistent Redis REST credential pair'); result.redis='unconfigured-or-invalid'; }
 if(!live) return result;
 if(redisConfigured) {
   try { await createSharedGuard({env,fetchImpl}).ping(); result.redis='authenticated'; }
   catch { result.redis='failed'; }
 }
 const storeDomain=env.SHOPIFY_STORE_DOMAIN?.trim().toLowerCase();
 if(storeDomain&&/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(storeDomain)&&env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN?.trim()) {
  try {
   const data=await createShopifyClient({config:{storeDomain},env,fetchImpl}).query(READ_ONLY_QUERY,{});
   if(!data.shop?.name) throw Error('no-shop');
   result.shopify='authenticated';
   result.policies=Object.fromEntries(['shippingPolicy','refundPolicy','privacyPolicy','termsOfService'].map(k=>[k,!!data.shop[k]?.body?.trim()&&!!data.shop[k]?.url]));
  } catch { result.shopify='failed'; }
 }
 if(!result.missing.length&&result.shopify==='authenticated'&&result.redis==='authenticated') {
  // In-memory copy only: never set process.env, change hosting settings, start
  // a server, invoke checkout/cartCreate, or perform an order or payment.
  const checkEnv={...env,AXONRING_COMMERCE_ENABLED:'true'};
  try {
   readCommerceConfig(checkEnv);
   const catalog=await createCommerceService({env:checkEnv,fetchImpl}).catalog();
   result.catalog=catalog.ready?'verified':'failed';
   result.availableCount=catalog.variants.filter(v=>v.available).length;
  } catch { result.catalog='failed'; }
 }
 return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const live=process.argv.includes('--live-read');
 const r=await verifyReadiness({live});
 console.log(JSON.stringify(r,null,2));
 if(r.error||r.missing.length||(live&&(r.shopify!=='authenticated'||r.redis!=='authenticated'||r.catalog!=='verified'||!r.availableCount))) process.exitCode=1;
}
