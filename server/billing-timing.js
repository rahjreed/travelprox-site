import {createHash,timingSafeEqual,randomUUID} from 'node:crypto';
import {HttpError} from './http.js';
import {validatePrice} from './billing.js';
import {subscriptionAccess} from './billing-sync.js';
import {renewalGraceEvidence,withRenewalGrace} from './billing-grace.js';
import {scheduleDowngrade} from './billing-downgrade.js';
import {effectiveEntitlements} from './accounts.js';

export const timingPath='_lr3bTiming/provider-v1';
export const timingApp='travel-pro-x-lr3b-timing';
const id=value=>typeof value==='string'?value:value?.id;
const actions=['review-initialization','align-clock','initialize','status','fail-renewal','retry-failure','expire-grace','recover','schedule-downgrade','apply-downgrade','close'];
const digest=value=>createHash('sha256').update(value).digest();
const requireCheck=(ok,code)=>{if(!ok)throw new HttpError(409,code);};

export function alignmentTarget(clock,subscription,now){
  const target=Math.floor(now/1000)+60;
  requireCheck(subscription.status==='past_due'&&Number.isSafeInteger(subscription.items?.data?.[0]?.current_period_end)&&target<subscription.items.data[0].current_period_end,'timing-alignment-outside-period');
  return clock.frozen_time>=target?null:target;
}

export function authorizeTiming(req,env=process.env,now=Date.now()){
  const expires=Date.parse(env.TPX_LR3B_TIMING_EXPIRES_AT||'');
  if(env.VERCEL_ENV!=='preview'||env.VERCEL_GIT_COMMIT_REF!=='preview/multi-tenant-foundation'||!Number.isFinite(expires)||expires<=now)throw new HttpError(404,'not-found');
  const secret=env.TPX_LR3B_TIMING_SECRET;
  if(!secret||secret.length<32||!timingSafeEqual(digest(req.headers?.authorization||''),digest('Bearer '+secret)))throw new HttpError(401,'timing-credential-required');
}

function owned(object,run,kind){
  requireCheck(object&&object.livemode===false&&object.metadata?.tpx_app===timingApp&&object.metadata?.tpx_fixture===run.id,'timing-foreign-'+kind);
  return object;
}

// Only these explicit fixture timestamps are varied. Date.now(), subscriber
// reconciliation, Firebase and all application databases retain their real time.
export async function timingObservation(stripe,run,subscription,clock,config){
  const sub=subscription;
  owned(sub,run,'subscription');
  requireCheck(id(sub.customer)===run.customerId&&id(sub.test_clock)===run.clockId,'timing-binding-mismatch');
  if(typeof sub.latest_invoice==='string')sub.latest_invoice=await stripe.invoices.retrieve(sub.latest_invoice);
  const invoice=sub.latest_invoice;
  requireCheck(invoice?.livemode===false&&id(invoice.customer)===run.customerId&&id(invoice.parent?.subscription_details?.subscription||invoice.subscription)===sub.id,'timing-invoice-mismatch');
  const item=sub.items?.data?.[0],plan=Object.keys(config.prices).find(plan=>config.prices[plan]===item?.price?.id);
  requireCheck(['business','economy'].includes(plan)&&sub.items.data.length===1&&!sub.items.has_more&&item.quantity===1,'timing-price-mismatch');
  validatePrice(item.price,plan,config.prices[plan]);
  const now=clock.frozen_time*1000;
  const record={customerId:run.customerId};
  const evidence=await renewalGraceEvidence(stripe,sub,record,now);
  const session={payment_status:'paid',metadata:{tpx_purpose:'reenroll'}};
  const at=async timestamp=>{
    const access=withRenewalGrace(subscriptionAccess(sub,session,timestamp),sub,await renewalGraceEvidence(stripe,sub,record,timestamp),timestamp);
    // Reuse the serving entitlement gate in an ephemeral, read-only workspace.
    // This projection is never a Firebase user, grant, public page or Firestore write.
    const grant={source:'subscription',status:access.active?'active':'inactive',plan,lifetime:false,validUntil:access.validUntil};
    const tx={get:async path=>path==='workspaces/lr3b-timing'?{type:'individual',ownerUid:'lr3b-timing',status:'active'}:path==='workspaces/lr3b-timing/members/lr3b-timing'?{uid:'lr3b-timing',role:'owner',active:true}:path==='workspaces/lr3b-timing/entitlements/current'?grant:null};
    const entitlements=await effectiveEntitlements(tx,'lr3b-timing','lr3b-timing',timestamp);
    return {at:timestamp,active:entitlements.active,plan:entitlements.plan,funnels:entitlements.funnels,validUntil:access.validUntil};
  };
  const observation={clockTime:clock.frozen_time,subscriptionId:sub.id,status:sub.status,plan,invoice:{id:invoice.id,status:invoice.status,reason:invoice.billing_reason,paid:invoice.amount_paid,remaining:invoice.amount_remaining,attempts:invoice.attempt_count,periodStart:invoice.period_start,periodEnd:invoice.period_end},access:await at(now),grace:evidence||null};
  if(evidence){
    observation.boundary={start:await at(evidence.startsAt),before:await at(evidence.endsAt-1),exact:await at(evidence.endsAt),after:await at(evidence.endsAt+1)};
  }
  return observation;
}

