import {test} from 'node:test';
import {encode,decode} from '../server/firestore.js';
import assert from 'node:assert/strict';
import {portalFixture} from './portal-fixture.js';
import {uid} from './billing-fixture.js';
import {previewNativeChange,confirmNativeChange,nativeInvoices,claimUpgrade,nativeOperationStatus,invoiceLink} from '../server/billing-native.js';
import {reconcileMembership,processStripeEvent} from '../server/billing-sync.js';
import {accountSummary} from '../server/accounts.js';
import {createPortalSession,managementSummary} from '../server/billing-portal.js';
import {createHandler} from '../api/billing.js';
import {HttpError} from '../server/http.js';
import {retentionCoupon,retentionPath,retentionWindow,retentionPhases,retentionEligible} from '../server/billing-retention.js';
const rejectCode=(fn,code)=>assert.rejects(fn,e=>e.message===code);
async function nativeFixture(){
  const f=await portalFixture();f.config.nativeEnabled=true;const item=f.subscription.items.data[0];item.id='si_fixture';item.current_period_start=f.subscription.trial_start;
  const calls=[],keys=new Map(),schedules=new Map();let count=0;
  f.stripe.coupons={retrieve:async()=>({id:retentionCoupon,livemode:false,valid:true,percent_off:50,duration:'repeating',duration_in_months:3,metadata:{tpx_app:'travel-pro-x',tpx_purpose:'retention-50-three-paid-cycles-v1'}})};
  f.stripe.invoices={createPreview:async params=>{const d=params.subscription_details;f.previewParams=d;f.previewMode=params.preview_mode;if(d.cancel_at_period_end)throw Object.assign(Error('No upcoming invoice'),{code:'invoice_upcoming_none'});const price=f.prices.find(p=>p.id===d.items[0].price),prorate=f.subscription.status==='active'&&d.proration_behavior==='always_invoice';const amounts=prorate?[-950,price.unit_amount/2+ (f.extraAmount||0)]:[price.unit_amount+(f.extraAmount||0)];const total=amounts.reduce((n,v)=>n+v,0);return {id:'upcoming_in_fixture',customer:'cus_fixture',livemode:false,currency:'usd',amount_due:total,total,lines:{data:amounts.map((amount,i)=>({amount,description:'Stripe calculation '+i,pricing:{price_details:{price:price.id}},parent:{subscription_item_details:{proration:prorate}},period:{start:prorate?params.subscription_details.proration_date:f.previewMode==='recurring'?f.subscription.trial_end:item.current_period_end,end:item.current_period_end+2592000}})),has_more:false}};},retrieve:async id=>structuredClone(f.invoiceData.find(i=>i.id===id)),list:async()=>({data:f.invoiceData.filter(i=>i.customer==='cus_fixture').map(i=>structuredClone(i)),has_more:false})};
  f.invoiceData=[{id:'in_owned',customer:'cus_fixture',livemode:false,number:'TPX-001',status:'paid',currency:'usd',created:Math.floor(Date.now()/1000),subtotal:1900,total:1900,amount_paid:1900,amount_due:0,invoice_pdf:'https://pay.stripe.com/invoice/test/pdf',hosted_invoice_url:'https://invoice.stripe.com/i/test',lines:{data:[{description:'Economy membership',amount:1900}],has_more:false}},{id:'in_foreign',customer:'cus_other',livemode:false,currency:'usd',total:5900}];
  async function once(kind,params,options,fn){const key=options.idempotencyKey;if(keys.has(key))return structuredClone(keys.get(key));calls.push({kind,params:structuredClone(params),key});const value=fn();keys.set(key,structuredClone(value));return structuredClone(value);}
  f.stripe.subscriptions.update=(id,params,options)=>once('subscription',params,options,()=>{
    if(params.items&&!f.ignoreUpdate){
      const target=params.items[0].price;
      if(f.paymentPending){
        f.subscription.pending_update={expires_at:Math.floor(Date.now()/1000)+3600,subscription_items:[{id:item.id,price:{id:target}}]};
        Object.assign(f.subscription.latest_invoice,{status:'open',hosted_invoice_url:'https://invoice.stripe.com/i/payment'});
      }else f.setPlan(target.replace('price_',''));
    }
    if(params.cancel_at_period_end){f.subscription.cancel_at_period_end=true;f.subscription.cancel_at=item.current_period_end;}
    return structuredClone(f.subscription);
  });
  f.stripe.subscriptionSchedules={create:(params,options)=>once('schedule-create',params,options,()=>{const value={id:'sub_sched_'+(++count),customer:'cus_fixture',subscription:'sub_fixture',livemode:false,current_phase:{start_date:item.current_period_start,end_date:item.current_period_end},phases:[]};schedules.set(value.id,value);f.subscription.schedule=value.id;return value;}),update:(id,params,options)=>once('schedule-update',params,options,()=>{const value={...schedules.get(id),...params};schedules.set(id,value);return value;}),retrieve:async id=>structuredClone(schedules.get(id)),release:(id,params,options)=>once('schedule-release',params,options,()=>{const value=schedules.get(id);f.subscription.schedule=null;return {...value,status:'released'};})};
  const subscriptionPreview=f.stripe.invoices.createPreview;
  f.stripe.invoices.createPreview=async params=>{
    if(params.subscription_details?.cancel_at_period_end&&f.subscription.schedule)throw Error('Schedule owns cancellation behavior');
    if(params.schedule){
      f.schedulePreview=structuredClone(params);
      assert.equal(params.subscription,undefined);assert.equal(params.subscription_details,undefined);
      assert.equal(params.schedule,f.subscription.schedule);
      throw Object.assign(Error('No upcoming invoice'),{code:'invoice_upcoming_none'});
    }
    return subscriptionPreview(params);
  };
  return Object.assign(f,{calls,keys,schedules});
}

