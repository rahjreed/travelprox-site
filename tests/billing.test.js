import {test} from 'node:test';
import assert from 'node:assert/strict';
import {provisionIndividual} from '../server/accounts.js';
import {billingConfig,billingPlans,billingSummary,createCheckout,validatePrice,billingOrigin} from '../server/billing.js';
import {plans} from '../src/config/plans.js';
import {createHandler} from '../api/billing.js';
import {HttpError} from '../server/http.js';

class MemoryStore{
  docs=new Map();queue=Promise.resolve();
  async runTransaction(fn){const previous=this.queue;let release;this.queue=new Promise(resolve=>{release=resolve;});await previous;const docs=structuredClone(this.docs);let writing=false;try{const result=await fn({list:async(collection,{limit=50,after=''}={})=>[...docs].filter(([p])=>p.startsWith(collection+'/')&&p.split('/').length===collection.split('/').length+1&&p.split('/').at(-1)>after).sort(([a],[b])=>a.localeCompare(b)).slice(0,limit).map(([p,data])=>({id:p.split('/').at(-1),data:structuredClone(data)})),get:async path=>{assert.equal(writing,false);return structuredClone(docs.get(path)||null);},set:(path,value)=>{writing=true;docs.set(path,structuredClone(value));}});this.docs=docs;return result;}finally{release();}}
}
const env={VERCEL_ENV:'preview',TPX_STRIPE_TEST_CHECKOUT:'true',STRIPE_TEST_ACCOUNT_ID:'acct_1UeuTd8c4pFptBOL',STRIPE_TEST_SECRET_KEY:'rk_test_unitFixtureNotACredential',...Object.fromEntries(Object.keys(plans).map(id=>['STRIPE_TEST_PRICE_'+id.toUpperCase(),'price_'+id]))};
const config=billingConfig(env),uid='billing-alice';
function price(plan){return {id:config.prices[plan],livemode:false,active:true,currency:'usd',unit_amount:plans[plan].monthlyCents,type:'recurring',billing_scheme:'per_unit',recurring:{interval:'month',interval_count:1,usage_type:'licensed'},product:{active:true,livemode:false,metadata:{tpx_app:'travel-pro-x',tpx_plan:plan}}};}
function fakeStripe(){
  const customers=new Map(),sessions=new Map(),keys=new Map();let customerCount=0,sessionCount=0;
  const stripe={customersData:customers,sessionsData:sessions,subscriptionData:[],lastParams:null,
    accounts:{retrieve:async()=>({id:config.accountId})},prices:{retrieve:async id=>price(Object.keys(config.prices).find(plan=>config.prices[plan]===id))},
    customers:{create:async(params,{idempotencyKey})=>{if(keys.has(idempotencyKey))return structuredClone(keys.get(idempotencyKey));const value={id:'cus_'+(++customerCount),livemode:false,...params};customers.set(value.id,value);keys.set(idempotencyKey,value);return structuredClone(value);},retrieve:async id=>structuredClone(customers.get(id))},
    subscriptions:{list:async()=>({data:stripe.subscriptionData,has_more:false})},
    checkout:{sessions:{create:async(params,{idempotencyKey})=>{stripe.lastParams=params;if(keys.has(idempotencyKey))return structuredClone(keys.get(idempotencyKey));const value={id:'cs_test_'+(++sessionCount),livemode:false,status:'open',url:'https://checkout.stripe.com/c/pay/cs_test_'+sessionCount,expires_at:Math.floor(Date.now()/1000)+86400,...params};if(params.ui_mode==='embedded_page'){value.url=null;value.client_secret=value.id+'_secret_fixture';}sessions.set(value.id,value);keys.set(idempotencyKey,value);return structuredClone(value);},expire:async id=>{const session=sessions.get(id);if(session.status==='complete')throw Error('complete');session.status='expired';return structuredClone(session);},retrieve:async id=>structuredClone(sessions.get(id)),list:async({customer})=>({data:[...sessions.values()].filter(s=>s.customer===customer).map(s=>structuredClone(s)),has_more:false})}}
  };return stripe;
}
async function fixture(){const db=new MemoryStore(),user={uid,email:'billing@example.invalid',name:'Billing fixture'},workspace=(await provisionIndividual(db,user)).workspaceId;const stripe=fakeStripe();return {db,user,workspace,stripe,path:'workspaces/'+workspace+'/billing/test',grant:'workspaces/'+workspace+'/entitlements/current'};}
const rejectCode=(fn,code)=>assert.rejects(fn,error=>error.message===code);
const embeddedConfig=billingConfig({...env,TPX_STRIPE_TEST_SYNC:'true',TPX_STRIPE_TEST_EMBEDDED:'true',STRIPE_TEST_PUBLISHABLE_KEY:'pk_test_UnitFixture'});
for(const plan of ['launch','economy','business','first'])test(plan+' embedded checkout is server-priced with seven-day trial and cannot activate browser-side',async()=>{
  const f=await fixture(),before=structuredClone(f.db.docs.get(f.grant));
  const result=await createCheckout(f.db,uid,{plan,ui:'embedded'},{config:embeddedConfig,stripe:f.stripe});
  assert.equal(result.ui,'embedded');assert.match(result.clientSecret,/^cs_test_.*_secret_/);assert.equal(result.publishableKey,'pk_test_UnitFixture');assert.equal(result.url,undefined);
  const p=f.stripe.lastParams;assert.equal(p.ui_mode,'embedded_page');assert.equal(p.redirect_on_completion,'if_required');assert.equal(p.return_url,billingOrigin+'/auth/account/?checkout=return');assert.equal(p.success_url,undefined);assert.equal(p.subscription_data.trial_period_days,7);assert.equal(p.payment_method_collection,'always');assert.equal(p.line_items[0].price,config.prices[plan]);assert.deepEqual(f.db.docs.get(f.grant),before);
});
test('embedded retry, concurrency and explicit hosted fallback leave only one usable Checkout Session',async()=>{
  const f=await fixture(),opts={config:embeddedConfig,stripe:f.stripe};
  const results=await Promise.all(Array.from({length:4},()=>createCheckout(f.db,uid,{plan:'economy',ui:'embedded'},opts)));assert.equal(new Set(results.map(r=>r.clientSecret)).size,1);
  const hosted=await createCheckout(f.db,uid,{plan:'economy',ui:'hosted'},opts);assert.equal(hosted.ui,'hosted');assert.equal([...f.stripe.sessionsData.values()].filter(s=>s.status==='open').length,1);assert.equal([...f.stripe.sessionsData.values()].filter(s=>s.status==='expired').length,1);assert.equal(f.stripe.customersData.size,1);
});
test('hosted fallback refuses a concurrently completed embedded subscription',async()=>{
  const f=await fixture(),opts={config:embeddedConfig,stripe:f.stripe};await createCheckout(f.db,uid,{plan:'first',ui:'embedded'},opts);
  f.stripe.checkout.sessions.expire=async id=>{f.stripe.sessionsData.get(id).status='complete';throw Error('complete');};
  await rejectCode(()=>createCheckout(f.db,uid,{plan:'first',ui:'hosted'},opts),'checkout-already-completed');assert.equal(f.stripe.sessionsData.size,1);assert.equal(f.db.docs.get(f.path).trialUsed,true);
});
test('embedded checkout fails closed on missing/live public keys and rejects arbitrary browser fields',async()=>{
  assert.equal(billingConfig({...env,TPX_STRIPE_TEST_SYNC:'true',TPX_STRIPE_TEST_EMBEDDED:'true',STRIPE_TEST_PUBLISHABLE_KEY:'pk_live_no'}).embeddedEnabled,false);
  const f=await fixture();await rejectCode(()=>createCheckout(f.db,uid,{plan:'launch',ui:'embedded'},{config,stripe:f.stripe}),'embedded-checkout-not-configured');assert.equal(f.stripe.sessionsData.size,0);
  await rejectCode(()=>createCheckout(f.db,uid,{plan:'launch',ui:'embedded',price:'price_fake'},{config:embeddedConfig,stripe:f.stripe}),'invalid-billing-plan');
});
test('legacy ambiguous checkout attempts retain their original Stripe idempotency arguments',async()=>{
  const f=await fixture();f.db.docs.set(f.path,{customerId:null,attempt:{id:'legacy-attempt',plan:'economy',priceId:config.prices.economy,startedAt:Date.now()},status:'preparing',sessionId:null,trialUsed:false});
  await createCheckout(f.db,uid,{plan:'economy',ui:'hosted'},{config:embeddedConfig,stripe:f.stripe});assert.equal(f.stripe.lastParams.payment_method_collection,undefined);assert.equal(f.stripe.lastParams.ui_mode,undefined);
});

