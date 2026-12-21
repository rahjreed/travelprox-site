import {planForPrice,termsFor,plansFor} from './offer-runtime.js';
import {randomUUID,createHash} from 'node:crypto';
import {catalog,requireWorkspace} from './accounts.js';
import {HttpError} from './http.js';
import {ensureTrialKey,indexHistoricalTrials,trialClaim} from './billing-trials.js';
import {canReenroll,createReenrollment} from './billing-reenrollment.js';
import {recoveryState} from './billing-recovery.js';

export const billingPlans=Object.freeze(Object.fromEntries(Object.entries(catalog).map(([id,plan])=>[id,{id,label:({launch:'Launch',economy:'Economy',business:'Business Class',first:'First Class',first_arcade:'First Class + Arcade'})[id],monthlyCents:plan.monthlyCents,trialDays:7}])));
export const billingOrigin='https://preview.travelprox.com';
const app='travel-pro-x',accountId='acct_1UeuTd8c4pFptBOL';
export function billingConfig(env=process.env){
  const prices=Object.fromEntries(Object.keys(billingPlans).filter(id=>id!=='first_arcade').map(id=>[id,env['STRIPE_TEST_PRICE_'+id.toUpperCase()]]));
  const configured=env.VERCEL_ENV==='preview'&&env.TPX_STRIPE_TEST_CHECKOUT==='true'&&env.STRIPE_TEST_ACCOUNT_ID===accountId&&/^(sk|rk)_test_[A-Za-z0-9]+$/.test(env.STRIPE_TEST_SECRET_KEY||'')&&Object.values(prices).every(id=>/^price_[A-Za-z0-9]+$/.test(id||''))&&new Set(Object.values(prices)).size===4;
  const syncEnabled=configured&&env.TPX_STRIPE_TEST_SYNC==='true';
  const nativeEnabled=syncEnabled&&env.TPX_STRIPE_TEST_NATIVE==='true';
  const publishableKey=/^pk_test_[A-Za-z0-9]+$/.test(env.STRIPE_TEST_PUBLISHABLE_KEY||'')?env.STRIPE_TEST_PUBLISHABLE_KEY:null;
  const embeddedEnabled=syncEnabled&&env.TPX_STRIPE_TEST_EMBEDDED==='true'&&!!publishableKey;
  const portalRequested=syncEnabled&&env.TPX_STRIPE_TEST_PORTAL==='true',planChangesEnabled=nativeEnabled||portalRequested;
  return {configured,prices,accountId,blogPrice:env.STRIPE_TEST_PRICE_BLOG,embeddedEnabled,publishableKey,key:env.STRIPE_TEST_SECRET_KEY,syncEnabled,webhookSecret:env.STRIPE_TEST_WEBHOOK_SECRET,planChangesEnabled,nativeEnabled,portalEnabled:portalRequested&&/^bpc_[A-Za-z0-9]+$/.test(env.STRIPE_TEST_PORTAL_CONFIGURATION||'')&&/^bpc_[A-Za-z0-9]+$/.test(env.STRIPE_TEST_PORTAL_BILLING_CONFIGURATION||''),portalConfiguration:env.STRIPE_TEST_PORTAL_CONFIGURATION,portalBillingConfiguration:env.STRIPE_TEST_PORTAL_BILLING_CONFIGURATION};
}
async function context(tx,uid){
  const user=await tx.get('users/'+uid);if(!user)throw new HttpError(404,'account-not-provisioned');
  const {grant}=await requireWorkspace(tx,uid,user.personalWorkspaceId);
  const reason=grant?.source==='complimentary'&&grant.lifetime===true?'lifetime-membership-protected':grant?.source!=='none'||grant?.status!=='pending'?'membership-already-managed':null;
  return {user,workspaceId:user.personalWorkspaceId,path:'workspaces/'+user.personalWorkspaceId+'/billing/test',grant,reason};
}
function eligible(ctx){if(ctx.reason)throw new HttpError(409,ctx.reason);}
export function validatePrice(price,plan,expectedId,config={}){
  const terms=termsFor(config,plan,expectedId);
  if(!price||price.id!==expectedId||price.livemode!==false||price.active!==true||price.currency!=='usd'||price.unit_amount!==terms.monthlyCents||price.type!=='recurring'||price.billing_scheme!=='per_unit'||price.recurring?.interval!==(terms.interval||'month')||price.recurring?.interval_count!==1||price.recurring?.usage_type!=='licensed'||price.transform_quantity||price.custom_unit_amount||!price.product||typeof price.product==='string'||price.product.deleted||price.product.active!==true||price.product.livemode!==false||price.product.metadata?.tpx_app!==app||price.product.metadata?.tpx_plan!==plan)throw new HttpError(503,'billing-price-misconfigured');
}
const metadata=(ctx,attempt)=>({tpx_app:app,tpx_workspace:ctx.workspaceId,tpx_plan:attempt.plan,tpx_attempt:attempt.id});
export function sessionFor(session,ctx,attempt,customerId){
  if(!session||session.livemode!==false||!/^cs_test_/.test(session.id)||session.mode!=='subscription'||session.customer!==customerId||session.client_reference_id!==ctx.user.uid||Object.entries(metadata(ctx,attempt)).some(([key,value])=>session.metadata?.[key]!==value))throw new HttpError(409,'billing-record-requires-review');
  return session;
}
function checkoutUrl(session){
  let url;try{url=new URL(session.url);}catch{throw new HttpError(503,'checkout-unavailable');}
  if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com'||url.username||url.password)throw new HttpError(503,'checkout-unavailable');
  return url.href;
}
function checkoutResult(session,config,reused){
  if(['embedded','embedded_page'].includes(session.ui_mode)){
    if(!config.embeddedEnabled||typeof session.client_secret!=='string'||!session.client_secret.startsWith(session.id+'_secret_'))throw new HttpError(503,'embedded-checkout-not-configured');
    return {mode:'test',ui:'embedded',clientSecret:session.client_secret,publishableKey:config.publishableKey,reused};
  }
  return {url:checkoutUrl(session),mode:'test',ui:'hosted',reused};
}
async function remember(db,uid,attempt,customerId,session){
  if(session.status==='complete')await ensureTrialKey(db);
  return db.runTransaction(async tx=>{
    const ctx=await context(tx,uid);eligible(ctx);const current=await tx.get(ctx.path);
    if(current?.attempt?.id!==attempt.id||current.customerId!==customerId)throw new HttpError(409,'checkout-state-conflict');
    const complete=current.status==='complete'||session.status==='complete';
    const claim=complete?await trialClaim(tx,ctx,current,{consume:true}):null;
    if(claim&&!claim.eligible)throw new HttpError(409,'trial-already-used');
    claim?.writes();
    tx.set(ctx.path,{...current,status:complete?'complete':session.status,sessionId:session.id,sessionExpiresAt:session.expires_at||null,trialUsed:current.trialUsed===true||complete,updatedAt:new Date().toISOString()});
  });
}
export async function billingSummary(db,uid,{config=billingConfig(),stripe}={}){
  let {ctx,record}=await db.runTransaction(async tx=>{const ctx=await context(tx,uid);return {ctx,record:await tx.get(ctx.path)};});
  if(config.configured&&!ctx.reason&&record?.sessionId&&stripe){
    const session=sessionFor(await stripe.checkout.sessions.retrieve(record.sessionId),ctx,record.attempt,record.customerId);
    await remember(db,uid,record.attempt,record.customerId,session);record={...record,status:session.status,trialUsed:record.trialUsed||session.status==='complete'};
  }
  const reenroll=canReenroll(ctx.grant,record)||record?.attempt?.purpose==='reenroll'&&!record.subscriptionId;
  return {purpose:reenroll?'reenroll':'trial',mode:'test',configured:config.configured,trialDenied:record?.trialDenied===true,eligible:reenroll||!ctx.reason&&!record?.trialUsed&&record?.status!=='complete',reason:ctx.reason||(record?.trialUsed||record?.status==='complete'?'checkout-already-completed':null),recovery:recoveryState(ctx.grant,record),embeddedAvailable:config.embeddedEnabled===true,interval:config.currentInterval||'month',availableIntervals:config.availableIntervals||['month'],plans:plansFor(config).filter(p=>!config.currentInterval||p.interval===undefined||p.interval===config.currentInterval||false).map(p=>({...p,quizLimit:catalog[p.id].funnels,advancedBranding:catalog[p.id].whiteLabel})),checkout:record?{plan:record.attempt.plan,status:record.status}:null,entitlementSync:config.syncEnabled===true};
}
export async function createCheckout(db,uid,input,{config=billingConfig(),stripe,now=Date.now(),identity}={}){
  if(input?.purpose==='reenroll')return createReenrollment(db,uid,input,{config,stripe,now});
  if(!input||Object.keys(input).some(key=>!['plan','ui'].includes(key))||!Object.hasOwn(config.prices,input.plan)||input.ui!==undefined&&!['hosted','embedded'].includes(input.ui))throw new HttpError(400,'invalid-billing-plan');
  if(input.ui==='embedded'&&!config.embeddedEnabled)throw new HttpError(503,'embedded-checkout-not-configured');
  // Check membership before making external requests.
  let {ctx,record}=await db.runTransaction(async tx=>{const ctx=await context(tx,uid);eligible(ctx);
    const record=await tx.get(ctx.path);
    if(record?.trialUsed||record?.status==='complete')throw new HttpError(409,'checkout-already-completed');
    return {ctx,record};});
  if(!config.configured||!stripe)throw new HttpError(503,'test-checkout-not-configured');
  const account=await stripe.accounts.retrieve();if(account.id!==config.accountId)throw new HttpError(503,'billing-account-mismatch');
  const price=await stripe.prices.retrieve(config.prices[input.plan],{expand:['product']});validatePrice(price,input.plan,config.prices[input.plan],config);
  if(record?.sessionId){
    if(record.attempt.plan===input.plan&&record.attempt.priceId!==config.prices[input.plan])throw new HttpError(409,'billing-record-requires-review');
    const previous=sessionFor(await stripe.checkout.sessions.retrieve(record.sessionId),ctx,record.attempt,record.customerId);
    await remember(db,uid,record.attempt,record.customerId,previous);record={...record,status:previous.status};
    if(previous.status==='complete')throw new HttpError(409,'checkout-already-completed');
    if(previous.status==='open'){
      if(record.attempt.plan!==input.plan)throw new HttpError(409,'checkout-already-open');
      const subscriptions=await stripe.subscriptions.list({customer:record.customerId,status:'all',limit:100});
      if(subscriptions.has_more||subscriptions.data.length)throw new HttpError(409,'subscription-already-exists');
      if(input.ui==='hosted'&&['embedded','embedded_page'].includes(previous.ui_mode)){
        // Expire the sole open session before reserving a hosted alternative.
        // If it completed concurrently, Stripe refuses expiry and no new trial starts.
        try{await stripe.checkout.sessions.expire(previous.id,{}, {idempotencyKey:'tpx-test-fallback-'+record.attempt.id});}
        catch{const fresh=sessionFor(await stripe.checkout.sessions.retrieve(previous.id),ctx,record.attempt,record.customerId);if(fresh.status==='complete'){await remember(db,uid,record.attempt,record.customerId,fresh);throw new HttpError(409,'checkout-already-completed');}if(fresh.status!=='expired')throw new HttpError(409,'checkout-fallback-pending');}
        const expired=sessionFor(await stripe.checkout.sessions.retrieve(previous.id),ctx,record.attempt,record.customerId);
        if(expired.status!=='expired')throw new HttpError(409,'checkout-fallback-pending');
        await remember(db,uid,record.attempt,record.customerId,expired);
        return createCheckout(db,uid,input,{config,stripe,now});
      }
      return checkoutResult(previous,config,true);
    }
    if(previous.status!=='expired')throw new HttpError(409,'billing-record-requires-review');
  }
  await indexHistoricalTrials(db);
  const reserved=await db.runTransaction(async tx=>{
    const currentCtx=await context(tx,uid);eligible(currentCtx);const current=await tx.get(currentCtx.path);
    if(current?.trialUsed||current?.status==='complete')throw new HttpError(409,'checkout-already-completed');
    if(current&&current.status!=='expired'){
      if(current.attempt.plan!==input.plan)throw new HttpError(409,'checkout-already-open');
      // Stripe may prune idempotency keys after 24h. An ambiguous older attempt needs review.
      if(!current.sessionId&&now-current.attempt.startedAt>20*3600000)throw new HttpError(409,'billing-record-requires-review');
      return {ctx:currentCtx,record:current};
    }
  const next={customerId:current?.customerId||null,attempt:{id:randomUUID(),plan:input.plan,priceId:config.prices[input.plan],startedAt:now,ui:input.ui||'hosted'},status:'preparing',sessionId:null,trialUsed:false};
    const claim=await trialClaim(tx,currentCtx,next,{identity});if(!claim.eligible)throw new HttpError(409,'trial-already-used');
    next.attempt.trialClaims=claim.hashes;next.attempt.trialPolicyVersion=1;claim.writes();
    tx.set(currentCtx.path,next);return {ctx:currentCtx,record:next};
  });
  ctx=reserved.ctx;record=reserved.record;
  if(record.attempt.priceId!==config.prices[input.plan])throw new HttpError(409,'billing-record-requires-review');
  const attempt=record.attempt;
  let customerId=record.customerId;
  if(!customerId){
    const customer=await stripe.customers.create({metadata:{tpx_app:app,tpx_workspace:ctx.workspaceId}}, {idempotencyKey:'tpx-test-customer-'+attempt.id});
    if(customer.livemode!==false||customer.deleted)throw new HttpError(503,'billing-mode-mismatch');
    customerId=customer.id;
    await db.runTransaction(async tx=>{const latest=await context(tx,uid);eligible(latest);const current=await tx.get(latest.path);if(current?.attempt.id!==attempt.id||(current.customerId&&current.customerId!==customerId))throw new HttpError(409,'checkout-state-conflict');tx.set(latest.path,{...current,customerId});});
  }
  const customer=await stripe.customers.retrieve(customerId);
  if(customer.deleted||customer.livemode!==false||customer.metadata?.tpx_app!==app||customer.metadata?.tpx_workspace!==ctx.workspaceId)throw new HttpError(409,'billing-record-requires-review');
  const subscriptions=await stripe.subscriptions.list({customer:customerId,status:'all',limit:100});
  // Any previous subscription requires the separate lifecycle workflow, including canceled trials.
  if(subscriptions.has_more||subscriptions.data.length)throw new HttpError(409,'subscription-already-exists');
  const sessions=await stripe.checkout.sessions.list({customer:customerId,limit:100});
  if(sessions.has_more)throw new HttpError(409,'billing-record-requires-review');
  const completed=sessions.data.find(s=>s.status==='complete');
  if(completed){
    if(completed.metadata?.tpx_attempt===attempt.id){sessionFor(completed,ctx,attempt,customerId);await remember(db,uid,attempt,customerId,completed);}
    throw new HttpError(409,'checkout-already-completed');
  }
  const open=sessions.data.filter(s=>s.status==='open');
  if(open.length>1||open.some(s=>s.metadata?.tpx_attempt!==attempt.id))throw new HttpError(409,'checkout-already-open');
  let session=open[0];
  if(!session){
    const suffix=createHash('sha256').update(attempt.id).digest('hex').slice(0,8).replace(/[0-9]/g,d=>String.fromCharCode(103+Number(d)));
    session=await stripe.checkout.sessions.create({mode:'subscription',customer:customerId,client_reference_id:ctx.user.uid,line_items:[{price:attempt.priceId,quantity:1}],subscription_data:{trial_period_days:7,trial_settings:{end_behavior:{missing_payment_method:'cancel'}},billing_mode:{type:'flexible'},metadata:metadata(ctx,attempt)},metadata:metadata(ctx,attempt),...(attempt.ui==='embedded'?{ui_mode:'embedded_page',branding_settings:{background_color:'#0b152b',button_color:'#d4af5a',display_name:'Callista Digital'},return_url:billingOrigin+'/auth/account/?checkout=return',redirect_on_completion:'if_required'}:{success_url:billingOrigin+'/auth/account/?checkout=success',cancel_url:billingOrigin+'/auth/account/?checkout=cancelled'}),...(attempt.ui?{payment_method_collection:'always'}:{}),integration_identifier:'travelprox_phase1_'+suffix},{idempotencyKey:'tpx-test-checkout-'+attempt.id});
  }
  sessionFor(session,ctx,attempt,customerId);const result=checkoutResult(session,config,!!open.length);await remember(db,uid,attempt,customerId,session);
  if(input.ui==='hosted'&&result.ui==='embedded')return createCheckout(db,uid,input,{config,stripe,now});
  return result;
}
