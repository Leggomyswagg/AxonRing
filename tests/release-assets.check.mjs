import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
const read = path => readFileSync('dist/' + path, 'utf8');
test('brand pages, safe checkout markup and actual canonical routes survive build', () => {
 const home = read('index.html'), about = read('about.html'), sitemap = read('sitemap.xml');
 for (const p of ['storefront.js','storefront.css','styles/checkout-site.css','styles/brand-foundation.css','scripts/about-navigation.js','privacy.html','terms.html','sales.html']) assert.ok(existsSync('dist/'+p), p);
 assert.match(home, /id="philosophy"/); assert.match(home, /data-product-key="core"/); assert.match(home, /data-product-key="gold-edge"/);
 assert.equal((home.match(/class="purchase-form" hidden/g)||[]).length, 2);
 for (const [,id] of about.matchAll(/href="\/#([^"]+)"/g)) assert.ok(home.includes('id="'+id+'"'), id);
 assert.match(about, /Passive NFC does not enable payment at ordinary card terminals/);
 assert.match(sitemap, /<loc>https:\/\/axonring.com\/about.html<\/loc>/);
 assert.doesNotMatch(sitemap, /\?product=/); assert.doesNotMatch(read('sales.html'), /free sizing kit/i);
});
test('about navigation opens, closes on Escape and returns focus', () => {
 let open=false, focused=false; const events={}, de={}, attrs={};
 const btn={addEventListener:(k,f)=>events[k]=f,setAttribute:(k,v)=>attrs[k]=v,focus:()=>focused=true};
 const nav={classList:{toggle:(_,v)=>open=v,contains:()=>open},querySelectorAll:()=>[]};
 vm.runInNewContext(read('scripts/about-navigation.js'),{document:{getElementById:id=>id==='menuBtn'?btn:nav,addEventListener:(k,f)=>de[k]=f}});
 events.click(); assert.equal(open,true); assert.equal(attrs['aria-expanded'],'true');
 de.keydown({key:'Escape'}); assert.equal(open,false); assert.equal(focused,true);
});

test('customer-facing pages do not solicit sourcing or factory documentation requests', () => {
  for (const page of ['index.html','about.html','sales.html','privacy.html','terms.html']) {
    assert.doesNotMatch(read(page), /request\s+(?:sourcing|factory|supplier)\s+documentation|factory%20documentation/i, page);
  }
});