test('billing prices reuse individual configuration and seven-day trials',()=>{
  for(const [id,value]of Object.entries(plans)){assert.equal(billingPlans[id].monthlyCents,value.monthlyCents);assert.equal(billingPlans[id].trialDays,7);}
  assert.deepEqual(Object.values(billingPlans).map(p=>p.monthlyCents),[700,1900,3900,5900,9900]);
});
test('billing gate rejects live keys, production, missing prices and duplicated prices',()=>{
  assert.equal(config.configured,true);
  for(const overrides of [{VERCEL_ENV:'production'},{STRIPE_TEST_SECRET_KEY:'sk_live_NOTREAL'},{TPX_STRIPE_TEST_CHECKOUT:'false'},{STRIPE_TEST_ACCOUNT_ID:'acct_other'},{STRIPE_TEST_PRICE_FIRST:''},{STRIPE_TEST_PRICE_FIRST:env.STRIPE_TEST_PRICE_LAUNCH}])assert.equal(billingConfig({...env,...overrides}).configured,false);
});
test('billing validates mode, catalog amount, monthly interval, product and licensed pricing',()=>{
  validatePrice(price('economy'),'economy',config.prices.economy);
  for(const changes of [{unit_amount:1},{currency:'eur'},{livemode:true},{active:false},{type:'one_time'},{billing_scheme:'tiered'},{transform_quantity:{divide_by:2}},{recurring:{interval:'year',interval_count:1,usage_type:'licensed'}},{recurring:{interval:'month',interval_count:1,usage_type:'metered'}},{product:{active:true,livemode:false,metadata:{tpx_app:'other',tpx_plan:'economy'}}}])assert.throws(()=>validatePrice({...price('economy'),...changes},'economy',config.prices.economy),/billing-price-misconfigured/);
});
test('billing creates a server-priced seven-day test trial without granting access',async()=>{
  const f=await fixture(),original=structuredClone(f.db.docs.get(f.grant));
  const result=await createCheckout(f.db,uid,{plan:'economy'},{config,stripe:f.stripe});
  assert.equal(result.mode,'test');assert.match(result.url,/^https:\/\/checkout.stripe.com\//);
  const params=f.stripe.lastParams;assert.deepEqual(params.line_items,[{price:config.prices.economy,quantity:1}]);assert.equal(params.subscription_data.trial_period_days,7);assert.equal(params.subscription_data.trial_settings.end_behavior.missing_payment_method,'cancel');assert.equal(params.mode,'subscription');assert.equal(params.success_url,billingOrigin+'/auth/account/?checkout=success');assert.match(params.integration_identifier,/_[a-z]{8}$/);assert.equal(params.payment_method_types,undefined);assert.equal(params.allow_promotion_codes,undefined);assert.equal(params.automatic_tax,undefined);
  assert.deepEqual(f.db.docs.get(f.grant),original);assert.equal(f.db.docs.get(f.path).status,'open');
});
test('billing concurrent clicks and retries create one customer and one session',async()=>{
  const f=await fixture();const run=()=>createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe});
  const values=await Promise.all(Array.from({length:6},run));assert.equal(new Set(values.map(v=>v.url)).size,1);assert.equal(f.stripe.customersData.size,1);assert.equal(f.stripe.sessionsData.size,1);
  assert.equal((await run()).reused,true);
  await rejectCode(()=>createCheckout(f.db,uid,{plan:'first'},{config,stripe:f.stripe}),'checkout-already-open');
});
test('billing recovers a lost creation response without a second checkout',async()=>{
  const f=await fixture(),create=f.stripe.checkout.sessions.create;let fail=true;
  f.stripe.checkout.sessions.create=async(...args)=>{const session=await create(...args);if(fail){fail=false;throw Error('network timeout');}return session;};
  const run=()=>createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe});await assert.rejects(run,/network timeout/);assert.equal((await run()).reused,true);assert.equal(f.stripe.sessionsData.size,1);
});
test('billing lost response followed by completion cannot create a second trial',async()=>{
  const f=await fixture(),create=f.stripe.checkout.sessions.create;
  f.stripe.checkout.sessions.create=async(...args)=>{const session=await create(...args);f.stripe.sessionsData.get(session.id).status='complete';throw Error('network timeout');};
  const run=()=>createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe});await assert.rejects(run,/network timeout/);await rejectCode(run,'checkout-already-completed');assert.equal(f.stripe.sessionsData.size,1);assert.equal(f.db.docs.get(f.path).trialUsed,true);assert.equal(f.db.docs.get(f.grant).status,'pending');
});
test('billing expired checkouts reuse the customer and allow a fresh attempt',async()=>{
  const f=await fixture(),run=plan=>createCheckout(f.db,uid,{plan},{config,stripe:f.stripe});await run('launch');const row=f.db.docs.get(f.path);f.stripe.sessionsData.get(row.sessionId).status='expired';await run('business');assert.equal(f.stripe.customersData.size,1);assert.equal(f.stripe.sessionsData.size,2);assert.equal(f.db.docs.get(f.path).attempt.plan,'business');
});
test('billing blocks any existing subscription including canceled or paused trials',async()=>{
  for(const status of ['active','trialing','past_due','unpaid','incomplete','paused','canceled']){const f=await fixture();f.stripe.subscriptionData=[{id:'sub_existing',status}];await rejectCode(()=>createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe}),'subscription-already-exists');assert.equal(f.stripe.sessionsData.size,0);}
  const f=await fixture();await createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe});f.stripe.subscriptionData=[{id:'sub_later',status:'active'}];await rejectCode(()=>createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe}),'subscription-already-exists');
});
test('billing completed Checkout is server verified and cannot grant or repeat a trial',async()=>{
  const f=await fixture();await createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe});const original=structuredClone(f.db.docs.get(f.grant)),row=f.db.docs.get(f.path);f.stripe.sessionsData.get(row.sessionId).status='complete';
  const status=await billingSummary(f.db,uid,{config,stripe:f.stripe});assert.equal(status.checkout.status,'complete');assert.equal(status.eligible,false);assert.equal(status.entitlementSync,false);assert.deepEqual(f.db.docs.get(f.grant),original);assert.equal(f.db.docs.get(f.path).trialUsed,true);
  await rejectCode(()=>createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe}),'checkout-already-completed');
});
test('billing preserves founder lifetime, admin role and all managed memberships',async()=>{
  const f=await fixture(),grant={status:'active',source:'complimentary',plan:'first',lifetime:true,validUntil:null};f.db.docs.set(f.grant,grant);f.db.docs.set('platformAdmins/'+uid,{active:true,role:'super-admin'});
  await rejectCode(()=>createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe}),'lifetime-membership-protected');assert.equal((await billingSummary(f.db,uid,{config})).eligible,false);assert.deepEqual(f.db.docs.get(f.grant),grant);assert.equal(f.db.docs.get('platformAdmins/'+uid).role,'super-admin');assert.equal(f.stripe.customersData.size,0);
  for(const source of ['subscription','organization','promotion','affiliate','complimentary']){f.db.docs.set(f.grant,{status:'active',source,plan:'economy',validUntil:'2020-01-01T00:00:00Z'});await rejectCode(()=>createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe}),'membership-already-managed');}
});
test('billing rejects client prices, custom trials, unknown tiers and old ambiguous attempts',async()=>{
  const f=await fixture();for(const input of [{plan:'private-jet'},{plan:'launch',price:'price_fake'},{plan:'launch',trialDays:700},{plan:'first',quantity:100}])await rejectCode(()=>createCheckout(f.db,uid,input,{config,stripe:f.stripe}),'invalid-billing-plan');
  f.db.docs.set(f.path,{attempt:{id:'old',plan:'launch',priceId:config.prices.launch,startedAt:Date.now()-21*3600000},status:'preparing',customerId:null});await rejectCode(()=>createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe}),'billing-record-requires-review');assert.equal(f.stripe.customersData.size,0);
});
test('billing rejects wrong Stripe account, foreign sessions and unsafe redirects',async()=>{
  const f=await fixture();f.stripe.accounts.retrieve=async()=>({id:'acct_other'});await rejectCode(()=>createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe}),'billing-account-mismatch');
  f.stripe.accounts.retrieve=async()=>({id:config.accountId});await createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe});const session=f.stripe.sessionsData.get(f.db.docs.get(f.path).sessionId);session.client_reference_id='another-user';await rejectCode(()=>billingSummary(f.db,uid,{config,stripe:f.stripe}),'billing-record-requires-review');session.client_reference_id=uid;session.url='https://attacker.invalid/';await rejectCode(()=>createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe}),'checkout-unavailable');
});
test('billing state is tenant scoped and suspended workspaces cannot enroll',async()=>{
  const f=await fixture(),bob=(await provisionIndividual(f.db,{uid:'billing-bob',email:'bob@example.invalid',name:'Bob'})).workspaceId;await createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe});assert.equal((await billingSummary(f.db,'billing-bob',{config})).checkout,null);assert.equal(f.db.docs.has('workspaces/'+bob+'/billing/test'),false);f.db.docs.get('workspaces/'+f.workspace).status='suspended';await rejectCode(()=>createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe}),'workspace-access-denied');
});
test('billing API enforces authentication, preview scope, same origin and strict request fields',async t=>{
  const f=await fixture(),before=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';t.after(()=>{if(before===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=before;});
  const handler=createHandler({identity:async req=>{if(!req.headers.authorization)throw new HttpError(401,'authentication-required');if(req.headers.authorization==='Bearer unverified')throw new HttpError(403,'email-verification-required');return f.user;},connect:async()=>f.db,configuration:()=>config,client:()=>f.stripe});
  const call=async({method='POST',headers={authorization:'Bearer verified',origin:billingOrigin},body={plan:'launch'}}={})=>{const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(v){this.code=v;return this;},json(v){this.data=v;}};await handler({method,headers,body},res);return res;};
  assert.equal((await call({headers:{origin:billingOrigin}})).code,401);
  assert.equal((await call({headers:{authorization:'Bearer unverified',origin:billingOrigin}})).code,403);
  assert.equal((await call({headers:{authorization:'Bearer verified',origin:'https://attacker.invalid'}})).data.error,'billing-origin-denied');
  assert.equal((await call({body:{plan:'first',price:'price_other'}})).data.error,'unexpected-field');
  const good=await call();assert.equal(good.code,200);assert.equal(good.headers['Cache-Control'],'no-store');assert.equal(JSON.stringify(good.data).includes(config.key),false);
  process.env.VERCEL_ENV='production';assert.equal((await call()).code,404);
});
test('billing missing credentials fails closed and summary never exposes keys or Stripe identifiers',async()=>{
  const f=await fixture(),disabled=billingConfig({...env,STRIPE_TEST_SECRET_KEY:''});const summary=await billingSummary(f.db,uid,{config:disabled});assert.equal(summary.configured,false);assert.equal(summary.mode,'test');assert.equal(JSON.stringify(summary).includes('SECRET'),false);
  await rejectCode(()=>createCheckout(f.db,uid,{plan:'launch'},{config:disabled}),'test-checkout-not-configured');assert.equal(f.stripe.customersData.size,0);assert.equal(f.db.docs.has(f.path),false);
});