function addPaidHistory(f){
  const end=Math.floor(Date.now()/1000)-60,start=end-30*86400;
  const invoice={id:'in_qualified',customer:'cus_fixture',livemode:false,status:'paid',currency:'usd',billing_reason:'subscription_cycle',parent:{subscription_details:{subscription:'sub_fixture'}},subtotal:1900,total:1900,amount_paid:1900,amount_due:1900,amount_remaining:0,starting_balance:0,discounts:[],total_discount_amounts:[],status_transitions:{paid_at:start+10},lines:{has_more:false,data:[{amount:1900,quantity:1,discounts:[],discount_amounts:[],pricing:{price_details:{price:'price_economy'}},parent:{subscription_item_details:{subscription:'sub_fixture',proration:false}},period:{start,end}}]}};
  const charge={id:'ch_qualified',livemode:false,customer:'cus_fixture',payment_intent:'pi_qualified',currency:'usd',status:'succeeded',paid:true,captured:true,amount_captured:1900,refunded:false,amount_refunded:0,disputed:false};
  const payment={id:'inpay_qualified',invoice:invoice.id,livemode:false,currency:'usd',status:'paid',amount_paid:1900,payment:{type:'payment_intent',payment_intent:{id:'pi_qualified',customer:'cus_fixture',livemode:false,currency:'usd',status:'succeeded',amount_received:1900,latest_charge:charge}}};
  f.retentionHistory=[invoice];f.retentionPayments=[payment];f.historyQueries=[];
  const list=f.stripe.invoices.list;
  f.stripe.invoices.list=async params=>{if(!params.subscription)return list(params);f.historyQueries.push(params);return {data:structuredClone(f.retentionHistory),has_more:false};};
  f.stripe.invoicePayments={list:async()=>({data:structuredClone(f.retentionPayments),has_more:false})};
  return f;
}
async function establishedFixture(){const f=addPaidHistory(await nativeFixture());f.subscription.status='active';f.subscription.trial_end=f.retentionHistory[0].lines.data[0].period.start;f.subscription.items.data[0].current_period_start=f.retentionHistory[0].lines.data[0].period.end;await reconcileMembership(f.db,uid,f);return f;}
const preview=(f,plan='business')=>previewNativeChange(f.db,uid,{action:'native-preview',kind:'change',plan},f);
const confirm=(f,q)=>confirmNativeChange(f.db,uid,{action:'native-confirm',quoteId:q.id,confirmed:true},f);
const retentionPreview=f=>previewNativeChange(f.db,uid,{action:'native-preview',kind:'retention'},f);

for(const plan of ['launch','economy','business','first'])test(plan+' retention needs explicit consent and verifies three future half-price cycles for established subscribers without changing class or access',async()=>{
  const f=await establishedFixture();firestoreRoundTrips(f.db);f.setPlan(plan);await reconcileMembership(f.db,uid,f);await claimUpgrade(f.db,uid,f);const trial=f.subscription.trial_end,renewal=f.subscription.items.data[0].current_period_end;
  f.db.docs.set('platformAdmins/'+uid,{active:true,role:'super-admin'});f.db.docs.set(f.path+'/state/accomplishments',{xp:175});
  const {quote}=await retentionPreview(f);assert.equal(quote.retention.discountedCents,{launch:350,economy:950,business:1950,first:2950}[plan]);assert.equal(quote.retention.cycles,3);assert.equal(quote.retention.startsAt,new Date(renewal*1000).toISOString());
  assert.equal(f.calls.length,0);await rejectCode(()=>confirmNativeChange(f.db,uid,{action:'native-confirm',quoteId:quote.id,confirmed:false},f),'explicit-confirmation-required');
  assert.equal((await confirm(f,quote)).operation.status,'retention-confirmed');
  const phases=f.calls.find(c=>c.kind==='schedule-update').params.phases;assert.equal(phases.length,3);assert.deepEqual(phases[0].discounts,[]);assert.equal(phases[0].trial_end,undefined);assert.deepEqual(phases[1].discounts,[{coupon:retentionCoupon}]);assert.deepEqual(phases[2].discounts,[]);assert.equal(phases[1].start_date,renewal);
  assert.equal(f.subscription.trial_end,trial);const account=await accountSummary(f.db,uid);assert.equal(account.entitlements.plan,plan);assert.equal(account.superAdmin,true);assert.equal(f.db.docs.get(f.path+'/state/accomplishments').xp,175);assert.equal((await claimUpgrade(f.db,uid,f)).upgrade,null);
  await confirm(f,quote);assert.equal(f.calls.filter(c=>c.kind==='schedule-create').length,1);assert.equal(f.db.docs.get(retentionPath(uid)).status,'redeemed');
});

test('paid retention starts next renewal and restores standard pricing after three monthly cycles including month-end anchors',async()=>{
  const f=await establishedFixture();f.subscription.status='active';const {quote}=await retentionPreview(f);assert.equal(Date.parse(quote.retention.startsAt)/1000,f.subscription.items.data[0].current_period_end);
  const sub={billing_cycle_anchor:Date.UTC(2027,0,31)/1000,items:{data:[{current_period_end:Date.UTC(2027,1,28)/1000}]}};
  const r=retentionWindow(sub);assert.equal(r.endsAt,Date.UTC(2027,4,31)/1000); // Feb/Mar/Apr renewals; regular May renewal.
  const phases=retentionPhases({kind:'retention',currentPrice:'price_first',targetPrice:'price_first',retention:r},Date.UTC(2027,0,31)/1000);
  assert.deepEqual(phases.map(p=>p.discounts.length),[0,1,0]);assert.equal(phases[2].start_date,r.endsAt);
});

