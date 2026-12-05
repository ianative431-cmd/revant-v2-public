import test from "node:test";
import assert from "node:assert/strict";
import { normalizeCommerceEvent, canPersonalize, scoreProduct, rankProducts, smoothedConversion, conversionRate } from "../src/lib/nexus-commerce.mjs";
const id = "12345678-1234-4234-8234-123456789abc";
const consent = {categories:{analytics:true,personalization:true}};
const base = {active:true,stock:10,interest:0.5,purchases:0,exposures:0};
test("analytics requires explicit consent and drops arbitrary properties", () => {
  const input = {type:"product_click",productId:id,email:"private",password:"private"};
  assert.equal(normalizeCommerceEvent(input,null),null);
  assert.equal(normalizeCommerceEvent(input,{categories:{analytics:"true"}}),null);
  assert.deepEqual(normalizeCommerceEvent(input,consent),{type:"product_click",productId:id});
  assert.equal(normalizeCommerceEvent({...input,type:"purchase_confirmed"},consent),null);
  assert.equal(normalizeCommerceEvent({...input,productId:"invalid"},consent),null);
});
test("personalization requires separate consent", () => {
  const analyticsOnly = {categories:{analytics:true,personalization:false}};
  assert.equal(canPersonalize(analyticsOnly),false);
  assert.equal(scoreProduct({...base,interest:1},analyticsOnly),scoreProduct({...base,interest:0},analyticsOnly));
  assert.ok(scoreProduct({...base,interest:1},consent)>scoreProduct({...base,interest:0},consent));
});
test("Bayesian smoothing and funnel arithmetic", () => {
  assert.equal(smoothedConversion(0,0),0.05);
  assert.equal(smoothedConversion(1,1),2/21);
  assert.equal(smoothedConversion(100,1000),101/1020);
  assert.throws(()=>smoothedConversion(2,1),RangeError);
  assert.equal(conversionRate(524,12480),524/12480);
  assert.equal(conversionRate(0,0),null);
  assert.throws(()=>conversionRate(3,2),RangeError);
});
test("ranking excludes unavailable products and preserves ties", () => {
  const products = [{...base,id:"a"},{...base,id:"b",stock:0},{...base,id:"c",active:false},{...base,id:"d"},{...base,id:"e",interest:1}];
  assert.deepEqual(rankProducts(products,consent).map(x=>x.product.id),["e","a","d"]);
  for(const interest of [-100,0,0.3,1,100,NaN]) {
    const score=scoreProduct({...base,interest},consent);
    assert.ok(score>=0 && score<=1);
  }
});