test('native preview plan changes can run with the hosted portal disabled',()=>{
  const config=billingConfig({...env,TPX_STRIPE_TEST_SYNC:'true',TPX_STRIPE_TEST_NATIVE:'true'});
  assert.equal(config.nativeEnabled,true);
  assert.equal(config.planChangesEnabled,true);
  assert.equal(config.portalEnabled,false);
  assert.equal(billingConfig({...env,TPX_STRIPE_TEST_NATIVE:'true'}).nativeEnabled,false);
});

test('consumed trials fail before provider calls even when local grants are pending',async()=>{
  const f=await fixture();
  f.db.docs.set(f.path,{attempt:{id:'old-attempt',plan:'economy',priceId:config.prices.economy},status:'expired',trialUsed:true});
  const old=structuredClone(f.db.docs.get(f.path));
  f.stripe.accounts.retrieve=async()=>assert.fail('A consumed trial must stop before Stripe access');
  assert.equal((await billingSummary(f.db,uid,{config,stripe:f.stripe})).eligible,false);
  await rejectCode(()=>createCheckout(f.db,uid,{plan:'first'},{config,stripe:f.stripe}),'checkout-already-completed');
  assert.deepEqual(f.db.docs.get(f.path),old);
});

async function returningFixture(){
  const f=await fixture();await createCheckout(f.db,uid,{plan:'economy'},{config,stripe:f.stripe});
  const record=f.db.docs.get(f.path);f.stripe.sessionsData.get(record.sessionId).status='complete';
  Object.assign(record,{status:'complete',trialUsed:true,subscriptionId:'sub_old',subscriptionStatus:'canceled'});
  f.db.docs.set(f.grant,{source:'subscription',status:'inactive',plan:'economy',billingMode:'test',stripeSubscriptionId:'sub_old',stripeCustomerId:record.customerId});
  f.stripe.subscriptionData=[{id:'sub_old',status:'canceled'}];f.stripe.invoices={list:async()=>({data:[],has_more:false})};
  return f;
}
test('paid re-enrollment reuses the customer, preserves lineage and creates one checkout under concurrency',async()=>{
  const f=await returningFixture(),opts={config:{...config,syncEnabled:true},stripe:f.stripe};
  const before=structuredClone(f.db.docs.get(f.grant));
  assert.equal((await billingSummary(f.db,uid,opts)).purpose,'reenroll');
  const run=()=>createCheckout(f.db,uid,{plan:'first',purpose:'reenroll'},opts);
  const results=await Promise.all(Array.from({length:5},run));
  assert.equal(new Set(results.map(r=>r.url)).size,1);assert.equal(f.stripe.customersData.size,1);assert.equal(f.stripe.sessionsData.size,2);
  assert.equal(f.stripe.lastParams.subscription_data.trial_period_days,undefined);assert.equal(f.stripe.lastParams.line_items[0].price,config.prices.first);
  assert.equal(f.db.docs.get(f.path).previousSubscriptionId,'sub_old');assert.equal(f.db.docs.get(f.path).trialUsed,true);
  assert.deepEqual(f.db.docs.get(f.grant),before);assert.equal([...f.db.docs.keys()].filter(p=>p.includes('/billing/test/history/')).length,1);
  const record=f.db.docs.get(f.path);f.stripe.sessionsData.get(record.sessionId).status='complete';
  await rejectCode(run,'checkout-already-completed');assert.equal(f.stripe.sessionsData.size,2);
});
test('paid re-enrollment blocks live subscriptions, unpaid invoices, foreign customers and protected grants',async()=>{
  for(const alter of [f=>f.stripe.subscriptionData.push({id:'sub_other',status:'active'}),f=>f.stripe.invoices.list=async()=>({data:[{status:'open'}],has_more:false}),f=>f.stripe.customersData.get(f.db.docs.get(f.path).customerId).metadata.tpx_workspace='foreign',f=>f.db.docs.set(f.grant,{source:'complimentary',lifetime:true,status:'active'})]){
    const f=await returningFixture();alter(f);await assert.rejects(()=>createCheckout(f.db,uid,{plan:'first',purpose:'reenroll'},{config:{...config,syncEnabled:true},stripe:f.stripe}));assert.equal(f.stripe.sessionsData.size,1);
  }
});