test('retention refuses arbitrary discounts, foreign owners, existing promotions and lifetime grants',async()=>{
  const f=await establishedFixture();for(const extra of [{coupon:'free'},{percentOff:100},{plan:'first'}])await rejectCode(()=>previewNativeChange(f.db,uid,{action:'native-preview',kind:'retention',...extra},f),'invalid-native-change');
  await rejectCode(()=>previewNativeChange(f.db,'foreign',{action:'native-preview',kind:'retention'},f),'account-not-provisioned');
  f.subscription.discounts=['di_other'];await rejectCode(()=>retentionPreview(f),'subscription-change-requires-portal');f.subscription.discounts=[];
  f.stripe.coupons.retrieve=async()=>({id:retentionCoupon,livemode:true,valid:true,percent_off:100});await rejectCode(()=>retentionPreview(f),'retention-not-configured');
  f.db.docs.set(f.path+'/entitlements/current',{source:'complimentary',plan:'first',status:'active',lifetime:true,validUntil:null});await rejectCode(()=>retentionPreview(f),'native-membership-protected');assert.equal(f.calls.length,0);
});

test('retention is once per subscriber across changed plans and reactivation, with concurrent redemption protection',async()=>{
  const f=await establishedFixture(),a=(await retentionPreview(f)).quote,b=(await retentionPreview(f)).quote;
  await Promise.allSettled([confirm(f,a),confirm(f,b)]);assert.equal(f.calls.filter(c=>c.kind==='schedule-create').length,1);
  f.setPlan('first');await reconcileMembership(f.db,uid,f);await rejectCode(()=>retentionPreview(f),'retention-already-redeemed');
  f.db.docs.get(retentionPath(uid)).subscriptionId='sub_previous';f.subscription.schedule=null;
  await rejectCode(()=>retentionPreview(f),'retention-already-redeemed');
});

test('unverified schedule never reports retention success and lost responses replay the original operation',async()=>{
  const f=await establishedFixture(),{quote}=await retentionPreview(f),retrieve=f.stripe.subscriptionSchedules.retrieve;let broken=true;
  f.stripe.subscriptionSchedules.retrieve=async id=>{const s=await retrieve(id);if(broken&&s.phases.length)s.phases[1].discounts=[];return s;};
  await rejectCode(()=>confirm(f,quote),'retention-verification-pending');assert.equal(f.db.docs.get(retentionPath(uid)).status,'executing');
  broken=false;assert.equal((await confirm(f,quote)).operation.status,'retention-confirmed');assert.equal(f.calls.filter(c=>c.kind==='schedule-create').length,1);
});

test('retention preserves scheduled downgrade options and direct cancellation without a second offer',async()=>{
  const f=await establishedFixture();f.setPlan('first');await reconcileMembership(f.db,uid,f);await confirm(f,(await retentionPreview(f)).quote);
  const original=structuredClone(f.db.docs.get(retentionPath(uid)));const {quote}=await preview(f,'economy');assert.equal(quote.kind,'downgrade');await confirm(f,quote);
  const phases=f.calls.filter(c=>c.kind==='schedule-update').at(-1).params.phases;
  assert.equal(phases[1].items[0].price,'price_economy');assert.equal(phases[1].start_date,original.startsAt);assert.equal(phases[1].end_date,original.endsAt);assert.deepEqual(phases.at(-1).discounts,[]);
  const cancel=await previewNativeChange(f.db,uid,{action:'native-preview',kind:'cancel'},f);await confirm(f,cancel.quote);assert.equal(f.subscription.cancel_at_period_end,true);
});

test('retention survives a verified upgrade without restarting its window or bypassing payment verification',async()=>{
  const f=await establishedFixture();await confirm(f,(await retentionPreview(f)).quote);const original=f.db.docs.get(retentionPath(uid)),{quote}=await preview(f,'first');
  assert.equal((await confirm(f,quote)).operation.status,'confirmed');assert.equal(f.db.docs.get(retentionPath(uid)).endsAt,original.endsAt);assert.equal((await accountSummary(f.db,uid)).entitlements.plan,'first');
});
test('paid upgrade with retention cannot use a schedule to unlock an unpaid higher class',async()=>{
  const f=await establishedFixture();f.subscription.status='active';await reconcileMembership(f.db,uid,f);await confirm(f,(await retentionPreview(f)).quote);
  const before=f.calls.filter(c=>c.kind==='schedule-create').length;f.paymentPending=true;
  const {quote}=await preview(f,'first');assert.equal((await confirm(f,quote)).operation.status,'pending-payment');
  assert.equal(f.calls.filter(c=>c.kind==='schedule-create').length,before);assert.equal((await accountSummary(f.db,uid)).entitlements.plan,'economy');
  f.setPlan('first');f.subscription.pending_update=null;f.subscription.latest_invoice.status='paid';
  assert.equal((await nativeOperationStatus(f.db,uid,f)).operation.status,'confirmed');assert.equal(f.calls.filter(c=>c.kind==='schedule-create').length,before+1);
});
test('ongoing retention reuses the same Stripe discount on downgrade without extending its expiry',async()=>{
  const f=await establishedFixture();f.setPlan('first');await reconcileMembership(f.db,uid,f);await confirm(f,(await retentionPreview(f)).quote);
  const ledger=f.db.docs.get(retentionPath(uid));ledger.startsAt=Math.floor(Date.now()/1000)-60;
  f.subscription.discounts=[{id:'di_retention',source:{coupon:retentionCoupon},end:ledger.endsAt}];
  const {quote}=await preview(f,'business');await confirm(f,quote);
  const phases=f.calls.filter(c=>c.kind==='schedule-update').at(-1).params.phases;
  assert.deepEqual(phases[0].discounts,[{discount:'di_retention'}]);assert.deepEqual(phases[1].discounts,[{discount:'di_retention'}]);assert.equal(phases[1].end_date,ledger.endsAt);assert.deepEqual(phases.at(-1).discounts,[]);
});

