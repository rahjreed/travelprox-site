import {test} from 'node:test';
import assert from 'node:assert/strict';
import {portalFixture} from './portal-fixture.js';
import {uid} from './billing-fixture.js';
import {paymentSummary,startPaymentSetup,finishPaymentSetup} from '../server/billing-payments.js';
import {previewNativeChange} from '../server/billing-native.js';
import {accountSummary} from '../server/accounts.js';
import {createPortalSession} from '../server/billing-portal.js';
async function fixture(){
  const f=await portalFixture();Object.assign(f.config,{nativeEnabled:true,embeddedEnabled:true,publishableKey:'pk_test_Fixture'});
  const intents=new Map(),keys=new Map(),calls=[];let count=0;
  f.subscription.default_payment_method='pm_old';
  const methods={pm_old:{id:'pm_old',livemode:false,customer:'cus_fixture',type:'card',card:{brand:'visa',last4:'4242',exp_month:12,exp_year:2030}},pm_new:{id:'pm_new',livemode:false,customer:'cus_fixture',type:'card',card:{brand:'mastercard',last4:'4444',exp_month:11,exp_year:2031}}};
  f.stripe.paymentMethods={retrieve:async id=>structuredClone(methods[id])};
  f.stripe.setupIntents={create:async(p,o)=>{if(keys.has(o.idempotencyKey))return structuredClone(keys.get(o.idempotencyKey));const v={id:'seti_'+(++count),livemode:false,status:'requires_payment_method',client_secret:'seti_'+count+'_secret_fixture',...p};intents.set(v.id,v);keys.set(o.idempotencyKey,v);calls.push({kind:'setup',params:p});return structuredClone(v);},retrieve:async id=>structuredClone(intents.get(id))};
  f.stripe.subscriptions.update=async(id,p,o)=>{if(keys.has(o.idempotencyKey))return keys.get(o.idempotencyKey);calls.push({kind:'default',params:p});if(!f.ignoreDefault)f.subscription.default_payment_method=p.default_payment_method;const v=structuredClone(f.subscription);keys.set(o.idempotencyKey,v);return v;};
  return Object.assign(f,{methods,intents,calls});
}
const start=f=>startPaymentSetup(f.db,uid,{action:'payment-setup'},f);
const finish=f=>finishPaymentSetup(f.db,uid,{action:'payment-default'},f);
const reject=(fn,code)=>assert.rejects(fn,e=>e.message===code);
test('payment summary exposes only verified masked method details',async()=>{
  const f=await fixture(),r=await paymentSummary(f.db,uid,f);assert.deepEqual(r.paymentMethod,{type:'card',brand:'visa',last4:'4242'});const json=JSON.stringify(r);assert.ok(!json.includes('exp_'));assert.ok(!json.includes('pm_old'));assert.ok(!json.includes('cus_fixture'));
});
test('concurrent setup and lost responses reuse one off-session SetupIntent without replacing the working method',async()=>{
  const f=await fixture(),responses=await Promise.all([start(f),start(f),start(f)]);assert.equal(f.intents.size,1);assert.equal(new Set(responses.map(r=>r.clientSecret)).size,1);assert.equal(f.subscription.default_payment_method,'pm_old');assert.equal(f.calls[0].params.usage,'off_session');assert.deepEqual(f.calls[0].params.automatic_payment_methods,{enabled:true});assert.equal(f.calls[0].params.payment_method_types,undefined);
  const g=await fixture(),create=g.stripe.setupIntents.create;let first=true;g.stripe.setupIntents.create=async(...args)=>{const r=await create(...args);if(first){first=false;throw Error('lost response');}return r;};await assert.rejects(()=>start(g));await start(g);assert.equal(g.intents.size,1);
});
test('failed, processing and additional-authentication setups cannot replace the current default',async()=>{
  for(const status of ['requires_payment_method','requires_action','processing','canceled']){const f=await fixture();await start(f);f.intents.get('seti_1').status=status;const r=await finish(f);assert.equal(r.status,'pending');assert.equal(f.subscription.default_payment_method,'pm_old');assert.equal(f.calls.filter(c=>c.kind==='default').length,0);}
});
test('only succeeded customer-bound SetupIntent can set a renewal default, verify it and replay safely',async()=>{
  const f=await fixture(),trial=f.subscription.trial_end,grant=structuredClone(f.db.docs.get(f.path+'/entitlements/current'));await start(f);Object.assign(f.intents.get('seti_1'),{status:'succeeded',payment_method:'pm_new'});
  const results=await Promise.allSettled([finish(f),finish(f)]);assert.ok(results.some(r=>r.status==='fulfilled'&&r.value.status==='verified'));assert.equal(f.subscription.default_payment_method,'pm_new');assert.equal((await finish(f)).status,'verified');assert.equal(f.calls.filter(c=>c.kind==='default').length,1);assert.equal(f.subscription.trial_end,trial);assert.deepEqual(f.db.docs.get(f.path+'/entitlements/current'),grant);assert.equal(f.methods.pm_old.customer,'cus_fixture');
});
test('foreign intents, methods and browser-selected identifiers are rejected without replacing the default',async()=>{
  for(const foreign of ['intent','method','workspace','live']){const f=await fixture();await start(f);const intent=f.intents.get('seti_1');Object.assign(intent,{status:'succeeded',payment_method:'pm_new'});if(foreign==='intent')intent.customer='cus_foreign';if(foreign==='method')f.methods.pm_new.customer='cus_foreign';if(foreign==='workspace')intent.metadata.tpx_workspace='other';if(foreign==='live')intent.livemode=true;await assert.rejects(()=>finish(f));assert.equal(f.subscription.default_payment_method,'pm_old');}
  const f=await fixture();await reject(()=>startPaymentSetup(f.db,uid,{action:'payment-setup',customer:'cus_other'},f),'invalid-payment-action');await reject(()=>finishPaymentSetup(f.db,uid,{action:'payment-default',paymentMethod:'pm_new'},f),'invalid-payment-action');await reject(()=>startPaymentSetup(f.db,'foreign',{action:'payment-setup'},f),'account-not-provisioned');
});
test('success waits for a fresh default verification and recovers a lost update response',async()=>{
  const f=await fixture();await start(f);Object.assign(f.intents.get('seti_1'),{status:'succeeded',payment_method:'pm_new'});f.ignoreDefault=true;await reject(()=>finish(f),'payment-default-not-verified');assert.equal(f.db.docs.get(f.path+'/billing/test').paymentSetup.status,'applying');
  const g=await fixture();await start(g);Object.assign(g.intents.get('seti_1'),{status:'succeeded',payment_method:'pm_new'});const update=g.stripe.subscriptions.update;let first=true;g.stripe.subscriptions.update=async(...args)=>{const r=await update(...args);if(first){first=false;throw Error('lost response');}return r;};await assert.rejects(()=>finish(g));assert.equal((await finish(g)).status,'verified');assert.equal(g.calls.filter(c=>c.kind==='default').length,1);
});
test('schedule renewal defaults follow a verified replacement without rewriting retention discounts or scheduled membership changes',async()=>{
  const f=await fixture();f.subscription.schedule='sub_sched_retention';let schedule={id:'sub_sched_retention',livemode:false,customer:'cus_fixture',subscription:'sub_fixture',default_settings:{default_payment_method:'pm_old'},phases:[{items:[{price:'price_first',quantity:1}],discounts:[{coupon:'retention'}],start_date:1,end_date:2},{items:[{price:'price_economy',quantity:1}],discounts:[],start_date:2}]};const phases=structuredClone(schedule.phases);
  f.stripe.subscriptionSchedules={retrieve:async()=>structuredClone(schedule),update:async(id,p)=>{f.calls.push({kind:'schedule-default',params:p});schedule.default_settings=p.default_settings;return structuredClone(schedule);}};
  await start(f);Object.assign(f.intents.get('seti_1'),{status:'succeeded',payment_method:'pm_new'});assert.equal((await finish(f)).status,'verified');assert.equal(schedule.default_settings.default_payment_method,'pm_new');assert.deepEqual(schedule.phases,phases);assert.deepEqual(f.calls.find(c=>c.kind==='schedule-default').params,{default_settings:{default_payment_method:'pm_new'}});
});
test('an unsupported explicit phase default leaves hosted payment fallback accessible and cannot replay a superseded setup',async()=>{
  const f=await fixture();f.subscription.schedule='sub_sched_external';f.stripe.subscriptionSchedules={retrieve:async()=>({id:'sub_sched_external',livemode:false,customer:'cus_fixture',subscription:'sub_fixture',phases:[{default_payment_method:'pm_old'}]})};
  await start(f);Object.assign(f.intents.get('seti_1'),{status:'succeeded',payment_method:'pm_new'});await reject(()=>finish(f),'payment-schedule-needs-portal');assert.equal(f.subscription.default_payment_method,'pm_old');assert.equal(f.db.docs.get(f.path+'/billing/test').paymentSetup.status,'canceled');
  assert.equal((await createPortalSession(f.db,uid,{action:'portal',purpose:'payment'},f)).mode,'test');await reject(()=>finish(f),'payment-setup-required');await start(f);assert.equal(f.intents.size,2);
});
test('financial-operation lock, lifetime grants and Super Admin privileges remain protected',async()=>{
  const f=await fixture();f.db.docs.get(f.path+'/billing/test').nativeOperation={status:'executing'};await reject(()=>start(f),'billing-operation-pending');delete f.db.docs.get(f.path+'/billing/test').nativeOperation;
  f.db.docs.get(f.path+'/billing/test').paymentSetup={status:'applying'};await reject(()=>previewNativeChange(f.db,uid,{action:'native-preview',kind:'change',plan:'first'},f),'billing-operation-pending');
  const grant={source:'complimentary',plan:'first',status:'active',lifetime:true,validUntil:null};f.db.docs.set(f.path+'/entitlements/current',grant);f.db.docs.set('platformAdmins/'+uid,{active:true,role:'super-admin'});await assert.rejects(()=>start(f));assert.equal(f.intents.size,0);assert.deepEqual(f.db.docs.get(f.path+'/entitlements/current'),grant);assert.equal((await accountSummary(f.db,uid)).superAdmin,true);
});
