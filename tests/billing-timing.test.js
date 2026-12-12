import {test} from 'node:test';
import assert from 'node:assert/strict';
import {authorizeTiming,runTiming,timingObservation,timingPath,timingApp,alignmentTarget} from '../server/billing-timing.js';
import {AuditStore} from './integration-fixture.js';
import {createHandler} from '../api/billing.js';

const now=1796960000000,secret='isolated-diagnostic-secret-at-least-32-characters';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/multi-tenant-foundation',TPX_LR3B_TIMING_EXPIRES_AT:new Date(now+3600000).toISOString(),TPX_LR3B_TIMING_SECRET:secret};
const req={headers:{authorization:'Bearer '+secret}};
const reject=(fn,code)=>assert.rejects(fn,e=>e.message===code);

test('historical fixture alignment cannot move backwards or cross another renewal',()=>{
  const sub={status:'past_due',items:{data:[{current_period_end:Math.floor(now/1000)+86400}]}};
  assert.equal(alignmentTarget({frozen_time:Math.floor(now/1000)-86400},sub,now),Math.floor(now/1000)+60);
  assert.equal(alignmentTarget({frozen_time:Math.floor(now/1000)+120},sub,now),null);
  assert.throws(()=>alignmentTarget({frozen_time:0},{...sub,status:'active'},now));
  assert.throws(()=>alignmentTarget({frozen_time:0},{...sub,items:{data:[{current_period_end:Math.floor(now/1000)+30}]}},now));
});

test('timing credential is branch-bound, expiring and unavailable in production',()=>{
  authorizeTiming(req,env,now);
  for(const patch of [{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'main'},{TPX_LR3B_TIMING_EXPIRES_AT:new Date(now).toISOString()},{TPX_LR3B_TIMING_EXPIRES_AT:''}])assert.throws(()=>authorizeTiming(req,{...env,...patch},now),e=>e.status===404);
  assert.throws(()=>authorizeTiming({headers:{}},env,now),e=>e.status===401);
  assert.throws(()=>authorizeTiming({headers:{authorization:'Bearer wrong'}},env,now),e=>e.status===401);
});

test('timing route fails before subscriber authentication or database access and preserves normal route authentication',async t=>{
  const previous={...process.env};Object.assign(process.env,env,{TPX_LR3B_TIMING_EXPIRES_AT:new Date(Date.now()+3600000).toISOString()});
  t.after(()=>{for(const key of Object.keys(env)){if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];}});
  let touched=false,identities=0;
  const handler=createHandler({configuration:()=>({}),identity:async()=>{identities++;throw Error('ordinary-auth');},connect:async()=>{touched=true;throw Error('unexpected-database');}});
  const invoke=async request=>{const res={setHeader(){},status(code){this.statusCode=code;return this;},json(value){this.data=value;return this;}};await handler(request,res);return res;};
  assert.equal((await invoke({method:'POST',query:{timing:'lr3b'},headers:{}})).statusCode,401);
  assert.equal((await invoke({method:'GET',query:{timing:'lr3b'},headers:req.headers})).statusCode,405);
  process.env.VERCEL_ENV='production';assert.equal((await invoke({method:'POST',query:{timing:'lr3b'},headers:req.headers})).statusCode,404);
  process.env.VERCEL_ENV='preview';process.env.TPX_LR3B_TIMING_EXPIRES_AT=new Date(0).toISOString();assert.equal((await invoke({method:'POST',query:{timing:'lr3b'},headers:req.headers})).statusCode,404);
  assert.equal(touched,false);assert.equal(identities,0);
  assert.equal((await invoke({method:'GET',query:{},headers:req.headers})).statusCode,503);assert.equal(identities,1);
});

test('caller cannot select subscriber identifiers, plans or timestamps',async()=>{
  let touched=false;const db={runTransaction:()=>{touched=true;}};
  for(const input of [{action:'status',customerId:'cus_existing'},{action:'status',now},{action:'delete'},{action:'status',plan:'first'}])await reject(()=>runTiming(db,null,{},input),'invalid-timing-action');
  assert.equal(touched,false);
});

test('wrong account fails before reading or writing any document',async()=>{
  let touched=false;const db={runTransaction:()=>{touched=true;}};
  await reject(()=>runTiming(db,{accounts:{retrieve:async()=>({id:'acct_foreign'})}},{configured:true,syncEnabled:true,accountId:'acct_1UeuTd8c4pFptBOL'},{action:'initialize'}),'timing-account-mismatch');
  assert.equal(touched,false);
});

test('foreign existing customer cannot be mutated; fixture lease is released',async()=>{
  const db=new AuditStore();db.docs.set(timingPath,{id:'run',createdAt:now,customerId:'cus_foreign',subscriptionId:'sub_fixture',clockId:'clock_fixture',observations:[]});
  db.docs.set('users/existing',{preserve:true});const before=structuredClone(db.docs.get('users/existing'));
  let mutated=false;
  const stripe={accounts:{retrieve:async()=>({id:'acct_1UeuTd8c4pFptBOL'})},customers:{retrieve:async()=>({id:'cus_foreign',livemode:false,metadata:{tpx_app:'travel-pro-x'}})},subscriptions:{update:()=>{mutated=true;}}};
  await reject(()=>runTiming(db,stripe,{configured:true,syncEnabled:true,accountId:'acct_1UeuTd8c4pFptBOL'},{action:'fail-renewal'},{now}),'timing-foreign-customer');
  assert.equal(mutated,false);assert.deepEqual(db.docs.get('users/existing'),before);assert.equal(db.docs.get(timingPath).lease,null);
});