// Firestore map field order is not JavaScript insertion order. Exercise the
// production codec and a reordered wire response rather than only structuredClone.
function firestoreRoundTrips(db){
  const sorted=value=>Array.isArray(value)?value.map(sorted):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,sorted(value[k])])):value;
  const transaction=db.runTransaction.bind(db);
  db.runTransaction=fn=>transaction(tx=>fn({...tx,get:async path=>{const value=await tx.get(path);return value===null?null:decode(sorted(encode(value)));}}));
}
test('Firestore map serialization alone must not invalidate an unchanged trial upgrade quote',async()=>{
  const f=await nativeFixture();firestoreRoundTrips(f.db);f.setPlan('business');await reconcileMembership(f.db,uid,f);
  const {quote}=await preview(f,'first');
  assert.equal((await confirm(f,quote)).operation.status,'confirmed');
  assert.equal((await accountSummary(f.db,uid)).entitlements.plan,'first');
});

for(const status of ['trialing','active'])test(status+' upgrade tolerates realistic incidental Stripe changes and Firestore ordering',async()=>{
  const f=await nativeFixture();firestoreRoundTrips(f.db);f.setPlan('business');f.subscription.status=status;await reconcileMembership(f.db,uid,f);
  f.db.docs.set(f.path+'/state/accomplishments',{xp:175,achievements:{}});
  const trial=f.subscription.trial_end,original=f.stripe.invoices.createPreview;let version=0;
  f.stripe.invoices.createPreview=async params=>{
    const invoice=await original(params);version++;
    invoice.id='upcoming_in_generated'+version;invoice.created=1796215000+version;invoice.metadata={request:String(version)};
    invoice.lines.data.forEach((line,i)=>{line.id='il_generated'+version+i;line.description='First Class '+version;line.metadata={};line.quantity=1;});
    // Stripe may include zero-cost informational/trial lines with a moving period.
    invoice.lines.data.push({id:'il_trial'+version,amount:0,description:'Trial period',period:{start:1796215000+version,end:trial},pricing:{price_details:{price:'price_first'}},parent:{subscription_item_details:{proration:false}},quantity:1});
    if(version%2===0)invoice.lines.data.reverse();
    return invoice;
  };
  const {quote}=await preview(f,'first');
  f.subscription.latest_invoice.id='in_new_unrelated';f.subscription.default_payment_method={id:'pm_refreshed'};
  f.stripe.paymentMethods={retrieve:async id=>({id,livemode:false,customer:'cus_fixture',card:{fingerprint:'verified-refreshed-card'}})};
  f.subscription.automatic_tax={enabled:false,status:'unrecognized_location',liability:null};
  const result=await confirm(f,quote);assert.equal(result.operation.status,'confirmed');
  assert.equal(f.subscription.trial_end,trial);assert.equal(f.calls.length,1);
  assert.equal((await accountSummary(f.db,uid)).entitlements.plan,'first');
  assert.equal((await claimUpgrade(f.db,uid,f)).upgrade.label,'First Class');
  assert.equal((await claimUpgrade(f.db,uid,f)).upgrade,null);
  assert.equal(f.db.docs.get(f.path+'/state/accomplishments').xp,175);
  await confirm(f,quote);assert.equal(f.calls.length,1);
});

for(const field of ['amount','price','period','quantity','tax','trial','collection','schedule'])test('material '+field+' changes still reject the original quote without a mutation',async()=>{
  const f=await nativeFixture();firestoreRoundTrips(f.db);f.subscription.status='active';const {quote}=await preview(f),original=f.stripe.invoices.createPreview;
  f.stripe.invoices.createPreview=async params=>{const invoice=await original(params),line=invoice.lines.data[0];if(field==='amount')line.amount++;if(field==='price')line.pricing.price_details.price='price_first';if(field==='period')line.period.end++;if(field==='quantity')line.quantity=2;return invoice;};
  if(field==='tax')f.subscription.automatic_tax={enabled:true};if(field==='trial')f.subscription.trial_end++;if(field==='collection')f.subscription.collection_method='send_invoice';if(field==='schedule')f.subscription.schedule='sub_sched_external';
  await rejectCode(()=>confirm(f,quote),'billing-quote-changed');assert.equal(f.calls.length,0);
});

test('reservation detects a competing operation after validation without submitting to Stripe',async()=>{
  const f=await nativeFixture(),{quote}=await preview(f),original=f.stripe.invoices.createPreview;
  f.stripe.invoices.createPreview=async params=>{const invoice=await original(params);f.db.docs.get(f.path+'/billing/test').nativeOperation={quoteId:'other',status:'applied'};return invoice;};
  await rejectCode(()=>confirm(f,quote),'billing-quote-changed');assert.equal(f.calls.length,0);
});