export async function runTiming(db,stripe,config,input,{now=Date.now()}={}){
  if(!input||Object.keys(input).some(k=>k!=='action')||!actions.includes(input.action))throw new HttpError(400,'invalid-timing-action');
  if(!config?.configured||!config.syncEnabled||!stripe||config.accountId!=='acct_1UeuTd8c4pFptBOL')throw new HttpError(503,'timing-sandbox-not-configured');
  const account=await stripe.accounts.retrieve();requireCheck(account.id===config.accountId,'timing-account-mismatch');
  const token=randomUUID(),action=input.action;
  let run=await db.runTransaction(async tx=>{
    let run=await tx.get(timingPath);
    if(!run){
      requireCheck(action==='initialize','timing-not-initialized');
      run={id:randomUUID(),createdAt:now,frozenStart:Math.floor(now/1000)-35*86400,clockId:null,customerId:null,subscriptionId:null,successMethod:null,declineMethod:null,scheduleId:null,downgradeAt:null,observations:[],closed:false};
    }
    requireCheck(!run.lease||run.lease.expiresAt<=now,'timing-operation-busy');
    if(!run.subscriptionId&&action!=='review-initialization')requireCheck(now-run.createdAt<20*3600000,'timing-partial-requires-review');
    tx.set(timingPath,{...run,lease:{token,expiresAt:now+300000}});return run;
  });
  const save=async patch=>db.runTransaction(async tx=>{
    const latest=await tx.get(timingPath);requireCheck(latest?.lease?.token===token,'timing-lease-lost');
    run={...run,...patch};tx.set(timingPath,{...run,lease:latest.lease});
  });
  const key=suffix=>({idempotencyKey:'tpx-lr3b-timing-'+run.id+'-'+suffix});
  const meta={tpx_app:timingApp,tpx_fixture:run.id};
  try{
    if(action==='review-initialization'){
      // Only review the empty reservation left by a denied/lost clock-create
      // response. Never reset a customer, subscription or retained clock.
      requireCheck(!run.clockId&&!run.customerId&&!run.subscriptionId&&!run.successMethod&&!run.closed,'timing-review-not-empty');
      const clocks=await stripe.testHelpers.testClocks.list({limit:100});
      requireCheck(!clocks.has_more,'timing-clock-review-truncated');
      const matching=clocks.data.filter(clock=>clock.name==='TPX LR3B isolated '+run.id);
      requireCheck(matching.length<=1&&matching.every(clock=>clock.livemode===false&&clock.frozen_time===run.frozenStart&&clock.status==='ready'),'timing-clock-review-conflict');
      const reviews=[...(run.setupReviews||[]),{at:now,previousCreatedAt:run.createdAt,matchedClockId:matching[0]?.id||null}];
      await save({clockId:matching[0]?.id||null,createdAt:now,setupReviews:reviews});
      return {reviewed:true,runId:run.id,clockId:run.clockId,matchedClocks:matching.length};
    }
    if(action==='initialize'&&!run.subscriptionId){
      for(const plan of ['business','economy'])validatePrice(await stripe.prices.retrieve(config.prices[plan],{expand:['product']}),plan,config.prices[plan]);
      if(!run.clockId){const clock=await stripe.testHelpers.testClocks.create({frozen_time:run.frozenStart,name:'TPX LR3B isolated '+run.id},key('clock'));requireCheck(clock.livemode===false,'timing-live-clock');await save({clockId:clock.id});}
      if(!run.customerId){const customer=owned(await stripe.customers.create({test_clock:run.clockId,metadata:meta,payment_method:'pm_card_visa',invoice_settings:{default_payment_method:'pm_card_visa'}},key('customer')),run,'customer');await save({customerId:customer.id,successMethod:id(customer.invoice_settings.default_payment_method)});}
      const customer=owned(await stripe.customers.retrieve(run.customerId),run,'customer');requireCheck(id(customer.test_clock)===run.clockId,'timing-clock-mismatch');
      const sub=owned(await stripe.subscriptions.create({customer:run.customerId,items:[{price:config.prices.business,quantity:1}],default_payment_method:run.successMethod,payment_behavior:'error_if_incomplete',metadata:meta,automatic_tax:{enabled:false},billing_mode:{type:'flexible'}},key('subscription')),run,'subscription');
      await save({subscriptionId:sub.id});
    }
    requireCheck(!!run.subscriptionId,'timing-not-initialized');
    const customer=owned(await stripe.customers.retrieve(run.customerId),run,'customer');requireCheck(id(customer.test_clock)===run.clockId,'timing-clock-mismatch');
    const clock=await stripe.testHelpers.testClocks.retrieve(run.clockId);
    requireCheck(clock.livemode===false&&clock.name==='TPX LR3B isolated '+run.id,'timing-foreign-clock');
    const sub=owned(await stripe.subscriptions.retrieve(run.subscriptionId,{expand:['items.data.price.product']}),run,'subscription');
    requireCheck(id(sub.customer)===run.customerId&&id(sub.test_clock)===run.clockId,'timing-binding-mismatch');
    if(clock.status!=='ready')return {pending:true,action,clockId:run.clockId,clockStatus:clock.status,runId:run.id};
    if(run.closed)return {closed:true,runId:run.id,subscriptionId:sub.id,status:sub.status,observations:run.observations};
    const before=await timingObservation(stripe,run,sub,clock,config);
    const advance=async timestamp=>{
      requireCheck(Number.isSafeInteger(timestamp)&&timestamp>clock.frozen_time,'timing-invalid-advance');
      await stripe.testHelpers.testClocks.advance(run.clockId,{frozen_time:timestamp},key('advance-'+timestamp));
      return {pending:true,runId:run.id,clockId:run.clockId,target:timestamp};
    };
    if(action==='align-clock'){
      // Stripe's Event.created remains wall time even on a historical clock.
      // Advance only the fixture clock, never alter provider event timestamps or
      // server time, and never cross another renewal while catching up.
      requireCheck(!!run.failureTarget&&before.invoice.reason==='subscription_cycle'&&before.invoice.status==='open'&&before.invoice.remaining>0,'timing-failed-renewal-required');
      const target=alignmentTarget(clock,sub,now);
      return target===null?{alreadyAligned:true,runId:run.id}:advance(target);
    }
    if(action==='fail-renewal'){
      if(run.failureTarget)return clock.frozen_time>=run.failureTarget?{alreadyAdvanced:true,runId:run.id}:advance(run.failureTarget);
      requireCheck(sub.status==='active'&&before.invoice.status==='paid'&&before.plan==='business','timing-paid-period-required');
      if(!run.declineMethod){const method=await stripe.paymentMethods.attach('pm_card_chargeCustomerFail',{customer:run.customerId},key('decline-method'));requireCheck(method.livemode===false&&id(method.customer)===run.customerId,'timing-payment-binding');await save({declineMethod:method.id});}
      await stripe.subscriptions.update(sub.id,{default_payment_method:run.declineMethod},key('decline-default'));
      await save({failureTarget:sub.items.data[0].current_period_end+7200,paidInvoiceId:before.invoice.id});
      return advance(run.failureTarget);
    }
    if(action==='retry-failure'){
      requireCheck(!!before.grace&&before.invoice.status==='open','timing-failed-renewal-required');
      try{await stripe.invoices.pay(before.invoice.id,{payment_method:run.declineMethod},key('retry-decline'));}
      catch(error){if(error.type!=='StripeCardError')throw error;}
      await save({firstGrace:run.firstGrace||before.grace});
      return {retrySubmitted:true,runId:run.id};
    }
    if(action==='expire-grace'){
      requireCheck(!!before.grace,'timing-grace-required');
      const target=Math.floor(before.grace.endsAt/1000)+1;
      if(clock.frozen_time>=target)return {alreadyAdvanced:true,runId:run.id};
      await save({firstGrace:run.firstGrace||before.grace});return advance(target);
    }
    if(action==='recover'){
      requireCheck(before.invoice.reason==='subscription_cycle'&&before.invoice.status==='open'&&!!run.firstGrace&&clock.frozen_time*1000>=run.firstGrace.endsAt,'timing-expired-renewal-required');
      await stripe.subscriptions.update(sub.id,{default_payment_method:run.successMethod},key('restore-default'));
      const invoice=await stripe.invoices.pay(before.invoice.id,{payment_method:run.successMethod},key('recover'));
      requireCheck(invoice.livemode===false&&invoice.status==='paid'&&invoice.amount_paid>0,'timing-payment-unconfirmed');
      await save({recoveredInvoiceId:invoice.id});return {recoverySubmitted:true,runId:run.id,invoiceId:invoice.id};
    }
    if(action==='schedule-downgrade'){
      requireCheck(sub.status==='active'&&before.plan==='business'&&before.invoice.status==='paid'&&!!run.recoveredInvoiceId,'timing-recovery-required');
      requireCheck(!sub.schedule||id(sub.schedule)===run.scheduleId,'timing-schedule-conflict');
      if(!run.scheduleId){const schedule=await scheduleDowngrade(stripe,{subscriptionId:sub.id,customerId:run.customerId,currentPrice:config.prices.business,targetPrice:config.prices.economy,effectiveAt:sub.items.data[0].current_period_end,trialEnd:null},key);await save({scheduleId:schedule.id,downgradeAt:sub.items.data[0].current_period_end});}
      return {scheduled:true,runId:run.id,scheduleId:run.scheduleId,effectiveAt:run.downgradeAt};
    }
    if(action==='apply-downgrade'){
      if(run.downgradeAt&&clock.frozen_time>=run.downgradeAt+7200)return {alreadyAdvanced:true,runId:run.id};
      requireCheck(!!run.scheduleId&&id(sub.schedule)===run.scheduleId,'timing-schedule-required');
      const schedule=await stripe.subscriptionSchedules.retrieve(run.scheduleId);
      requireCheck(schedule.livemode===false&&id(schedule.customer)===run.customerId&&id(schedule.subscription)===sub.id,'timing-foreign-schedule');
      return advance(run.downgradeAt+7200);
    }
    if(action==='close'){
      if(sub.status!=='canceled')await stripe.subscriptions.cancel(sub.id,{invoice_now:false,prorate:false},key('close'));
      await save({closed:true});return {closed:true,runId:run.id,subscriptionId:sub.id};
    }
    // Preserve small, sanitized snapshots. Never persist card data, secrets,
    // Checkout URLs or customer objects. No subscriber collection is accessed.
    const observations=[...run.observations,{action,observedAt:new Date(now).toISOString(),...before}].slice(-24);
    if(before.grace&&run.firstGrace)requireCheck(before.grace.startsAt===run.firstGrace.startsAt&&before.grace.endsAt===run.firstGrace.endsAt,'timing-grace-extended');
    await save({observations,...(before.grace&&!run.firstGrace?{firstGrace:before.grace}:{})});
    return {runId:run.id,clockId:run.clockId,customerId:run.customerId,subscriptionId:sub.id,closed:false,observation:before,observations};
  }finally{
    await db.runTransaction(async tx=>{const latest=await tx.get(timingPath);if(latest?.lease?.token===token)tx.set(timingPath,{...latest,lease:null});});
  }
}
