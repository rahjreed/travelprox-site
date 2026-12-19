// Controller tests with a minimal DOM and Stripe adapter, not a browser/E2E test.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
class Node {
  children=[];dataset={};hidden=false;disabled=false;attrs={};textContent='';classList={add:(...names)=>{this.className=[this.className,...names].join(' ');}};
  constructor(tag){this.tag=tag;}
  append(n){n.parentElement=this;this.children.push(n);}
  replaceChildren(){this.children=[];this.textContent='';}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,fn){this['on'+k]=fn;}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(c=>c!==this);}
  showModal(){} focus(){} close(){this.onclose?.();}
  get value(){return this._value??this.children.find(n=>n.tag==='option')?.value??'';}set value(v){this._value=v;}
  closest(tag){let node=this;while(node){if(node.tag===tag)return node;node=node.parentElement;}return null;}
  querySelector(s){return walk(this).find(n=>s==='[data-payment-manager]'?n.dataset.paymentManager!==undefined:s==='[data-stripe-billing-css]'?n.dataset.stripeBillingCss!==undefined:s==='main'?n.tag==='main':false)||null;}
}
const walk=n=>n.children.flatMap(c=>[c,...walk(c)]);
const text=n=>[n.textContent,...n.children.map(text)].join(' ');
async function moduleUrl(file){
  let source=await readFile(file,'utf8');
  for(const match of [...source.matchAll(/from (['"])([^'"]+)\1/g)]){
    const target=match[2];if(!target.startsWith('.')&&!target.startsWith('/'))continue;
    const resolved=target.startsWith('/')?path.resolve('public','.'+target):path.resolve(path.dirname(file),target);
    source=source.replace(match[0],'from '+JSON.stringify(await moduleUrl(resolved)));
  }
  return 'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
}
async function loadModule(file){return import(await moduleUrl(file));}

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
  const select=walk(main).find(n=>n.tag==='select');for(const p of plans){select.value=p.id;select.onchange();assert.ok(text(host).includes(p.label));assert.ok(text(host).includes('$'+(p.monthlyCents/100).toFixed(2)));if(p.quizLimit)assert.ok(text(host).includes(p.quizLimit+' quiz funnels'));}assert.ok(text(host).includes('exact trial end and first payment date'));assert.ok(!text(host).includes('first payment is expected'));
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
  const {openPaymentManager}=await loadModule('public/member/payment-methods.js');await openPaymentManager({main,call,refresh:async()=>{}});await button(main,'Add or replace payment method').onclick();const check=walk(main).find(n=>n.tag==='input');check.checked=true;check.onchange();await button(main,'Save renewal payment method').onclick();assert.deepEqual(calls,[{action:'payment-setup'},{action:'payment-default'}]);assert.ok(text(main).includes('Payment method successfully updated.'));assert.ok(text(main).includes('4444'));
});

const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
test('payment success is terminal: duplicates, retained handlers and stale adapter callbacks cannot resubmit or replace it',async t=>{
  const {main}=environment(t),confirming=deferred(),verifying=deferred(),calls=[],events={};let confirms=0,refreshes=0,destroyed=0;
  const call=async(url,body)=>{calls.push(body?.action||'summary');if(body?.action==='payment-default')return verifying.promise;return body?{clientSecret:'seti_fixture_secret_scope',publishableKey:'pk_test_Fixture',returnUrl:'https://preview.travelprox.com/dashboard/account/?payment_setup=return'}:{paymentMethod:{brand:'visa',last4:'4242'}};};
  window.Stripe=()=>({elements:()=>({create:()=>({on(name,fn){events[name]=fn;},mount(){events.ready();},destroy(){destroyed++;events.loaderror?.();}})}),confirmSetup:()=>{confirms++;return confirming.promise;}});
  const {openPaymentManager}=await loadModule('public/member/payment-methods.js');await openPaymentManager({main,call,refresh:async()=>{refreshes++;}});
  const begin=button(main,'Add or replace payment method').onclick;await begin();const save=button(main,'Save renewal payment method'),check=walk(main).find(n=>n.tag==='input');check.checked=true;check.onchange();
  const submit=save.onclick,attempt=submit();assert.equal(save.disabled,true);await submit();await begin();check.onchange();assert.equal(save.disabled,true);assert.equal(confirms,1);
  confirming.resolve({setupIntent:{status:'succeeded'}});await settle();assert.equal(calls.filter(a=>a==='payment-default').length,1);assert.ok(!text(main).includes('successfully updated'));await button(main,'Verify replacement').onclick();assert.equal(calls.filter(a=>a==='payment-default').length,1);
  const retry=button(main,'Verify replacement').onclick;verifying.resolve({status:'verified',paymentMethod:{brand:'mastercard',last4:'4444'}});await attempt;
  const before=text(main),count=calls.length;assert.ok(before.includes('Payment method successfully updated.'));assert.ok(before.includes('MASTERCARD •••• 4444'));assert.equal(destroyed,1);
  assert.deepEqual(walk(main).filter(n=>n.tag==='button').map(n=>n.textContent),['Done']);assert.equal(walk(main).filter(n=>n.tag==='input').length,0);assert.equal(walk(main).filter(n=>n.className==='stripe-mount').length,0);
  assert.ok(walk(main).find(n=>n.className?.includes('payment-method-success')));assert.equal(save.disabled,true);
  await submit();await retry();await begin();events.ready();events.loaderror();check.onchange();assert.equal(calls.length,count);assert.equal(confirms,1);assert.equal(text(main),before);
  button(main,'Done').onclick();assert.equal(main.querySelector('[data-payment-manager]'),null);assert.equal(refreshes,1);
});
test('payment verification retry is serialized and its successful confirmation cannot be overwritten',async t=>{
  const {main}=environment(t),pending=deferred(),events={};let checks=0,confirms=0;
  const call=async(url,body)=>{if(body?.action==='payment-default'){checks++;if(checks===1)throw Error('lost response');return pending.promise;}return body?{clientSecret:'seti_fixture_secret_scope',publishableKey:'pk_test_Fixture',returnUrl:'https://preview.travelprox.com/dashboard/account/'}:{paymentMethod:{brand:'visa',last4:'4242'}};};
  window.Stripe=()=>({elements:()=>({create:()=>({on(n,f){events[n]=f;},mount(){events.ready();},destroy(){}})}),confirmSetup:async()=>{confirms++;return {};}});
  const {openPaymentManager}=await loadModule('public/member/payment-methods.js');await openPaymentManager({main,call,refresh:async()=>{}});await button(main,'Add or replace payment method').onclick();const input=walk(main).find(n=>n.tag==='input');input.checked=true;input.onchange();const save=button(main,'Save renewal payment method');await save.onclick();assert.equal(save.disabled,true);
  const retry=button(main,'Verify replacement').onclick,attempt=retry();await retry();await save.onclick();assert.equal(checks,2);assert.equal(confirms,1);
  pending.resolve({status:'verified',paymentMethod:{brand:'visa',last4:'1234'}});await attempt;await retry();assert.equal(checks,2);assert.ok(text(main).includes('VISA •••• 1234'));assert.ok(text(main).includes('Payment method successfully updated.'));
});
test('returning payment verification renders only verified masked details and Done, without a new setup',async t=>{
  const {main}=environment(t),calls=[];
  const call=async(url,body)=>{calls.push(body?.action||'summary');return body?{status:'verified',paymentMethod:{brand:'visa',last4:'1234'}}:{pending:true,paymentMethod:{brand:'visa',last4:'4242'}};};
  const {openPaymentManager}=await loadModule('public/member/payment-methods.js');await openPaymentManager({main,call,refresh:async()=>{},returning:true});assert.deepEqual(calls,['summary','payment-default']);assert.deepEqual(walk(main).filter(n=>n.tag==='button').map(n=>n.textContent),['Done']);assert.ok(text(main).includes('1234'));assert.ok(!text(main).includes('4242'));
});
test('closing the payment manager ignores a late verification response',async t=>{
  const {main}=environment(t),pending=deferred();let refreshes=0;
  const {openPaymentManager}=await loadModule('public/member/payment-methods.js');
  const opening=openPaymentManager({main,returning:true,refresh:async()=>{refreshes++;},call:async(url,body)=>body?pending.promise:{pending:true}});await settle();button(main,'Close').onclick();pending.resolve({status:'verified',paymentMethod:{brand:'visa',last4:'1234'}});await opening;assert.equal(main.querySelector('[data-payment-manager]'),null);assert.equal(refreshes,0);
});
test('TPX-authored billing copy uses natural terminology while technical integrations and billing disclosures remain intact',async()=>{
  const paths=['public/auth/billing.js','public/auth/account/index.html','public/member/account-view.js','public/member/native-billing.js','public/member/payment-methods.js','public/billing/stripe-ui.js'];
  const sources=await Promise.all(paths.map(p=>readFile(p,'utf8')));
  for(let i=0;i<sources.length;i++){const literals=sources[i].match(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g)||[];assert.ok(!literals.some(s=>/\bStripe\b/.test(s)),paths[i]);}
  const css=await readFile('public/billing/embedded.css','utf8');assert.match(css,/\.native-billing-dialog \.payment-method-success\{color:#86efac/);
  assert.ok(sources[2].includes('Billing identity: Callista Digital'));assert.ok(sources[0].includes('TPX never receives card numbers or security codes.'));assert.ok(sources[4].includes('Save this replacement as the default for my future membership renewals.'));assert.ok(sources[5].includes('https://js.stripe.com/v3/'));assert.ok(sources[5].includes('window.Stripe(publicKey)'));
});


test('enrollment account link is conditional, meaningful and uses a readable secondary style instead of the blank gold CTA',async t=>{
  const {host}=environment(t),{appendEnrollmentActions,renderBilling}=await loadModule('public/auth/billing.js');let checks=0;
  appendEnrollmentActions(host,{onCheck:()=>{checks++;}});assert.equal(walk(host).filter(n=>n.tag==='a').length,0);button(host,'Check membership status').onclick();assert.equal(checks,1);
  host.replaceChildren();appendEnrollmentActions(host,{onCheck:()=>{},canManageBilling:true});const link=walk(host).find(n=>n.tag==='a');assert.equal(link.textContent,'Manage account & billing');assert.equal(link.href,'/dashboard/account/');assert.equal(link.className,'billing-secondary enrollment-manage-link');assert.ok(!link.className.split(' ').includes('cta'));
  globalThis.fetch=async()=>({ok:true,json:async()=>({eligible:false,checkout:{status:'complete'}})});
  assert.equal((await renderBilling({getIdToken:async()=> 'fixture'})).canManageBilling,true);
  globalThis.fetch=async()=>({ok:true,json:async()=>({eligible:false,checkout:{status:'open'}})});
  assert.equal((await renderBilling({getIdToken:async()=> 'fixture'})).canManageBilling,false);
});
const flightPlans=[['launch','Launch',700,0,false],['economy','Economy',1900,2,false],['business','Business Class',3900,5,true],['first','First Class',5900,10,true]].map(([id,label,monthlyCents,quizLimit,advancedBranding])=>({id,label,monthlyCents,quizLimit,advancedBranding}));
function downgradeQuote(plan='economy',trial=false){return {id:'verified-quote',kind:'downgrade',current:flightPlans[3],proposed:flightPlans.find(p=>p.id===plan),effectiveAt:'2027-01-14T17:30:00Z',expiresAt:'2027-01-01T17:00:00Z',trialEndsAt:trial?'2027-01-14T17:30:00Z':null,prorationCharge:0,prorationCredit:0,dueNow:0,nextInvoiceAmount:null,currency:'usd',features:{current:{funnels:10,whiteLabel:true,customDomain:true},proposed:{funnels:plan==='launch'?0:2,whiteLabel:false,customDomain:false}}};}
for(const [plan,trial]of [['economy',false],['launch',true]])test('downgrade review shows both classes, benefits and verified timing for '+plan+(trial?' during trial':''),async t=>{
  const {main}=environment(t),q=downgradeQuote(plan,trial),requests=[];let confirmed;
  const {createNativeBilling}=await loadModule('public/member/native-billing.js');const {dateLabel}=await loadModule('public/member/account-view.js');
  const native=createNativeBilling({main,billing:{membership:{plan:'first'},plans:flightPlans},call:async(url,data)=>{requests.push(data);return data.action==='native-preview'?{quote:q}:{operation:{kind:'downgrade',status:'scheduled',plan,effectiveAt:q.effectiveAt}};},refresh:async op=>{confirmed=op;}});
  native.openPlans();assert.ok(text(main).includes('2 quiz funnels'));assert.ok(!text(main).includes('2 quizzes'));await button(main,'Review '+q.proposed.label).onclick();
  const copy=text(main);for(const phrase of ['Current flight class · First Class','Proposed lower flight class · '+q.proposed.label,'10 quiz funnels',q.features.proposed.funnels+' quiz funnels','Advanced branding included','Advanced branding not included','Custom domain included','Custom domain not included','Marketing Brief, Prompt Studio and Mr. Prompterson','Monthly savings',dateLabel(q.effectiveAt),'All existing First Class features remain available','Your existing websites, quiz funnels and leads are retained','only once the downgrade takes effect'])assert.ok(copy.includes(phrase),phrase);
  assert.ok(copy.includes(plan==='launch'?'$7.00':'$19.00'));assert.ok(copy.includes(plan==='launch'?'$52.00':'$40.00'));assert.ok(!copy.includes('2027-01-01T17:00:00Z'));
  const check=walk(main).find(n=>n.tag==='input');assert.equal(button(main,'Confirm membership change').disabled,true);check.checked=true;check.onchange();await button(main,'Confirm membership change').onclick();assert.deepEqual(requests.at(-1),{action:'native-confirm',quoteId:q.id,confirmed:true});assert.equal(confirmed.effectiveAt,q.effectiveAt);
});
test('Account prominently shows server-scheduled downgrade timing and current-benefit protection after confirmation or refresh',async t=>{
  const {main}=environment(t),{renderAccount,dateLabel}=await loadModule('public/member/account-view.js');
  const membership={plan:'first',label:'First Class',source:'subscription',subscriptionStatus:'active',active:true,monthlyCents:5900,nextBillingAt:'2027-02-01T12:00:00Z',accessUntil:'2027-02-01T12:00:00Z'};
  const effectiveAt='2027-01-14T17:30:00Z',options={account:{profile:{name:'Test',email:'test@example.invalid'}},billing:{membership,plans:flightPlans,retention:{alternatives:[]},portalAvailable:false},saveProfile:async()=>{},logout:()=>{}};
  for(const viaOperation of [true,false]){
    const m={...membership,...(!viaOperation?{scheduledChange:{plan:'economy',effectiveAt}}:{})};
    renderAccount(main,{...options,billing:{...options.billing,membership:m},...(viaOperation?{billingOperation:{kind:'downgrade',status:'scheduled',plan:'economy',effectiveAt}}:{})});
    const banner=walk(main).find(n=>n.className==='account-scheduled-downgrade');assert.ok(banner);const copy=text(banner);assert.ok(copy.includes('Scheduled downgrade · Economy'));assert.ok(copy.includes('First Class benefits until '+dateLabel(effectiveAt)));assert.ok(copy.includes('$19 / month'));assert.ok(copy.includes('Save $40 / month'));assert.ok(copy.includes('websites, quiz funnels and leads are retained'));assert.ok(!copy.includes(dateLabel(m.nextBillingAt)));
  }
  renderAccount(main,{...options,billing:{...options.billing,membership:{...membership,scheduledChange:{plan:'economy',effectiveAt:'unverified'}}}});assert.ok(!walk(main).some(n=>n.className==='account-scheduled-downgrade'));
});
test('customer-facing enrollment, comparisons, upgrades and billing copy consistently names quiz funnels without changing capacities',async t=>{
  environment(t);const files=['public/auth/billing.js','public/member/native-billing.js','public/member/account-view.js','public/member/upgrade.js','src/components/public/MembershipPlans.jsx'];
  for(const file of files){const source=await readFile(file,'utf8');assert.ok(!/\bquizzes\b|Quiz capacity|quiz limits/.test(source),file);}
});

test('returning and failed-payment subscribers get Account access without a second checkout form',async t=>{
  const {main,host}=environment(t);
  const {renderBilling,appendEnrollmentActions}=await loadModule('public/auth/billing.js');
  for(const [recovery,label] of [['returning','previous subscription ended'],['payment','review any open invoice'],['expired','access has ended']]){
    globalThis.fetch=async()=>({ok:true,json:async()=>({eligible:false,recovery})});
    const view=await renderBilling({getIdToken:async()=> 'fixture'});
    appendEnrollmentActions(host,{...view,onCheck(){}});
    assert.ok(text(host).includes(label));
    assert.ok(walk(main).some(n=>n.href==='/dashboard/account/'));
    assert.ok(!walk(main).some(n=>n.tag==='form'));
  }
});

test('verified Account profile is visible while Stripe details load without enabling billing actions',async t=>{
  const {main}=environment(t),{renderAccount}=await loadModule('public/member/account-view.js');
  const account={profile:{name:'Preview Member',email:'preview@example.test'}};
  const membership={label:'Economy',source:'subscription',active:true,plan:'economy'};
  renderAccount(main,{account,billing:{membership,plans:[],loading:true}});
  assert.match(text(main),/Account & membership/);
  assert.match(text(main),/Preview Member|preview@example\.test/);
  assert.match(text(main),/Access confirmed/);
  assert.match(text(main),/Loading billing details/);
  assert.doesNotMatch(text(main),/Membership inactive|Cancel membership|Manage payment method/);
  assert.equal(button(main,'Save profile').disabled,true);
});