test('authenticated billing handler completes quote, confirmation, sync and single celebration through Firestore serialization',async t=>{
  const f=await nativeFixture();firestoreRoundTrips(f.db);f.setPlan('business');await reconcileMembership(f.db,uid,f);
  const previous=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';t.after(()=>{if(previous===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=previous;});
  const handler=createHandler({identity:async req=>{if(req.headers.authorization!=='Bearer fixture-verified')throw new HttpError(401,'authentication-required');return {uid};},connect:async()=>f.db,configuration:()=>f.config,client:()=>f.stripe});
  async function call(body,authorization='Bearer fixture-verified'){const res={setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;}};await handler({method:'POST',headers:{authorization,origin:'https://preview.travelprox.com'},body},res);return res;}
  assert.equal((await call({action:'native-preview',kind:'change',plan:'first'},'')).code,401);
  const reviewed=await call({action:'native-preview',kind:'change',plan:'first'});assert.equal(reviewed.code,200);
  assert.equal((await call({action:'native-confirm',quoteId:reviewed.data.quote.id,confirmed:false})).code,400);
  const confirmed=await call({action:'native-confirm',quoteId:reviewed.data.quote.id,confirmed:true});assert.equal(confirmed.code,200);assert.equal(confirmed.data.operation.status,'confirmed');
  assert.equal((await accountSummary(f.db,uid)).entitlements.plan,'first');
  assert.equal((await call({action:'claim-upgrade'})).data.upgrade.label,'First Class');
  assert.equal((await call({action:'claim-upgrade'})).data.upgrade,null);assert.equal(f.calls.length,1);
});
test('native Stripe quote shows exact cents and does not make a financial change',async()=>{
  const f=await nativeFixture();f.subscription.status='active';const {quote}=await preview(f);assert.equal(quote.current.id,'economy');assert.equal(quote.proposed.id,'business');assert.equal(quote.prorationCharge,1950);assert.equal(quote.prorationCredit,950);assert.equal(quote.dueNow,1000);assert.equal(quote.proposed.monthlyCents,3900);assert.equal(f.calls.length,0);
});
test('Business to First during the existing trial uses the exact selected price with no immediate charge',async()=>{
  const f=await nativeFixture();
  f.setPlan('business');
  await reconcileMembership(f.db,uid,f);
  const trial=f.subscription.trial_end, {quote}=await preview(f,'first');
  assert.equal(quote.current.id,'business');
  assert.equal(quote.proposed.id,'first');
  assert.equal(quote.dueNow,0);
  assert.equal(quote.nextInvoiceAmount,5900);
  assert.equal(f.previewMode,'recurring');
  assert.deepEqual(f.previewParams,{items:[{id:'si_fixture',price:'price_first',quantity:1}],proration_behavior:'none'});
  await rejectCode(()=>confirmNativeChange(f.db,uid,{action:'native-confirm',quoteId:quote.id,confirmed:false},f),'explicit-confirmation-required');
  assert.equal(f.calls.length,0);
  const {operation}=await confirm(f,quote);
  assert.equal(operation.status,'confirmed');
  assert.equal(operation.paymentUrl,null);
  assert.equal(f.subscription.trial_end,trial);
  assert.equal(f.subscription.status,'trialing');
  assert.deepEqual(f.calls[0].params,f.previewParams);
  const account=await accountSummary(f.db,uid);
  assert.equal(account.entitlements.plan,'first');
  assert.equal(account.entitlements.validUntil,new Date(trial*1000).toISOString());
  const receipt=await claimUpgrade(f.db,uid,f);
  assert.equal(receipt.upgrade.label,'First Class');
  assert.equal((await claimUpgrade(f.db,uid,f)).upgrade,null);
});

test('trial confirmation refuses an invoice preview that omits the selected renewal',async()=>{
  const f=await nativeFixture(),createPreview=f.stripe.invoices.createPreview;
  f.stripe.invoices.createPreview=async params=>{
    const invoice=await createPreview(params);
    invoice.lines.data[0].pricing.price_details.price='price_economy';
    return invoice;
  };
  await rejectCode(()=>preview(f),'invoice-preview-requires-portal');
  assert.equal(f.calls.length,0);
  assert.equal(f.portalRequests.length,0);
});

test('a response claiming the target price cannot override the fresh Stripe subscription',async()=>{
  const f=await nativeFixture();
  f.ignoreUpdate=true;
  const update=f.stripe.subscriptions.update;
  f.stripe.subscriptions.update=async(...args)=>{
    const response=await update(...args);
    response.items.data[0].price=f.prices.find(p=>p.id==='price_business');
    return response;
  };
  const {quote}=await preview(f);
  assert.equal((await confirm(f,quote)).operation.status,'failed');
  assert.equal((await confirm(f,quote)).operation.status,'failed');
  assert.equal((await nativeOperationStatus(f.db,uid,f)).operation.status,'failed');
  assert.equal(f.calls.length,1);
  assert.equal((await accountSummary(f.db,uid)).entitlements.plan,'economy');
  assert.equal((await claimUpgrade(f.db,uid,f)).upgrade,null);
  assert.equal((await managementSummary(f.db,uid,f)).operationPending,false);
});

test('a changed trial end does not activate or celebrate the new plan',async()=>{
  const f=await nativeFixture(),{quote}=await preview(f),update=f.stripe.subscriptions.update;
  f.stripe.subscriptions.update=async(...args)=>{
    const response=await update(...args);
    f.subscription.trial_end-=3600;
    return response;
  };
  assert.equal((await confirm(f,quote)).operation.status,'failed');
  await reconcileMembership(f.db,uid,f);
  assert.equal((await accountSummary(f.db,uid)).entitlements.plan,'economy');
  assert.equal((await claimUpgrade(f.db,uid,f)).upgrade,null);
});

test('an unavailable sync remains processing and can recover without another mutation',async()=>{
  const f=await nativeFixture(),{quote}=await preview(f);
  const update=f.stripe.subscriptions.update,retrieve=f.stripe.subscriptions.retrieve;
  f.stripe.subscriptions.update=async(...args)=>{
    const response=await update(...args);
    f.stripe.subscriptions.retrieve=async()=>{throw Error('temporary-outage');};
    return response;
  };
  assert.equal((await confirm(f,quote)).operation.status,'processing');
  assert.equal((await accountSummary(f.db,uid)).entitlements.plan,'economy');
  assert.equal((await claimUpgrade(f.db,uid,f)).upgrade,null);
  await rejectCode(()=>createPortalSession(f.db,uid,{action:'portal',purpose:'change'},f),'billing-operation-pending');
  assert.equal(f.portalRequests.length,0);
  f.stripe.subscriptions.retrieve=retrieve;
  assert.equal((await nativeOperationStatus(f.db,uid,f)).operation.status,'confirmed');
  assert.equal((await accountSummary(f.db,uid)).entitlements.plan,'business');
  assert.equal(f.calls.length,1);
});

test('a restricted-key rejection is visible and the hosted fallback requires a separate request',async()=>{
  const f=await nativeFixture(),{quote}=await preview(f);
  f.stripe.subscriptions.update=async()=>{throw Object.assign(Error('Forbidden'),{statusCode:403});};
  const {operation}=await confirm(f,quote);
  assert.equal(operation.status,'failed');
  assert.equal(operation.failure,'native-billing-permission-required');
  assert.equal(f.portalRequests.length,0);
  assert.equal((await accountSummary(f.db,uid)).entitlements.plan,'economy');
  await createPortalSession(f.db,uid,{action:'portal',purpose:'change'},f);
  assert.equal(f.portalRequests.length,1);
});