test('a canceled paid replacement can re-enroll again with newest predecessor and preserved history',async()=>{
 const f=await returningFixture(),opts={config:{...config,syncEnabled:true},stripe:f.stripe};
 await createCheckout(f.db,uid,{plan:'first',purpose:'reenroll'},opts);
 const old=structuredClone(f.db.docs.get(f.path));
 f.stripe.sessionsData.get(old.sessionId).status='complete';
 Object.assign(f.db.docs.get(f.path),{status:'complete',subscriptionId:'sub_paid_return',subscriptionStatus:'canceled',currentPlan:'first'});
 Object.assign(f.db.docs.get(f.grant),{plan:'first',stripeSubscriptionId:'sub_paid_return'});
 f.stripe.subscriptionData.push({id:'sub_paid_return',status:'canceled'});
 const retained=structuredClone(f.db.docs.get(f.path)),grant=structuredClone(f.db.docs.get(f.grant));
 const firstArchive=structuredClone([...f.db.docs].filter(([key])=>key.includes('/billing/test/history/')));
 const trialHistory=structuredClone([...f.db.docs].filter(([key])=>key.startsWith('trialHistory/')||key.startsWith('trialClaims/')));
 const run=()=>createCheckout(f.db,uid,{plan:'economy',purpose:'reenroll'},opts);
 const results=await Promise.all(Array.from({length:4},run));
 assert.equal(new Set(results.map(r=>r.url)).size,1);assert.equal(f.stripe.sessionsData.size,3);
 const next=f.db.docs.get(f.path);assert.notEqual(next.attempt.id,old.attempt.id);
 assert.equal(next.previousSubscriptionId,'sub_paid_return');assert.equal(next.subscriptionId,null);assert.equal(next.trialUsed,true);
 assert.equal(f.stripe.lastParams.subscription_data.trial_period_days,undefined);
 assert.deepEqual(f.db.docs.get(f.path+'/history/'+old.attempt.id),retained);
 for(const [key,value] of firstArchive)assert.deepEqual(f.db.docs.get(key),value);
 assert.deepEqual(f.db.docs.get(f.grant),grant);
 assert.deepEqual([...f.db.docs].filter(([key])=>key.startsWith('trialHistory/')||key.startsWith('trialClaims/')),trialHistory);
 f.stripe.sessionsData.get(next.sessionId).status='complete';
 await rejectCode(run,'checkout-already-completed');assert.equal(f.stripe.sessionsData.size,3);
});

