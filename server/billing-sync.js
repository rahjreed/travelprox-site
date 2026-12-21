import {planForPrice,termsFor,plansFor} from './offer-runtime.js';
import {ensureTrialKey,trialClaim,paymentFingerprint} from './billing-trials.js';
import {renewalGraceEvidence,withRenewalGrace} from './billing-grace.js';
import {randomUUID} from 'node:crypto';
import {HttpError} from './http.js';
import {requireWorkspace} from './accounts.js';
import {sessionFor,validatePrice} from './billing.js';
import {catalog} from './accounts.js';
import {stopIncludedBlogRenewal} from './blog-billing.js';

export const webhookEvents=['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','customer.subscription.paused','customer.subscription.resumed','invoice.paid','invoice.payment_failed','charge.dispute.created','charge.dispute.updated','radar.early_fraud_warning.created'];
const objectId=value=>typeof value==='string'?value:value?.id;
export const managed=(grant,record)=>!!record&&grant?.source==='subscription'&&grant.billingMode==='test'&&(grant.stripeSubscriptionId===record.subscriptionId||!record.subscriptionId&&record.attempt?.purpose==='reenroll'&&grant.stripeSubscriptionId===record.previousSubscriptionId)&&grant.plan===(record.currentPlan||record.attempt.plan);
const protectedGrant=(grant,record)=>!(grant?.source==='none'&&grant.status==='pending')&&!managed(grant,record);
const receiptPath=id=>'stripeTestEvents/'+id;
export async function lookup(tx,uid){
  const user=await tx.get('users/'+uid);if(!user)throw new HttpError(404,'account-not-provisioned');
  const {grant}=await requireWorkspace(tx,uid,user.personalWorkspaceId),path='workspaces/'+user.personalWorkspaceId;
  return {user,grant,workspaceId:user.personalWorkspaceId,path,record:await tx.get(path+'/billing/test')};
}
function requireSync(config,stripe){if(!config?.syncEnabled||!stripe)throw new HttpError(503,'test-billing-sync-not-configured');}
export function assertSubscription(subscription,session,ctx,config){
  const {record}=ctx;
  if(subscription.livemode!==false||objectId(subscription.customer)!==record.customerId||objectId(session.subscription)!==subscription.id||record.subscriptionId&&record.subscriptionId!==subscription.id||['tpx_app','tpx_workspace','tpx_plan','tpx_attempt'].some(key=>subscription.metadata?.[key]!==session.metadata?.[key]))throw new HttpError(409,'subscription-binding-mismatch');
  const price=subscription.items?.data?.[0]?.price,plan=config.planChangesEnabled?planForPrice(config,price?.id):record.attempt.plan;
  if(!plan||subscription.items?.has_more||subscription.items?.data?.length!==1||subscription.items.data[0].quantity!==1||planForPrice(config,price?.id)!==plan||!config.planChangesEnabled&&record.attempt.priceId!==price.id)throw new HttpError(409,'subscription-plan-change-blocked');
  validatePrice(subscription.items.data[0].price,plan,price.id,config);
  return plan;
}
export function subscriptionAccess(subscription,session,now=Date.now()){
  const item=subscription.items.data[0],periodEnd=item.current_period_end||subscription.current_period_end;
  const invoice=subscription.latest_invoice,paid=invoice&&typeof invoice==='object'&&invoice.livemode===false&&invoice.status==='paid'&&invoice.currency==='usd'&&objectId(invoice.customer)===objectId(subscription.customer)&&objectId(invoice.parent?.subscription_details?.subscription||invoice.subscription)===subscription.id&&invoice.lines?.data?.some(line=>line.amount>=0&&objectId(line.pricing?.price_details?.price||line.price)===item.price.id);
  const trial=session.metadata?.tpx_purpose!=='reenroll'&&subscription.status==='trialing'&&Number.isSafeInteger(subscription.trial_start)&&subscription.trial_start*1000<=now+60000&&Number.isSafeInteger(subscription.trial_end)&&subscription.trial_end>subscription.trial_start&&subscription.trial_end-subscription.trial_start<=7*86400+60&&['paid','no_payment_required'].includes(session.payment_status);
  const periodLimit=trial?Math.min(periodEnd,subscription.trial_end):periodEnd,end=Number.isSafeInteger(subscription.cancel_at)&&subscription.cancel_at>0?Math.min(periodLimit,subscription.cancel_at):periodLimit;
  const active=!subscription.pause_collection&&(trial||subscription.status==='active'&&paid)&&Number.isSafeInteger(end)&&end*1000>now&&end*1000<=now+(item.price.recurring?.interval==='year'?370:40)*86400000;
  return {active,validUntil:active?new Date(end*1000).toISOString():null,trialEndsAt:Number.isSafeInteger(subscription.trial_end)?new Date(subscription.trial_end*1000).toISOString():null,subscriptionStatus:subscription.status};
}
async function synchronize(db,uid,{config,stripe,event,expectedSubscriptionId,expectedUpgrade,riskBlocked}={}){
  requireSync(config,stripe);const token=randomUUID(),now=Date.now();
  const ctx=await db.runTransaction(async tx=>{
    const ctx=await lookup(tx,uid),receipt=event?await tx.get(receiptPath(event.id)):null;
    if(receipt)return {...ctx,skip:'duplicate',blogRenewalWorkspaceId:receipt.blogRenewalWorkspaceId};
    if(!ctx.record||protectedGrant(ctx.grant,ctx.record))return {...ctx,skip:'protected'};
    if(ctx.record.syncLease?.expiresAt>now)throw new HttpError(409,'billing-sync-busy');
    const record={...ctx.record,...(riskBlocked?{riskBlocked:true}:{})};
    tx.set(ctx.path+'/billing/test',{...record,syncLease:{token,expiresAt:now+90000}});return {...ctx,record};
  });
  if(ctx.skip){
    if(ctx.blogRenewalWorkspaceId)await stopIncludedBlogRenewal(db,ctx.blogRenewalWorkspaceId,stripe);
    return {outcome:ctx.skip};
  }
  try{
    const account=await stripe.accounts.retrieve();if(account.id!==config.accountId)throw new HttpError(503,'billing-account-mismatch');
    const {record}=ctx;
    let session;
    if(record.sessionId)session=await stripe.checkout.sessions.retrieve(record.sessionId);
    else{
      const sessions=await stripe.checkout.sessions.list({customer:record.customerId,limit:100});
      const matches=sessions.data.filter(s=>s.metadata?.tpx_attempt===record.attempt.id&&s.status==='complete');
      if(sessions.has_more||matches.length!==1)throw new HttpError(409,'completed-checkout-required');session=matches[0];
    }
    sessionFor(session,ctx,record.attempt,record.customerId);
    if(session.status!=='complete'||!/^sub_[A-Za-z0-9]+$/.test(objectId(session.subscription)||''))throw new HttpError(409,'completed-checkout-required');
    if(expectedSubscriptionId&&objectId(session.subscription)!==expectedSubscriptionId)throw new HttpError(409,'subscription-binding-mismatch');
    const customer=await stripe.customers.retrieve(record.customerId);
    if(customer.deleted||customer.livemode!==false||customer.metadata?.tpx_app!=='travel-pro-x'||customer.metadata?.tpx_workspace!==ctx.workspaceId)throw new HttpError(409,'subscription-binding-mismatch');
    // Fetch after acquiring the workspace lease. Event payloads and creation times never set access.
    const subscription=await stripe.subscriptions.retrieve(objectId(session.subscription),{expand:['items.data.price.product']});
    if(['active','past_due','unpaid'].includes(subscription.status)&&typeof subscription.latest_invoice==='string')subscription.latest_invoice=await stripe.invoices.retrieve(subscription.latest_invoice);
    let access,blocked=false,plan=record.currentPlan||record.attempt.plan;
    try{plan=assertSubscription(subscription,session,ctx,config);access=subscriptionAccess(subscription,record.attempt.purpose==='reenroll'?{...session,metadata:{...session.metadata,tpx_purpose:'reenroll'}}:session);}
    catch(error){if(!['subscription-plan-change-blocked','billing-price-misconfigured'].includes(error.message))throw error;blocked=true;access={active:false,validUntil:null,trialEndsAt:null,subscriptionStatus:subscription.status};}
    const trialEnrollment=record.attempt.purpose!=='reenroll';
    if(trialEnrollment)await ensureTrialKey(db);
    const fingerprint=trialEnrollment?await paymentFingerprint(stripe,subscription,record.customerId):null;
    const graceEvidence=!blocked?await renewalGraceEvidence(stripe,subscription,record,now):null;
    const result=await db.runTransaction(async tx=>{
      const latest=await lookup(tx,uid),receipt=event?await tx.get(receiptPath(event.id)):null;
      if(latest.record?.syncLease?.token!==token||latest.record.syncLease.expiresAt<=Date.now())throw new HttpError(409,'billing-sync-conflict');
      if(latest.record.attempt.id!==record.attempt.id||latest.record.customerId!==record.customerId||latest.record.sessionId&&latest.record.sessionId!==session.id)throw new HttpError(409,'subscription-binding-mismatch');
      if(receipt){tx.set(latest.path+'/billing/test',{...latest.record,syncLease:null});return {outcome:'duplicate',blogRenewalWorkspaceId:receipt.blogRenewalWorkspaceId};}
      const gracePath=graceEvidence?latest.path+'/renewalGrace/'+graceEvidence.invoiceId:null;
      const savedGrace=gracePath?await tx.get(gracePath):null;
      const paymentGrace=graceEvidence?{...graceEvidence,startsAt:Math.min(savedGrace?.startsAt??Infinity,graceEvidence.startsAt),endsAt:Math.min(savedGrace?.endsAt??Infinity,graceEvidence.endsAt)}:null;
      access=withRenewalGrace(access,subscription,paymentGrace,now);
      const trial=trialEnrollment?await trialClaim(tx,latest,latest.record,{consume:true,fingerprint}):null;
      const trialDenied=subscription.status==='trialing'&&trial&&!trial.eligible;
      if(trialDenied)access={...access,active:false,validUntil:null};
      const protectedNow=protectedGrant(latest.grant,latest.record),owned=managed(latest.grant,latest.record),at=new Date().toISOString();
      // Keep verified billing lineage even when the first trial never activates.
      // An inactive subscription grant enables the existing paid re-enrollment
      // workflow after cancellation; it never grants trial or member access.
      const canceledEnrollment=latest.grant?.source==='none'&&latest.grant.status==='pending'&&['canceled','incomplete_expired'].includes(subscription.status);
      // A pending upgrade must never grant the higher limits before payment. Keep only the
      // already-paid access window while Stripe still reports an active pending update.
      const item=subscription.items?.data?.[0],periodEnd=item?.current_period_end||subscription.current_period_end;
      const native=latest.record.nativeOperation;
      const trialChanged=native?.trialEnd*1000>now&&native.targetPrice===item?.price?.id&&(subscription.trial_end!==native.trialEnd||subscription.status!=='trialing');
      const hold=owned&&!blocked&&!access.active&&subscription.status==='active'&&!!subscription.pending_update&&latest.grant.status==='active'&&Date.parse(latest.grant.validUntil)>Date.now();
      let outcome=protectedNow?'protected':trialDenied?'trial-ineligible':blocked||trialChanged?'plan-review-required':hold?'payment-pending':access.active?'active':'inactive';
      if(!protectedNow)trial?.writes();
      if(!protectedNow&&!hold&&!trialChanged&&(access.active||owned||trialDenied||canceledEnrollment)){
        const grant={status:access.active?'active':'inactive',source:'subscription',plan:access.active?plan:latest.grant.plan||record.attempt.plan,lifetime:false,billingMode:'test',stripeCustomerId:record.customerId,stripeSubscriptionId:subscription.id,subscriptionStatus:access.subscriptionStatus,trialEndsAt:access.trialEndsAt,validUntil:access.active?access.validUntil:latest.grant.status==='inactive'?latest.grant.validUntil:at};
        if(Object.entries(grant).some(([key,value])=>latest.grant[key]!==value)){
          const revision=(latest.grant.revision||0)+1;
          tx.set(latest.path+'/entitlements/current',{...grant,revision,schemaVersion:1,updatedAt:at});
          tx.set('billingAudit/'+randomUUID(),{workspaceId:ctx.workspaceId,subscriptionId:subscription.id,eventId:event?.id||null,operation:access.active?'activate':'deactivate',revision,mode:'test',at});
        }
      }
      const upgrade=config.nativeEnabled&&owned&&!protectedNow&&!hold&&!trialChanged&&access.active&&catalog[plan].monthlyCents>catalog[latest.grant.plan].monthlyCents?{id:randomUUID(),from:latest.grant.plan,to:plan,at}:latest.record.upgradeReceipt||null;
      if(gracePath)tx.set(gracePath,paymentGrace);
      tx.set(latest.path+'/billing/test',{...latest.record,trialDenied:trialEnrollment&&!access.active&&(!!trialDenied||latest.record.trialDenied===true),paymentGrace,upgradeReceipt:upgrade,syncLease:null,sessionId:session.id,status:'complete',trialUsed:true,subscriptionId:subscription.id,subscriptionStatus:access.subscriptionStatus,currentPlan:!protectedNow&&!hold&&!trialChanged&&access.active?plan:latest.record.currentPlan||record.attempt.plan,paymentPending:hold||!!subscription.pending_update,currentPriceId:!protectedNow&&!hold&&!trialChanged&&access.active?item.price.id:latest.record.currentPriceId||record.attempt.priceId,currentPeriodEnd:Number.isSafeInteger(periodEnd)?new Date(periodEnd*1000).toISOString():null,cancelAtPeriodEnd:subscription.cancel_at_period_end===true,cancelAt:Number.isSafeInteger(subscription.cancel_at)?new Date(subscription.cancel_at*1000).toISOString():null,scheduleId:objectId(subscription.schedule)||null,lastSyncedAt:at,activatedAt:latest.record.activatedAt||(!protectedNow&&access.active?at:null)});
      const blogRenewalWorkspaceId=outcome==='active'&&plan==='first_arcade'?ctx.workspaceId:null;
      // Keep enough context to retry the separate Blog renewal update after a committed grant.
      if(event)tx.set(receiptPath(event.id),{type:event.type,subscriptionId:subscription.id,outcome,at,...(blogRenewalWorkspaceId?{blogRenewalWorkspaceId}:{})});
      if(!expectedUpgrade||!owned||protectedNow||subscription.id!==expectedUpgrade.subscriptionId)return {outcome,blogRenewalWorkspaceId};
      const targetPrice=expectedUpgrade.targetPrice;
      const paymentPending=subscription.pending_update?.subscription_items?.some(p=>p.id===expectedUpgrade.itemId&&objectId(p.price)===targetPrice);
      const invoice=subscription.latest_invoice;
      const payable=paymentPending&&invoice?.status==='open'&&invoice.livemode===false&&objectId(invoice.customer)===record.customerId&&objectId(invoice.parent?.subscription_details?.subscription||invoice.subscription)===subscription.id;
      const priceMatches=item?.id===expectedUpgrade.itemId&&item.price.id===targetPrice;
      const trialMatches=!expectedUpgrade.trialEnd||subscription.trial_end===expectedUpgrade.trialEnd
        &&(expectedUpgrade.trialEnd*1000<=now||subscription.status==='trialing');
      const confirmed=priceMatches&&trialMatches&&outcome==='active'&&!subscription.pending_update;
      const status=confirmed?'confirmed':paymentPending?'pending-payment':priceMatches&&trialMatches&&subscription.status==='active'&&!blocked?'processing':'failed';
      return {outcome,blogRenewalWorkspaceId,upgrade:{status,paymentUrl:payable?invoice.hosted_invoice_url:null}};
    });
    const {blogRenewalWorkspaceId,...response}=result;
    if(blogRenewalWorkspaceId)await stopIncludedBlogRenewal(db,blogRenewalWorkspaceId,stripe);
    if(result.outcome==='trial-ineligible'&&subscription.status==='trialing')await stripe.subscriptions.cancel(subscription.id,{invoice_now:false,prorate:false},{idempotencyKey:'tpx-test-duplicate-trial-'+record.attempt.id});
    return response;
  }catch(error){
    if(error.statusCode===403)throw new HttpError(503,'stripe-read-permission-required');
    throw error;
  }finally{
    // Also release on Stripe errors so a legitimate retry can recover immediately.
    await db.runTransaction(async tx=>{const record=await tx.get(ctx.path+'/billing/test');if(record?.syncLease?.token===token)tx.set(ctx.path+'/billing/test',{...record,syncLease:null});});
  }
}
export async function reconcileMembership(db,uid,options){return synchronize(db,uid,options);}
export async function processStripeEvent(db,event,{config,stripe}={}){
  requireSync(config,stripe);
  if(event.livemode!==false||event.account&&event.account!==config.accountId||!/^evt_[A-Za-z0-9]+$/.test(event.id||''))throw new HttpError(400,'invalid-test-stripe-event');
  if(!webhookEvents.includes(event.type))return {outcome:'ignored'};
  const duplicate=await db.runTransaction(tx=>tx.get(receiptPath(event.id)));
  if(duplicate){
    if(duplicate.blogRenewalWorkspaceId)await stopIncludedBlogRenewal(db,duplicate.blogRenewalWorkspaceId,stripe);
    return {outcome:'duplicate'};
  }
  const object=event.data?.object;
  if(event.type.startsWith('charge.dispute.')||event.type==='radar.early_fraud_warning.created'){
    const charge=await stripe.charges.retrieve(objectId(object?.charge));
    if(charge.livemode!==false||!objectId(charge.payment_intent))return {outcome:'ignored'};
    const payments=await stripe.invoicePayments.list({payment:{type:'payment_intent',payment_intent:objectId(charge.payment_intent)},limit:100});
    if(payments.has_more||payments.data.length!==1)return {outcome:'ignored'};
    const invoice=await stripe.invoices.retrieve(objectId(payments.data[0].invoice));
    const subscriptionId=objectId(invoice.parent?.subscription_details?.subscription||invoice.subscription);
    if(invoice.livemode!==false||objectId(invoice.customer)!==objectId(charge.customer)||!subscriptionId)return {outcome:'ignored'};
    const sub=await stripe.subscriptions.retrieve(subscriptionId),workspaceId=sub.metadata?.tpx_workspace;
    if(sub.livemode!==false||sub.metadata?.tpx_app!=='travel-pro-x'||objectId(sub.customer)!==objectId(charge.customer)||!/^individual-[a-f0-9]{64}$/.test(workspaceId||''))return {outcome:'ignored'};
    const workspace=await db.runTransaction(tx=>tx.get('workspaces/'+workspaceId));
    if(!workspace?.ownerUid)return {outcome:'ignored'};
    return synchronize(db,workspace.ownerUid,{config,stripe,event,expectedSubscriptionId:subscriptionId,riskBlocked:true});
  }
  const subscriptionId=event.type.startsWith('customer.subscription.')?object?.id:objectId(object?.subscription)||objectId(object?.parent?.subscription_details?.subscription);
  if(!/^sub_[A-Za-z0-9]+$/.test(subscriptionId||''))return {outcome:'ignored'};
  const candidate=await stripe.subscriptions.retrieve(subscriptionId),workspaceId=candidate.metadata?.tpx_workspace;
  if(candidate.livemode!==false||candidate.metadata?.tpx_app!=='travel-pro-x'||!/^individual-[a-f0-9]{64}$/.test(workspaceId||''))return {outcome:'ignored'};
  const workspace=await db.runTransaction(tx=>tx.get('workspaces/'+workspaceId));if(!workspace?.ownerUid)return {outcome:'ignored'};
  return synchronize(db,workspace.ownerUid,{config,stripe,event,expectedSubscriptionId:subscriptionId});
}
export async function claimActivation(db,uid){
  return db.runTransaction(async tx=>{
    const ctx=await lookup(tx,uid),record=ctx.record,grant=ctx.grant;
    if(!record?.activatedAt||record.welcomeShownAt||!managed(grant,record)||grant.status!=='active'||!Number.isFinite(Date.parse(grant.validUntil))||Date.parse(grant.validUntil)<=Date.now())return null;
    tx.set(ctx.path+'/billing/test',{...record,welcomeShownAt:new Date().toISOString()});
    return {plan:grant.plan,subscriptionStatus:grant.subscriptionStatus,trialEndsAt:grant.trialEndsAt,validUntil:grant.validUntil};
  });
}