test('concurrent requests cannot acquire the fixture lease',async()=>{
  const db=new AuditStore();db.docs.set(timingPath,{id:'run',subscriptionId:'sub_fixture',lease:{token:'held',expiresAt:now+1000}});
  await reject(()=>runTiming(db,{accounts:{retrieve:async()=>({id:'acct_1UeuTd8c4pFptBOL'})}},{configured:true,syncEnabled:true,accountId:'acct_1UeuTd8c4pFptBOL'},{action:'status'},{now}),'timing-operation-busy');
  assert.equal(db.docs.get(timingPath).lease.token,'held');
});

test('aged empty initialization review retains lineage and recovers a lost clock response without creating another clock',async()=>{
  const db=new AuditStore(),run={id:'aged-run',createdAt:now-24*3600000,frozenStart:12345,clockId:null,customerId:null,subscriptionId:null,successMethod:null,closed:false};
  db.docs.set(timingPath,run);let creates=0;
  const stripe={accounts:{retrieve:async()=>({id:'acct_1UeuTd8c4pFptBOL'})},testHelpers:{testClocks:{list:async()=>({has_more:false,data:[{id:'clock_recovered',name:'TPX LR3B isolated aged-run',livemode:false,frozen_time:12345,status:'ready'}]}),create:()=>{creates++;}}}};
  const config={configured:true,syncEnabled:true,accountId:'acct_1UeuTd8c4pFptBOL'};
  await reject(()=>runTiming(db,stripe,config,{action:'initialize'},{now}),'timing-partial-requires-review');
  const result=await runTiming(db,stripe,config,{action:'review-initialization'},{now});
  assert.equal(result.runId,run.id);assert.equal(result.clockId,'clock_recovered');assert.equal(creates,0);
  assert.equal(db.docs.get(timingPath).createdAt,now);assert.equal(db.docs.get(timingPath).setupReviews[0].previousCreatedAt,run.createdAt);
  await reject(()=>runTiming(db,stripe,config,{action:'review-initialization'},{now}),'timing-review-not-empty');
});

test('initialization review refuses incomplete clock listings and ambiguous matches without clearing the age guard',async()=>{
  for(const clocks of [{has_more:true,data:[]},{has_more:false,data:[{name:'TPX LR3B isolated run',livemode:true,frozen_time:123,status:'ready'}]}]){
    const db=new AuditStore();db.docs.set(timingPath,{id:'run',createdAt:now-24*3600000,frozenStart:123,clockId:null,customerId:null,subscriptionId:null});
    const stripe={accounts:{retrieve:async()=>({id:'acct_1UeuTd8c4pFptBOL'})},testHelpers:{testClocks:{list:async()=>clocks}}};
    await assert.rejects(()=>runTiming(db,stripe,{configured:true,syncEnabled:true,accountId:'acct_1UeuTd8c4pFptBOL'},{action:'review-initialization'},{now}));
    assert.equal(db.docs.get(timingPath).createdAt,now-24*3600000);assert.equal(db.docs.get(timingPath).lease,null);
  }
});

test('provider-derived grace uses the real serving gate immediately before, exactly at and after 72 hours',async()=>{
  const failure=1796900000;
  const price={id:'price_business',livemode:false,active:true,currency:'usd',unit_amount:3900,type:'recurring',billing_scheme:'per_unit',recurring:{interval:'month',interval_count:1,usage_type:'licensed'},product:{active:true,livemode:false,metadata:{tpx_app:'travel-pro-x',tpx_plan:'business'}}};
  const invoice={id:'in_failed',livemode:false,customer:'cus_fixture',subscription:'sub_fixture',status:'open',billing_reason:'subscription_cycle',attempted:true,attempt_count:1,amount_remaining:3900,currency:'usd',period_start:failure-10,created:failure-10};
  const sub={id:'sub_fixture',customer:'cus_fixture',test_clock:'clock_fixture',metadata:{tpx_app:timingApp,tpx_fixture:'run'},livemode:false,status:'past_due',items:{data:[{price,quantity:1,current_period_end:failure+30*86400}],has_more:false},latest_invoice:invoice};
  const stripe={invoices:{list:async()=>({data:[{...invoice,id:'in_prior',status:'paid',amount_paid:3900,period_end:invoice.period_start}],has_more:false})},invoicePayments:{list:async()=>({data:[{invoice:invoice.id,payment:{type:'payment_intent',payment_intent:'pi_fixture'}}],has_more:false})},charges:{list:async()=>({data:[{livemode:false,customer:'cus_fixture',payment_intent:'pi_fixture',status:'failed',created:failure}],has_more:false})},events:{list:async()=>({data:[{livemode:false,type:'invoice.payment_failed',created:failure,data:{object:invoice}}],has_more:false})}};
  const run={id:'run',customerId:'cus_fixture',clockId:'clock_fixture'};
  const result=await timingObservation(stripe,run,sub,{frozen_time:failure+1},{prices:{business:price.id}});
  assert.equal(result.grace.endsAt-result.grace.startsAt,72*3600000);
  assert.equal(result.boundary.before.active,true);assert.equal(result.boundary.before.plan,'business');assert.equal(result.boundary.before.funnels,5);
  assert.equal(result.boundary.exact.active,false);assert.equal(result.boundary.after.active,false);
  assert.equal(result.boundary.before.at,result.grace.endsAt-1);
  await reject(()=>timingObservation(stripe,{...run,customerId:'cus_other'},sub,{frozen_time:failure+1},{prices:{business:price.id}}),'timing-binding-mismatch');
});