test('verified email aliases across accounts share one trial reservation without storing raw identifiers',async()=>{
 const f=await fixture();f.db.docs.get('users/'+uid).email='Owner.Name+one@gmail.com';
 await provisionIndividual(f.db,{uid:'trial-bob',email:'ownername+two@googlemail.com',name:'Bob'});
 const options={config,stripe:f.stripe};const results=await Promise.allSettled([createCheckout(f.db,uid,{plan:'launch'},options),createCheckout(f.db,'trial-bob',{plan:'launch'},options)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.find(r=>r.status==='rejected').reason.message,'trial-already-used');assert.equal(f.stripe.sessionsData.size,1);
 const registry=[...f.db.docs].filter(([key])=>key.startsWith('trialClaims/'));assert.ok(registry.length>=2);
 assert.equal(JSON.stringify(registry).includes('gmail.com'),false);assert.equal(JSON.stringify(registry).includes('Owner.Name'),false);
});
test('different verified customers can enroll concurrently without a network-based denial',async()=>{
 const f=await fixture();await provisionIndividual(f.db,{uid:'trial-bob',email:'independent@example.invalid',name:'Bob'});
 await Promise.all([uid,'trial-bob'].map(id=>createCheckout(f.db,id,{plan:'launch'},{config,stripe:f.stripe})));
 assert.equal(f.stripe.sessionsData.size,2);
});
test('consumed cross-account email claims and history survive future checkout attempts',async()=>{
 const f=await fixture();await createCheckout(f.db,uid,{plan:'launch'},{config,stripe:f.stripe});
 f.stripe.sessionsData.get(f.db.docs.get(f.path).sessionId).status='complete';await billingSummary(f.db,uid,{config,stripe:f.stripe});
 const history=[...f.db.docs].filter(([key])=>key.startsWith('trialHistory/'));assert.equal(history.length,1);
 await provisionIndividual(f.db,{uid:'trial-return',email:'BILLING@example.invalid',name:'Return'});
 await rejectCode(()=>createCheckout(f.db,'trial-return',{plan:'launch'},{config,stripe:f.stripe}),'trial-already-used');
 assert.deepEqual([...f.db.docs].filter(([key])=>key.startsWith('trialHistory/')),history);assert.equal(f.stripe.sessionsData.size,1);
});

test('historical LR2 trial markers are indexed before a different account can reserve the same customer trial',async()=>{
 const f=await fixture();f.db.docs.set(f.path,{customerId:'cus_historical',trialUsed:true,status:'complete',attempt:{id:'historical-attempt',plan:'economy'}});
 await provisionIndividual(f.db,{uid:'new-after-lr2',email:'billing@example.invalid',name:'New'});
 const before=structuredClone(f.db.docs.get(f.path));
 await rejectCode(()=>createCheckout(f.db,'new-after-lr2',{plan:'launch'},{config,stripe:f.stripe}),'trial-already-used');
 assert.deepEqual(f.db.docs.get(f.path),before);assert.equal(f.stripe.sessionsData.size,0);
 assert.equal(f.db.docs.get('trialPolicy/historicalIndex').complete,true);
});

test('paid re-enrollment hosted fallback expires the sole embedded checkout before creating another',async()=>{
 const f=await returningFixture(),opts={config:embeddedConfig,stripe:f.stripe};
 await createCheckout(f.db,uid,{plan:'first',purpose:'reenroll',ui:'embedded'},opts);
 const result=await createCheckout(f.db,uid,{plan:'first',purpose:'reenroll',ui:'hosted'},opts);
 assert.equal(result.ui,'hosted');assert.equal([...f.stripe.sessionsData.values()].filter(s=>s.status==='open').length,1);
 assert.equal([...f.stripe.sessionsData.values()].filter(s=>s.status==='expired').length,1);assert.equal(f.stripe.lastParams.subscription_data.trial_period_days,undefined);
});


// Current offers select only future enrollment; all old lineage and grants remain intact.
async function dx3Configured(f,interval='month'){
 const {defaultOffers,offerPath}=await import('../server/offers.js');const {loadOfferConfig}=await import('../server/offer-runtime.js');
 const offers=Object.fromEntries(Object.entries(defaultOffers).map(([id,o])=>[id,{...o,priceId:'price_'+id.replaceAll('-','_')}]));f.db.docs.set(offerPath,{revision:16,enabled:true,cohort:'standard',offers,selections:{}});const c=await loadOfferConfig(f.db,{...config,syncEnabled:true},{interval});
 f.stripe.prices.retrieve=async id=>{const o=Object.values(offers).find(o=>o.priceId===id);return {id,active:true,livemode:false,currency:'usd',unit_amount:o.amount,type:'recurring',billing_scheme:'per_unit',recurring:{interval:o.interval,interval_count:1,usage_type:'licensed'},product:{active:true,livemode:false,metadata:{tpx_app:'travel-pro-x',tpx_plan:o.plan}}};};return c;
}
test('DX3 First Class + Arcade annual checkout retains the seven-day trial and does not grant browser-side access',async()=>{
 const f=await fixture(),c=await dx3Configured(f,'year'),before=structuredClone(f.db.docs.get(f.grant));await createCheckout(f.db,uid,{plan:'first_arcade'},{config:c,stripe:f.stripe});assert.equal(f.stripe.lastParams.line_items[0].price,c.prices.first_arcade);assert.equal(f.stripe.lastParams.subscription_data.trial_period_days,7);assert.deepEqual(f.db.docs.get(f.grant),before);
});
test('DX3 canceled subscriber re-enrolls at the current annual offer without another trial or data loss',async()=>{
 const f=await returningFixture(),c=await dx3Configured(f,'year'),before=structuredClone(f.db.docs.get(f.grant));await createCheckout(f.db,uid,{plan:'first',purpose:'reenroll'},{config:c,stripe:f.stripe});assert.equal(f.stripe.lastParams.line_items[0].price,c.prices.first);assert.equal(f.stripe.lastParams.subscription_data.trial_period_days,undefined);assert.equal(f.db.docs.get(f.path).previousSubscriptionId,'sub_old');assert.deepEqual(f.db.docs.get(f.grant),before);
});