test('native availability is independent of portal availability and transient read failures',async()=>{
  const f=await nativeFixture();
  f.config.portalEnabled=false;
  const initial=await managementSummary(f.db,uid,f);
  assert.equal(initial.nativeAvailable,true);
  assert.equal(initial.portalAvailable,false);
  f.stripe.subscriptions.retrieve=async()=>{throw Error('temporary-outage');};
  const outage=await managementSummary(f.db,uid,f);
  assert.equal(outage.nativeAvailable,true);
  assert.equal(outage.verified,false);
  assert.equal(f.portalRequests.length,0);
});
test('concurrent confirmation and refresh cannot repeat a purchase',async()=>{
  const f=await nativeFixture(),{quote}=await preview(f);const results=await Promise.allSettled([confirm(f,quote),confirm(f,quote),confirm(f,quote)]);assert.ok(results.some(v=>v.status==='fulfilled'));assert.equal(f.calls.filter(c=>c.kind==='subscription').length,1);await confirm(f,quote);assert.equal(f.calls.length,1);
});
test('expired quotes and changed Stripe amounts require a new review without charging',async()=>{
  const f=await nativeFixture(),{quote}=await preview(f);await rejectCode(()=>confirmNativeChange(f.db,uid,{action:'native-confirm',quoteId:quote.id,confirmed:true},{...f,now:Date.now()+301000}),'billing-quote-expired');f.extraAmount=100;await rejectCode(()=>confirm(f,quote),'billing-quote-changed');assert.equal(f.calls.length,0);
});
test('a changed subscription and caller-supplied prices cannot bypass the quote',async()=>{
  const f=await nativeFixture();await rejectCode(()=>previewNativeChange(f.db,uid,{action:'native-preview',kind:'change',plan:'first',price:'price_cheap'},f),'invalid-native-change');const {quote}=await preview(f);f.subscription.cancel_at_period_end=true;await rejectCode(()=>confirm(f,quote),'billing-quote-changed');assert.equal(f.calls.length,0);
});
test('lost mutation responses retry with the same idempotency key',async()=>{
  const f=await nativeFixture(),{quote}=await preview(f),update=f.stripe.subscriptions.update;let fail=true;f.stripe.subscriptions.update=async(...args)=>{const result=await update(...args);if(fail){fail=false;throw Error('lost-response');}return result;};await assert.rejects(()=>confirm(f,quote),/lost-response/);assert.equal((await nativeOperationStatus(f.db,uid,f)).operation.status,'retry-required');await confirm(f,quote);assert.equal(f.calls.length,1);
});
test('scheduled downgrade changes no current limits and creates one two-phase schedule',async()=>{
  const f=await nativeFixture();f.setPlan('first');await reconcileMembership(f.db,uid,f);const originalTrial=f.subscription.trial_end;f.db.docs.set(f.path+'/state/quizzes',{data:[1,2,3,4,5]});f.db.docs.set(f.path+'/members/'+uid+'/leads/one',{notes:'Keep'});const {quote}=await preview(f,'economy');assert.equal(quote.kind,'downgrade');assert.equal(quote.dueNow,0);await confirm(f,quote);await confirm(f,quote);assert.equal(f.calls.filter(c=>c.kind==='schedule-create').length,1);const phases=f.calls.find(c=>c.kind==='schedule-update').params.phases;assert.equal(phases[0].trial_end,originalTrial);assert.equal(phases[1].items[0].price,'price_economy');assert.equal((await accountSummary(f.db,uid)).entitlements.plan,'first');assert.deepEqual(f.db.docs.get(f.path+'/state/quizzes').data,[1,2,3,4,5]);assert.equal(f.db.docs.get(f.path+'/members/'+uid+'/leads/one').notes,'Keep');
});
test('period-end cancellation has no proration and retains current access',async()=>{
  const f=await nativeFixture(),{quote}=await previewNativeChange(f.db,uid,{action:'native-preview',kind:'cancel'},f);assert.equal(quote.dueNow,0);assert.equal(quote.prorationCredit,0);await confirm(f,quote);assert.equal(f.calls.at(-1).params.cancel_at_period_end,true);assert.equal(f.calls.at(-1).params.proration_behavior,'none');assert.equal((await accountSummary(f.db,uid)).entitlements.active,true);
});
test('cancellation explicitly replaces an existing scheduled downgrade',async()=>{
  const f=await nativeFixture();f.setPlan('first');await reconcileMembership(f.db,uid,f);await confirm(f,(await preview(f,'economy')).quote);
  const originalSchedule=f.subscription.schedule,before=structuredClone(f.schedules.get(originalSchedule)),callsBefore=f.calls.length;
  const {quote}=await previewNativeChange(f.db,uid,{action:'native-preview',kind:'cancel'},f);
  assert.equal(quote.replacesScheduledChange,true);assert.equal(quote.dueNow,0);
  assert.equal(f.subscription.schedule,originalSchedule);assert.deepEqual(f.schedules.get(originalSchedule),before);assert.equal(f.calls.length,callsBefore);
  const details=f.schedulePreview.schedule_details;assert.equal(details.end_behavior,'cancel');assert.equal(details.proration_behavior,'none');assert.equal(details.phases.length,1);assert.equal(details.phases[0].end_date,f.subscription.trial_end);assert.equal(details.phases[0].trial_end,f.subscription.trial_end);assert.equal(details.phases[0].items[0].price,'price_first');
  await confirm(f,quote);assert.equal(f.subscription.schedule,null);assert.equal(f.subscription.cancel_at_period_end,true);
});

