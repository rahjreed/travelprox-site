// Controller tests with a minimal DOM and Stripe adapter, not a browser/E2E test.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
class Node {
  children=[];dataset={};hidden=false;disabled=false;attrs={};textContent='';classList={add(){}};
  constructor(tag){this.tag=tag;}
  append(n){n.parentElement=this;this.children.push(n);}
  replaceChildren(){this.children=[];this.textContent='';}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,fn){this['on'+k]=fn;}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(c=>c!==this);}
  showModal(){} focus(){} close(){this.onclose?.();}
  get value(){return this._value??this.children.find(n=>n.tag==='option')?.value??'';}set value(v){this._value=v;}
  querySelector(s){return walk(this).find(n=>s==='[data-payment-manager]'?n.dataset.paymentManager!==undefined:s==='[data-stripe-billing-css]'?n.dataset.stripeBillingCss!==undefined:s==='main'?n.tag==='main':false)||null;}
}
const walk=n=>n.children.flatMap(c=>[c,...walk(c)]);
const text=n=>[n.textContent,...n.children.map(text)].join(' ');
async function loadModule(file){const source=(await readFile(file,'utf8')).replace("'/billing/stripe-ui.js'",JSON.stringify(pathToFileURL(path.resolve('public/billing/stripe-ui.js')).href));return import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));}
function environment(t){
  const before=Object.fromEntries(['document','window','location','history','fetch'].map(k=>[k,globalThis[k]]));
  const main=new Node('main'),host=new Node('div'),head=new Node('head');host.id='billing';main.append(host);
  globalThis.document={head,createElement:tag=>new Node(tag),getElementById:id=>[host,...walk(main)].find(n=>n.id===id),querySelector:s=>s==='main'?main:head.querySelector(s)};
  globalThis.window={addEventListener(){},removeEventListener(){}};globalThis.location={href:'https://preview.travelprox.com/auth/account/?plan=economy',search:'?plan=economy',assign(url){this.assigned=url;},reload(){}};globalThis.history={replaceState(){}};
  t.after(()=>{for(const [k,v]of Object.entries(before)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}});return {main,host};
}
const button=(main,label)=>walk(main).find(n=>n.tag==='button'&&n.textContent===label);
const settle=async()=>{for(let i=0;i<12;i++)await new Promise(resolve=>setImmediate(resolve));};
test('embedded enrollment shows all four fares, mounts secure adapter and only requests verification on completion',async t=>{
  const {main,host}=environment(t),plans=[['launch','Launch',700,0],['economy','Economy',1900,2],['business','Business Class',3900,5],['first','First Class',5900,10]].map(([id,label,monthlyCents,quizLimit])=>({id,label,monthlyCents,quizLimit}));let opts,verified=0;const calls=[];
  globalThis.fetch=async(url,request)=>{const body=request.body?JSON.parse(request.body):null;if(body)calls.push(body);return {ok:true,json:async()=>body?{mode:'test',ui:'embedded',clientSecret:'cs_test_fixture_secret_scope',publishableKey:'pk_test_Fixture'}:{eligible:true,configured:true,embeddedAvailable:true,plans}};};
  window.Stripe=()=>({initEmbeddedCheckout:async options=>{opts=options;return {mount(selector){assert.equal(selector,'#tpx-embedded-checkout');},destroy(){}};}});
  const {renderBilling}=await loadModule('public/auth/billing.js');await renderBilling({getIdToken:async()=> 'fixture'},()=>true,()=>{verified++;});
  const select=walk(main).find(n=>n.tag==='select');for(const p of plans){select.value=p.id;select.onchange();assert.ok(text(host).includes(p.label));assert.ok(text(host).includes('$'+(p.monthlyCents/100).toFixed(2)));}
  walk(main).find(n=>n.tag==='form').onsubmit({preventDefault(){}});await settle();assert.deepEqual(calls,[{plan:'first',ui:'embedded'}]);assert.equal(verified,0);opts.onComplete();assert.equal(verified,1);assert.ok(text(host).includes('Verifying your flight class'));
});
test('payment adapter failure leaves old masked method and never calls the TPX default endpoint',async t=>{
  const {main}=environment(t);const calls=[];let onReady;
  const call=async(url,body)=>{calls.push(body?.action||'summary');return body?{mode:'test',clientSecret:'seti_fixture_secret_scope',publishableKey:'pk_test_Fixture',returnUrl:'https://preview.travelprox.com/dashboard/account/?payment_setup=return'}:{paymentMethod:{brand:'visa',last4:'4242'}};};
  window.Stripe=()=>({elements:()=>({create:()=>({on(name,fn){if(name==='ready')onReady=fn;},mount(){onReady();},destroy(){}})}),confirmSetup:async()=>({error:{message:'Your test card was declined.'}})});
  const {openPaymentManager}=await loadModule('public/member/payment-methods.js');await openPaymentManager({main,call,refresh:async()=>{}});await button(main,'Add or replace payment method').onclick();
  const check=walk(main).find(n=>n.tag==='input');const save=button(main,'Save renewal payment method');assert.equal(save.disabled,true);check.checked=true;check.onchange();assert.equal(save.disabled,false);await save.onclick();assert.ok(text(main).includes('declined'));assert.ok(text(main).includes('4242'));assert.equal(calls.includes('payment-default'),false);
});
test('verified payment replacement reports success only after server verification and sends no card fields',async t=>{
  const {main}=environment(t);const calls=[];let ready;
  const call=async(url,body)=>{if(body)calls.push(body);if(body?.action==='payment-default')return {status:'verified',paymentMethod:{brand:'mastercard',last4:'4444'}};return body?{mode:'test',clientSecret:'seti_fixture_secret_scope',publishableKey:'pk_test_Fixture',returnUrl:'https://preview.travelprox.com/dashboard/account/?payment_setup=return'}:{paymentMethod:{brand:'visa',last4:'4242'}};};
  window.Stripe=()=>({elements:()=>({create:()=>({on(name,fn){if(name==='ready')ready=fn;},mount(){ready();},destroy(){}})}),confirmSetup:async options=>{assert.equal(options.redirect,'if_required');assert.match(options.confirmParams.return_url,/payment_setup=return$/);return {setupIntent:{status:'succeeded'}};}});
  const {openPaymentManager}=await loadModule('public/member/payment-methods.js');await openPaymentManager({main,call,refresh:async()=>{}});await button(main,'Add or replace payment method').onclick();const check=walk(main).find(n=>n.tag==='input');check.checked=true;check.onchange();await button(main,'Save renewal payment method').onclick();assert.deepEqual(calls,[{action:'payment-setup'},{action:'payment-default'}]);assert.ok(text(main).includes('Stripe verified your replacement'));assert.ok(text(main).includes('4444'));
});