test('scheduled cancellation preview rejects a foreign schedule without mutation',async()=>{
  const f=await nativeFixture();f.setPlan('first');await reconcileMembership(f.db,uid,f);await confirm(f,(await preview(f,'economy')).quote);
  const original=f.stripe.subscriptionSchedules.retrieve;let reads=0;
  f.stripe.subscriptionSchedules.retrieve=async key=>{const value=await original(key);if(++reads===2)value.customer='cus_foreign';return value;};
  const before=f.calls.length;await rejectCode(()=>previewNativeChange(f.db,uid,{action:'native-preview',kind:'cancel'},f),'subscription-binding-mismatch');assert.equal(f.calls.length,before);assert.ok(f.subscription.schedule);
});
test('lifetime complimentary membership and platform roles block native financial operations',async()=>{
  const f=await nativeFixture(),{quote}=await preview(f),grant={source:'complimentary',plan:'first',status:'active',lifetime:true,validUntil:null};f.db.docs.set(f.path+'/entitlements/current',grant);f.db.docs.set('platformAdmins/'+uid,{active:true,role:'super-admin'});await rejectCode(()=>confirm(f,quote),'native-membership-protected');assert.equal(f.calls.length,0);assert.deepEqual(f.db.docs.get(f.path+'/entitlements/current'),grant);assert.equal((await accountSummary(f.db,uid)).superAdmin,true);
});
test('upgrade celebrations wait for verification, claim once and never award marketing XP',async()=>{
  const f=await nativeFixture();f.subscription.status='active';await reconcileMembership(f.db,uid,f);f.db.docs.set(f.path+'/state/accomplishments',{xp:175,achievements:{}});f.paymentPending=true;const {operation}=await confirm(f,(await preview(f)).quote);assert.equal(operation.status,'pending-payment');assert.equal(operation.paymentUrl,'https://invoice.stripe.com/i/payment');assert.equal((await claimUpgrade(f.db,uid,f)).upgrade,null);assert.equal((await accountSummary(f.db,uid)).entitlements.plan,'economy');f.setPlan('business');f.subscription.latest_invoice.status='paid';f.subscription.pending_update=null;await processStripeEvent(f.db,f.makeEvent('evt_upgradepaid'),f);assert.equal((await nativeOperationStatus(f.db,uid,f)).operation.status,'confirmed');const claims=await Promise.all([claimUpgrade(f.db,uid,f),claimUpgrade(f.db,uid,f)]);assert.equal(claims.filter(c=>c.upgrade).length,1);assert.equal(claims.find(c=>c.upgrade).upgrade.label,'Business Class');assert.equal(f.db.docs.get(f.path+'/state/accomplishments').xp,175);
});
test('native invoice lists, details and download URLs remain scoped to the owner',async()=>{
  const f=await nativeFixture();let data=await nativeInvoices(f.db,uid,f);assert.equal(data.invoices.length,1);assert.equal(data.invoices[0].pdf,'https://pay.stripe.com/invoice/test/pdf');data=await nativeInvoices(f.db,uid,{...f,invoiceId:'in_owned'});assert.equal(data.invoice.lines[0].description,'Economy membership');await rejectCode(()=>nativeInvoices(f.db,uid,{...f,invoiceId:'in_foreign'}),'invoice-not-found');await rejectCode(()=>nativeInvoices(f.db,uid,{...f,after:'in_foreign'}),'invoice-not-found');assert.equal(invoiceLink('javascript:alert(1)'),null);assert.equal(invoiceLink('https://attacker.invalid/pdf'),null);
});
test('foreign accounts cannot read quotes, invoices or confirm another member’s operation',async()=>{
  const f=await nativeFixture(),{quote}=await preview(f);await rejectCode(()=>confirmNativeChange(f.db,'other-user',{action:'native-confirm',quoteId:quote.id,confirmed:true},f),'account-not-provisioned');await rejectCode(()=>nativeInvoices(f.db,'other-user',f),'account-not-provisioned');assert.equal(f.calls.length,0);
});


test('retention eligibility starts only when the first full-price paid monthly period ends',async()=>{
  const f=await establishedFixture(),invoice=f.retentionHistory[0],line=invoice.lines.data[0];
  const now=Math.floor(Date.now()/1000);line.period={start:now-86400,end:now+29*86400};
  assert.equal((await managementSummary(f.db,uid,f)).retention.offerAvailable,false);
  await rejectCode(()=>retentionPreview(f),'retention-not-eligible');assert.equal(f.calls.length,0);
  const binding={customerId:'cus_fixture',subscriptionId:'sub_fixture',status:'active'};
  assert.equal(await retentionEligible(f.stripe,f.config,binding,line.period.end*1000-1),false);
  assert.equal(await retentionEligible(f.stripe,f.config,binding,line.period.end*1000),true);
  f.subscription.status='trialing';f.subscription.trial_end=f.subscription.items.data[0].current_period_end;
  assert.equal(await retentionEligible(f.stripe,f.config,{...binding,status:'trialing'},line.period.end*1000),false);
  await rejectCode(()=>retentionPreview(f),'retention-not-eligible');
});
const ineligibleHistory={
  'zero-dollar trial invoice':(i,l)=>{i.total=i.subtotal=i.amount_paid=i.amount_due=l.amount=0;},
  'discounted monthly invoice':(i,l)=>{i.total=i.amount_paid=i.amount_due=l.amount=950;i.discounts=['di_half'];},
  'line-only discount':(i,l)=>{l.discount_amounts=[{amount:1}];},
  'prorated full-price line':(i,l)=>{l.parent.subscription_item_details.proration=true;},
  'short paid period':(i,l)=>{l.period.start=l.period.end-7*86400;},
  'unpaid invoice':i=>{i.status='open';i.amount_paid=0;},
  'partial payment':i=>{i.amount_paid=950;},
  'customer credit':i=>{i.starting_balance=-1900;i.amount_due=0;},
  'out-of-band payment':i=>{i.amount_paid_off_stripe=1900;},
  'credited invoice':i=>{i.post_payment_credit_notes_amount=1900;},
  'foreign customer':i=>{i.customer='cus_other';},
  'foreign subscription':i=>{i.parent.subscription_details.subscription='sub_other';},
  'foreign line subscription':(i,l)=>{l.parent.subscription_item_details.subscription='sub_other';},
  'unrecognized price':(i,l)=>{l.pricing.price_details.price='price_other';},
  'unresolved additional lines':i=>{i.lines.has_more=true;},
  'manual invoice':i=>{i.billing_reason='manual';}
};
for(const [name,change]of Object.entries(ineligibleHistory))test('retention eligibility rejects '+name,async()=>{
  const f=await establishedFixture(),invoice=f.retentionHistory[0];change(invoice,invoice.lines.data[0]);
  assert.equal((await managementSummary(f.db,uid,f)).retention.offerAvailable,false);
  await rejectCode(()=>retentionPreview(f),'retention-not-eligible');assert.equal(f.calls.length,0);assert.equal(f.db.docs.has(retentionPath(uid)),false);
});
for(const [name,change]of Object.entries({
  'no payment receipt':f=>{f.retentionPayments=[];},
  'failed payment':f=>{f.retentionPayments[0].payment.payment_intent.status='requires_payment_method';},
  'external payment record':f=>{f.retentionPayments[0].payment.type='payment_record';},
  'refunded payment':f=>{f.retentionPayments[0].payment.payment_intent.latest_charge.amount_refunded=1900;},
  'wrong receipt invoice':f=>{f.retentionPayments[0].invoice='in_other';},
  'foreign payment customer':f=>{f.retentionPayments[0].payment.payment_intent.customer='cus_other';}
}))test('retention eligibility requires successful Stripe payment: '+name,async()=>{
  const f=await establishedFixture();change(f);await rejectCode(()=>retentionPreview(f),'retention-not-eligible');assert.equal(f.calls.length,0);
});
test('retention eligibility scans past recent ineligible invoices using owner-bound pagination',async()=>{
  const f=await establishedFixture(),qualified=structuredClone(f.retentionHistory[0]);
  const recent=structuredClone(qualified);recent.id='in_recent';recent.discounts=['di_old_discount'];
  const queries=[];f.stripe.invoices.list=async params=>{queries.push(params);return params.starting_after?{data:[qualified],has_more:false}:{data:[recent],has_more:true};};
  assert.equal((await managementSummary(f.db,uid,f)).retention.offerAvailable,true);
  assert.equal(queries.length,2);assert.equal(queries[1].starting_after,'in_recent');
  for(const q of queries){assert.equal(q.customer,'cus_fixture');assert.equal(q.subscription,'sub_fixture');assert.equal(q.status,'paid');}
});
test('retention eligibility rechecks an unaccepted quote before any reservation or Stripe mutation',async()=>{
  const f=await establishedFixture(),{quote}=await retentionPreview(f);f.retentionHistory=[];
  await rejectCode(()=>confirm(f,quote),'retention-not-eligible');assert.equal(f.calls.length,0);assert.equal(f.db.docs.has(retentionPath(uid)),false);
});
test('retention eligibility never revokes an already accepted discount or blocks its replay',async()=>{
  const f=await establishedFixture(),{quote}=await retentionPreview(f);await confirm(f,quote);
  const ledger=structuredClone(f.db.docs.get(retentionPath(uid))),count=f.calls.length;
  f.retentionHistory=[];f.stripe.invoicePayments.list=async()=>{throw Error('read unavailable');};
  assert.equal((await confirm(f,quote)).operation.status,'retention-confirmed');
  const summary=await managementSummary(f.db,uid,f);assert.equal(summary.retention.active.percentOff,50);
  assert.equal(f.calls.length,count);assert.deepEqual(f.db.docs.get(retentionPath(uid)),ledger);
});
test('retention eligibility never blocks retries of a previously accepted executing operation',async()=>{
  const f=await establishedFixture(),{quote}=await retentionPreview(f),retrieve=f.stripe.subscriptionSchedules.retrieve;let broken=true;
  f.stripe.subscriptionSchedules.retrieve=async id=>{const schedule=await retrieve(id);if(broken&&schedule.phases.length)schedule.phases[1].discounts=[];return schedule;};
  await rejectCode(()=>confirm(f,quote),'retention-verification-pending');f.retentionHistory=[];broken=false;
  assert.equal((await confirm(f,quote)).operation.status,'retention-confirmed');assert.equal(f.calls.filter(c=>c.kind==='schedule-create').length,1);
});
test('retention eligibility failure leaves ordinary downgrade and cancellation available',async()=>{
  for(const kind of ['change','cancel']){
    const f=await establishedFixture();f.setPlan('first');f.retentionHistory=[];await reconcileMembership(f.db,uid,f);
    const summary=await managementSummary(f.db,uid,f);assert.equal(summary.retention.offerAvailable,false);assert.equal(summary.nativeAvailable,true);assert.equal(summary.portalAvailable,true);assert.equal(summary.retention.alternatives.length,3);
    const {quote}=await previewNativeChange(f.db,uid,{action:'native-preview',kind,...(kind==='change'?{plan:'economy'}:{})},f);
    assert.ok(['scheduled','cancellation-scheduled'].includes((await confirm(f,quote)).operation.status));
  }
});
test('retention eligibility read failures hide only the optional offer',async()=>{
  const f=await establishedFixture();f.stripe.invoices.list=async()=>{throw Error('permission denied');};
  const summary=await managementSummary(f.db,uid,f);assert.equal(summary.retention.offerAvailable,false);assert.equal(summary.verified,true);assert.equal(summary.nativeAvailable,true);assert.equal(summary.portalAvailable,true);
  await confirm(f,(await previewNativeChange(f.db,uid,{action:'native-preview',kind:'cancel'},f)).quote);assert.equal(f.subscription.cancel_at_period_end,true);
});
