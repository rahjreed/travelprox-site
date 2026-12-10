import {randomUUID,createHash} from 'node:crypto';
import {HttpError} from './http.js';
import {catalog} from './accounts.js';
import {billingPlans,sessionFor,validatePrice} from './billing.js';
import {lookup,managed,assertSubscription,reconcileMembership} from './billing-sync.js';
import {retentionPath,validateRetentionCoupon,retentionWindow,ownedRetention,applyRetentionSchedule,retentionEligible} from './billing-retention.js';

const id=value=>typeof value==='string'?value:value?.id;
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
const hash=value=>createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const owner=(db,uid)=>db.runTransaction(tx=>lookup(tx,uid));
const quotePath=(ctx,quoteId)=>ctx.path+'/billingQuotes/'+quoteId;
const inFlight=operation=>['executing','submitted'].includes(operation?.status);
const validQuoteId=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value);
function eligible(ctx,config,stripe){
  if(!managed(ctx.grant,ctx.record))throw new HttpError(409,'native-membership-protected');
  if(!config?.nativeEnabled||!stripe)throw new HttpError(503,'native-billing-not-configured');
}
function subscriptionTerms(sub){
  const item=sub.items.data[0];
  return {subscription:sub.id,customer:id(sub.customer),status:sub.status,item:item.id,price:item.price.id,quantity:item.quantity,start:item.current_period_start||sub.current_period_start||null,end:item.current_period_end||sub.current_period_end,trialEnd:sub.trial_end||null,cancel:sub.cancel_at_period_end===true,cancelAt:sub.cancel_at||null,schedule:id(sub.schedule)||null,pending:!!sub.pending_update,discounts:(sub.discounts||[]).map(id).sort(),taxEnabled:sub.automatic_tax?.enabled===true,taxRates:(sub.default_tax_rates||[]).map(id).sort(),collection:sub.collection_method||'charge_automatically',pause:sub.pause_collection?{behavior:sub.pause_collection.behavior,resumesAt:sub.pause_collection.resumes_at||null}:null};
}
export const financialFingerprint=sub=>hash(subscriptionTerms(sub));
// Compare financial lines as a multiset, not display descriptions, generated
// preview IDs, map key order or zero-value informational line timestamps.
export function financialTerms(money){
  return {amountDue:money.amountDue,total:money.total,currency:money.currency,prorationCharge:money.prorationCharge,prorationCredit:money.prorationCredit,lines:money.lines.filter(l=>l.amount!==0).map(l=>({amount:l.amount,price:l.price,quantity:l.quantity,proration:l.proration,start:l.start,end:l.end})).sort((a,b)=>JSON.stringify(canonical(a)).localeCompare(JSON.stringify(canonical(b))))};
}
function changedQuote(check,previous,current){
  const fields=previous&&current?Object.keys({...previous,...current}).filter(k=>hash(previous[k]??null)!==hash(current[k]??null)):[];
  // Field names only: never invoice/customer IDs, descriptions, tokens or values.
  console.warn('TPX native quote rejected',{check,fields});
  throw new HttpError(409,'billing-quote-changed');
}
export async function verifiedSubscription(db,uid,config,stripe){
  const ctx=await owner(db,uid);eligible(ctx,config,stripe);
  const account=await stripe.accounts.retrieve();if(account.id!==config.accountId)throw new HttpError(503,'billing-account-mismatch');
  const session=await stripe.checkout.sessions.retrieve(ctx.record.sessionId);sessionFor(session,ctx,ctx.record.attempt,ctx.record.customerId);
  if(session.status!=='complete'||id(session.subscription)!==ctx.record.subscriptionId)throw new HttpError(409,'subscription-binding-mismatch');
  const customer=await stripe.customers.retrieve(ctx.record.customerId);
  if(customer.deleted||customer.livemode!==false||customer.metadata?.tpx_workspace!==ctx.workspaceId||customer.metadata?.tpx_app!=='travel-pro-x')throw new HttpError(409,'subscription-binding-mismatch');
  const sub=await stripe.subscriptions.retrieve(ctx.record.subscriptionId,{expand:['items.data.price.product','discounts.source.coupon']});
  const plan=assertSubscription(sub,session,ctx,config);return {ctx,sub,plan,customer};
}
export function invoiceLink(value){
  try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&['invoice.stripe.com','pay.stripe.com','billing.stripe.com'].includes(url.hostname)?url.href:null;}catch{return null;}
}
function invoiceMoney(invoice){
  if(!invoice)return {amountDue:0,total:0,currency:'usd',prorationCharge:0,prorationCredit:0,lines:[]};
  if(invoice.livemode!==false||invoice.currency!=='usd'||!Number.isSafeInteger(invoice.amount_due)||!Number.isSafeInteger(invoice.total)||invoice.lines?.has_more)throw new HttpError(409,'invoice-preview-requires-portal');
  const lines=(invoice.lines?.data||[]).map(l=>({amount:l.amount,quantity:l.quantity??1,description:(l.description||'Membership billing').slice(0,250),start:l.period?.start||0,end:l.period?.end||0,price:id(l.pricing?.price_details?.price||l.price)||null,proration:l.parent?.subscription_item_details?.proration===true||l.proration===true}));
  if(lines.some(l=>!Number.isSafeInteger(l.amount)))throw new HttpError(409,'invoice-preview-requires-portal');
  return {amountDue:invoice.amount_due,total:invoice.total,currency:invoice.currency,prorationCharge:lines.filter(l=>l.proration&&l.amount>0).reduce((n,l)=>n+l.amount,0),prorationCredit:-lines.filter(l=>l.proration&&l.amount<0).reduce((n,l)=>n+l.amount,0),lines};
}
async function previewMoney(stripe,quote){
  const trialUpgrade=quote.kind==='upgrade'&&!!quote.trialEnd;
  const prorate=quote.kind==='upgrade'&&!trialUpgrade;
  const details=quote.kind==='cancel'?{cancel_at_period_end:true,proration_behavior:'none'}:{
    items:[{id:quote.itemId,price:quote.targetPrice,quantity:1}],
    proration_behavior:prorate?'always_invoice':'none',
    ...(prorate?{proration_date:quote.prorationDate}:{})
  };
  let request={customer:quote.customerId,subscription:quote.subscriptionId,subscription_details:details,...(trialUpgrade?{preview_mode:'recurring'}:{})};
  if(quote.kind==='cancel'&&quote.originalScheduleId){
    // Stripe rejects subscription cancellation previews while a schedule owns
    // cancellation. Preview its equivalent period-end stop without releasing
    // or changing the real schedule before the subscriber confirms.
    const schedule=await stripe.subscriptionSchedules.retrieve(quote.originalScheduleId);
    const start=schedule.current_phase?.start_date;
    if(schedule.livemode!==false||id(schedule.subscription)!==quote.subscriptionId||id(schedule.customer)!==quote.customerId||!Number.isSafeInteger(start)||start>=quote.effectiveAt)throw new HttpError(409,'subscription-binding-mismatch');
    request={customer:quote.customerId,schedule:quote.originalScheduleId,schedule_details:{end_behavior:'cancel',proration_behavior:'none',phases:[{start_date:start,end_date:quote.effectiveAt,items:[{price:quote.currentPrice,quantity:1}],proration_behavior:'none',...(quote.trialEnd?{trial_end:quote.trialEnd}:{})}]}};
  }
  try{
    const invoice=await stripe.invoices.createPreview(request);
    if(id(invoice.customer)!==quote.customerId)throw new HttpError(409,'invoice-binding-mismatch');
    const money=invoiceMoney(invoice);
    if(trialUpgrade&&!money.lines.some(line=>line.price===quote.targetPrice&&line.start===quote.trialEnd&&line.amount>0))throw new HttpError(409,'invoice-preview-requires-portal');
    return money;
  }catch(error){if(quote.kind==='cancel'&&error.code==='invoice_upcoming_none')return invoiceMoney(null);throw error;}
}
export function publicQuote(q){
  if(q.kind==='retention')return {id:q.id,kind:q.kind,current:billingPlans[q.currentPlan],proposed:billingPlans[q.currentPlan],retention:{percentOff:50,cycles:3,discountedCents:billingPlans[q.currentPlan].monthlyCents/2,startsAt:new Date(q.retention.startsAt*1000).toISOString(),endsAt:new Date(q.retention.endsAt*1000).toISOString()},effectiveAt:new Date(q.retention.startsAt*1000).toISOString(),expiresAt:new Date(q.expiresAt).toISOString(),trialEndsAt:q.trialEnd?new Date(q.trialEnd*1000).toISOString():null};
  return {id:q.id,kind:q.kind,current:billingPlans[q.currentPlan],proposed:q.targetPlan?billingPlans[q.targetPlan]:null,effectiveAt:new Date(q.effectiveAt*1000).toISOString(),expiresAt:new Date(q.expiresAt).toISOString(),trialEndsAt:q.trialEnd?new Date(q.trialEnd*1000).toISOString():null,dueNow:q.kind==='upgrade'&&!q.trialEnd?q.money.amountDue:0,nextInvoiceAmount:q.kind==='cancel'?null:q.kind==='upgrade'&&!q.trialEnd?null:q.money.amountDue,...q.money,features:{current:catalog[q.currentPlan],proposed:q.targetPlan?catalog[q.targetPlan]:null},retentionOffer:q.retention&&q.targetPlan?{discountedMonthlyCents:billingPlans[q.targetPlan].monthlyCents/2,startsAt:new Date(q.retention.startsAt*1000).toISOString(),endsAt:new Date(q.retention.endsAt*1000).toISOString()}:null,replacesScheduledChange:!!q.originalScheduleId};
}
export async function previewNativeChange(db,uid,input,{config,stripe,now=Date.now()}={}){
  if(!input||Object.keys(input).some(k=>!['action','plan','kind'].includes(k))||input.action!=='native-preview'||!['change','cancel','retention'].includes(input.kind)||input.kind==='change'&&!Object.hasOwn(billingPlans,input.plan)||input.kind!=='change'&&input.plan!==undefined)throw new HttpError(400,'invalid-native-change');
  const {ctx,sub,plan}=await verifiedSubscription(db,uid,config,stripe);
  if(ctx.record.paymentSetup?.status==='applying'||inFlight(ctx.record.nativeOperation))throw new HttpError(409,'billing-operation-pending');
  if(!['trialing','active',...(input.kind==='cancel'?['past_due']:[])].includes(sub.status)||sub.pause_collection||sub.pending_update||sub.cancel_at_period_end||sub.cancel_at)throw new HttpError(409,'subscription-change-requires-portal');
  const ledger=await db.runTransaction(tx=>tx.get(retentionPath(uid)));
  const retention=ownedRetention(ledger,sub,Math.floor(now/1000));
  if(sub.discounts?.length&&!retention||sub.default_tax_rates?.length||sub.automatic_tax?.enabled||sub.collection_method&&sub.collection_method!=='charge_automatically')throw new HttpError(409,'subscription-change-requires-portal');
  if(input.kind==='retention'){
    if(ledger)throw new HttpError(409,'retention-already-redeemed');
    if(sub.schedule||sub.discounts?.length)throw new HttpError(409,'retention-unavailable');
    if(!await retentionEligible(stripe,config,{customerId:ctx.record.customerId,subscriptionId:sub.id,status:sub.status},now))throw new HttpError(409,'retention-not-eligible');
    await validateRetentionCoupon(stripe);
  }
  const target=input.kind==='cancel'?null:input.kind==='retention'?plan:input.plan;if(input.kind==='change'&&target===plan)throw new HttpError(400,'membership-already-selected');
  if(target){const price=await stripe.prices.retrieve(config.prices[target],{expand:['product']});validatePrice(price,target,config.prices[target]);}
  const item=sub.items.data[0],kind=input.kind==='retention'?'retention':!target?'cancel':catalog[target].monthlyCents>catalog[plan].monthlyCents?'upgrade':'downgrade',periodEnd=item.current_period_end||sub.current_period_end;
  const q={id:randomUUID(),kind,currentPlan:plan,targetPlan:target,targetPrice:target?config.prices[target]:null,currentPrice:item.price.id,itemId:item.id,customerId:ctx.record.customerId,subscriptionId:sub.id,originalScheduleId:id(sub.schedule)||null,trialEnd:sub.status==='trialing'?sub.trial_end:null,effectiveAt:kind==='upgrade'?Math.floor(now/1000):periodEnd,prorationDate:Math.floor(now/1000),expiresAt:now+300000,createdAt:now,fingerprint:financialFingerprint(sub),status:'quoted',mutationVersion:2};
  if(sub.status==='trialing'&&(!Number.isSafeInteger(q.trialEnd)||q.trialEnd*1000<=now))throw new HttpError(409,'subscription-change-requires-portal');
  if(!item.id||!Number.isSafeInteger(q.effectiveAt)||q.effectiveAt*1000<now-1000)throw new HttpError(409,'subscription-change-requires-portal');
  if(q.originalScheduleId){const schedule=await stripe.subscriptionSchedules.retrieve(q.originalScheduleId);if(schedule.livemode!==false||id(schedule.subscription)!==sub.id||id(schedule.customer)!==q.customerId)throw new HttpError(409,'subscription-binding-mismatch');}
  q.retention=kind==='retention'?{...retentionWindow(sub),activeDiscountId:null}:retention;
  try{if(kind!=='retention')q.money=await previewMoney(stripe,q);}catch(error){if(error.statusCode===403)throw new HttpError(503,'native-billing-permission-required');throw error;}
  q.validationVersion=1;q.subscriptionTerms=subscriptionTerms(sub);
  await db.runTransaction(async tx=>{const current=await lookup(tx,uid);eligible(current,config,stripe);if(current.record.paymentSetup?.status==='applying'||inFlight(current.record.nativeOperation))throw new HttpError(409,'billing-operation-pending');tx.set(quotePath(current,q.id),q);});
  return {quote:publicQuote(q)};
}
async function applyChange(stripe,q){
  const key=suffix=>({idempotencyKey:'tpx-test-native-'+q.id+'-'+suffix});
  if(q.originalScheduleId)await stripe.subscriptionSchedules.release(q.originalScheduleId,{},key('release'));
  if(q.kind==='retention')return applyRetentionSchedule(stripe,q,key);
  if(q.kind==='upgrade'){
    const items=[{id:q.itemId,price:q.targetPrice,quantity:1}];
    // A same-interval trial price swap needs no immediate payment. Omitting
    // trial_end leaves Stripe's original trial and billing anchor in place.
    // Older executing quotes must replay their original idempotent arguments.
    const params=q.trialEnd&&q.mutationVersion===2?{items,proration_behavior:'none'}:{
      items,proration_behavior:'always_invoice',proration_date:q.prorationDate,payment_behavior:'pending_if_incomplete',expand:['latest_invoice']
    };
    return stripe.subscriptions.update(q.subscriptionId,params,key('upgrade'));
  }
  if(q.kind==='cancel')return stripe.subscriptions.update(q.subscriptionId,{cancel_at_period_end:true,proration_behavior:'none'},key('cancel'));
  if(q.retention)return applyRetentionSchedule(stripe,q,key);
  const schedule=await stripe.subscriptionSchedules.create({from_subscription:q.subscriptionId},key('schedule-create'));
  if(schedule.livemode!==false||id(schedule.subscription)!==q.subscriptionId||id(schedule.customer)!==q.customerId||!Number.isSafeInteger(schedule.current_phase?.start_date))throw new HttpError(409,'subscription-binding-mismatch');
  return stripe.subscriptionSchedules.update(schedule.id,{end_behavior:'release',proration_behavior:'none',phases:[{start_date:schedule.current_phase.start_date,end_date:q.effectiveAt,items:[{price:q.currentPrice,quantity:1}],proration_behavior:'none',...(q.trialEnd?{trial_end:q.trialEnd}:{})},{start_date:q.effectiveAt,duration:{interval:'month',interval_count:1},items:[{price:q.targetPrice,quantity:1}],proration_behavior:'none'}]},key('schedule-update'));
}
async function verifyUpgrade(db,uid,q,{config,stripe}){
  const processing={...q.result,status:'processing',paymentUrl:null};
  let verification;
  try{
    ({upgrade:verification}=await reconcileMembership(db,uid,{config,stripe,expectedUpgrade:q}));
  }catch{
    return {operation:processing};
  }
  if(!verification)return {operation:processing};
  if(verification.status==='confirmed'&&q.retention){
    try{
      const schedule=await applyRetentionSchedule(stripe,q,suffix=>({idempotencyKey:'tpx-test-native-'+q.id+'-'+suffix}));
      await db.runTransaction(async tx=>{const ctx=await lookup(tx,uid),ledger=await tx.get(retentionPath(uid));eligible(ctx,config,stripe);tx.set(retentionPath(uid),{...ledger,...q.retention,scheduleId:schedule.id});});
    }catch{return {operation:processing};}
  }
  const result={...q.result,status:verification.status,paymentUrl:invoiceLink(verification.paymentUrl)};
  if(result.status==='confirmed'||result.status==='failed'){
    return db.runTransaction(async tx=>{
      const ctx=await lookup(tx,uid),quote=await tx.get(quotePath(ctx,q.id));
      if(['confirmed','failed'].includes(quote.result?.status))return {operation:quote.result};
      const completed={...quote,status:result.status==='confirmed'?'applied':'failed',result};
      tx.set(quotePath(ctx,q.id),completed);
      if(ctx.record.nativeOperation?.quoteId===q.id){
        tx.set(ctx.path+'/billing/test',{...ctx.record,nativeOperation:{...ctx.record.nativeOperation,status:completed.status,completedAt:Date.now()}});
      }
      return {operation:result};
    });
  }
  return {operation:result};
}
function recordedOperation(db,uid,q,options){
  return q.kind==='upgrade'&&!['confirmed','failed'].includes(q.result.status)?verifyUpgrade(db,uid,q,options):{operation:q.result};
}
export async function confirmNativeChange(db,uid,input,{config,stripe,now=Date.now()}={}){
  if(!input||Object.keys(input).some(k=>!['action','quoteId','confirmed'].includes(k))||input.action!=='native-confirm'||input.confirmed!==true||!validQuoteId(input.quoteId))throw new HttpError(400,'explicit-confirmation-required');
  let ctx=await owner(db,uid);eligible(ctx,config,stripe);
  let q=await db.runTransaction(tx=>tx.get(quotePath(ctx,input.quoteId)));if(!q)throw new HttpError(404,'billing-quote-not-found');
  if(q.customerId!==ctx.record.customerId||q.subscriptionId!==ctx.record.subscriptionId)throw new HttpError(409,'subscription-binding-mismatch');
  if(q.result)return recordedOperation(db,uid,q,{config,stripe});
  if(q.status==='quoted'){
    if(q.validationVersion!==1||q.kind==='upgrade'&&q.trialEnd&&q.mutationVersion!==2)changedQuote('quote-version');
    if(q.expiresAt<=now||q.kind==='upgrade'&&q.trialEnd&&q.trialEnd*1000<=now)throw new HttpError(409,'billing-quote-expired');
    const current=await verifiedSubscription(db,uid,config,stripe);ctx=current.ctx;
    const terms=subscriptionTerms(current.sub);
    if(financialFingerprint(current.sub)!==q.fingerprint)changedQuote('subscription',q.subscriptionTerms,terms);
    if(q.kind==='retention'){
      if(!await retentionEligible(stripe,config,{customerId:q.customerId,subscriptionId:q.subscriptionId,status:current.sub.status},now))throw new HttpError(409,'retention-not-eligible');
      await validateRetentionCoupon(stripe);
    }
    else {const before=financialTerms(q.money),after=financialTerms(await previewMoney(stripe,q));if(hash(before)!==hash(after))changedQuote('invoice-financial-terms',before,after);}
  }else if(now-q.startedAt>20*3600000)throw new HttpError(409,'billing-operation-requires-review');
  const token=randomUUID();
  const reserved=await db.runTransaction(async tx=>{
    const current=await lookup(tx,uid);eligible(current,config,stripe);const quote=await tx.get(quotePath(current,q.id)),redemption=await tx.get(retentionPath(uid));
    if(quote.result)return {completed:quote};
    if(q.kind==='retention'&&redemption&&redemption.quoteId!==q.id)throw new HttpError(409,'retention-already-redeemed');
    if(current.record.paymentSetup?.status==='applying')throw new HttpError(409,'billing-operation-pending');const running=current.record.nativeOperation;
    if(inFlight(running)&&running.quoteId!==q.id)throw new HttpError(409,'billing-operation-pending');
    if(running?.status==='executing'&&running.lease?.expiresAt>now)return {pending:true};
    if(quote.status==='quoted'&&current.record.nativeOperation?.quoteId!==ctx.record.nativeOperation?.quoteId)changedQuote('operation-reservation');
    const next={...quote,status:'executing',startedAt:quote.startedAt||now,lease:{token,expiresAt:now+90000}};
    tx.set(quotePath(current,q.id),next);tx.set(current.path+'/billing/test',{...current.record,nativeOperation:{quoteId:q.id,status:'executing',startedAt:next.startedAt,lease:next.lease,...(q.kind==='upgrade'?{targetPrice:q.targetPrice,trialEnd:q.trialEnd||null}:{})}});if(q.kind==='retention')tx.set(retentionPath(uid),{quoteId:q.id,status:'executing',subscriptionId:q.subscriptionId,...q.retention});return {quote:next};
  });
  if(reserved.completed)return recordedOperation(db,uid,reserved.completed,{config,stripe});
  if(reserved.pending)return {operation:{id:q.id,kind:q.kind,plan:q.targetPlan,status:'processing'}};
  q=reserved.quote;
  let completed;
  try{
    const latest=await owner(db,uid);eligible(latest,config,stripe);
    const changed=await applyChange(stripe,q);
    if(changed.livemode!==false||id(changed.customer)!==q.customerId||(['downgrade','retention'].includes(q.kind)?id(changed.subscription):changed.id)!==q.subscriptionId)throw new HttpError(409,'subscription-binding-mismatch');
    const status=q.kind==='upgrade'?'submitted':'applied';
    const result={id:q.id,kind:q.kind,plan:q.targetPlan,status:q.kind==='upgrade'?'processing':q.kind==='retention'?'retention-confirmed':q.kind==='cancel'?'cancellation-scheduled':'scheduled',effectiveAt:new Date(q.effectiveAt*1000).toISOString(),paymentUrl:null};
    completed={...q,status,result,lease:null};
    await db.runTransaction(async tx=>{
      const current=await lookup(tx,uid),quote=await tx.get(quotePath(current,q.id)),redemption=await tx.get(retentionPath(uid));
      if(quote.lease?.token!==token||current.record.nativeOperation?.quoteId!==q.id)throw new HttpError(409,'billing-operation-conflict');
      tx.set(quotePath(current,q.id),completed);
      tx.set(current.path+'/billing/test',{...current.record,nativeOperation:{...current.record.nativeOperation,status,lease:null}});
      if(changed.retentionScheduleId)tx.set(retentionPath(uid),{...redemption,quoteId:redemption?.quoteId||q.id,status:'redeemed',subscriptionId:q.subscriptionId,...q.retention,scheduleId:changed.retentionScheduleId});
    });
  }catch(error){
    // A definitive rejection of a single Stripe mutation can release the workspace.
    // Ambiguous failures and multi-step changes can only retry the original quote.
    const rejected=q.kind==='upgrade'&&!q.originalScheduleId&&[400,402,403,404].includes(error.statusCode)&&error.type!=='StripeIdempotencyError';
    const result={id:q.id,kind:q.kind,plan:q.targetPlan,status:'failed',paymentUrl:null,
      ...(error.statusCode===403?{failure:'native-billing-permission-required'}:{})};
    await db.runTransaction(async tx=>{
      const current=await tx.get(ctx.path+'/billing/test'),quote=await tx.get(quotePath(ctx,q.id));
      if(quote?.lease?.token!==token)return;
      const status=rejected?'failed':'executing';
      tx.set(quotePath(ctx,q.id),{...quote,status,lease:null,...(rejected?{result}:{})});
      if(current?.nativeOperation?.quoteId===q.id)tx.set(ctx.path+'/billing/test',{...current,nativeOperation:{...current.nativeOperation,status,lease:null}});
    });
    if(rejected)return {operation:result};
    if(error.statusCode===403)throw new HttpError(503,'native-billing-permission-required');
    throw error;
  }
  if(q.kind==='upgrade')return verifyUpgrade(db,uid,completed,{config,stripe});
  try{await reconcileMembership(db,uid,{config,stripe});}catch{/* A signed webhook or Account refresh will finish synchronization. */}
  return {operation:completed.result};
}
export async function nativeOperationStatus(db,uid,{config,stripe}={}){
  const ctx=await owner(db,uid);eligible(ctx,config,stripe);const active=ctx.record.nativeOperation;
  if(!active)return {operation:null};
  const quote=await db.runTransaction(tx=>tx.get(quotePath(ctx,active.quoteId)));
  if(quote&&(quote.customerId!==ctx.record.customerId||quote.subscriptionId!==ctx.record.subscriptionId))throw new HttpError(409,'subscription-binding-mismatch');
  if(quote?.result)return recordedOperation(db,uid,quote,{config,stripe});
  const executing=quote?.status==='executing',processing=executing&&quote.lease?.expiresAt>Date.now();
  return {operation:{id:active.quoteId,kind:quote?.kind,status:processing?'processing':executing?'retry-required':'unknown'},quote:executing&&!processing?publicQuote(quote):null};
}
export async function claimUpgrade(db,uid,{config,stripe}={}){
  return db.runTransaction(async tx=>{const ctx=await lookup(tx,uid);eligible(ctx,config,stripe);const receipt=ctx.record.upgradeReceipt;if(!receipt||receipt.id===ctx.record.upgradeCelebratedId||receipt.to!==ctx.grant.plan||ctx.grant.status!=='active'||!Number.isFinite(Date.parse(ctx.grant.validUntil))||Date.parse(ctx.grant.validUntil)<=Date.now())return {upgrade:null};tx.set(ctx.path+'/billing/test',{...ctx.record,upgradeCelebratedId:receipt.id});return {upgrade:{...receipt,label:billingPlans[receipt.to].label,previous:catalog[receipt.from],unlocked:catalog[receipt.to]}};});
}
function invoiceDTO(invoice,detail=false){
  return {id:invoice.id,number:invoice.number||'Invoice',status:invoice.status,currency:invoice.currency,total:invoice.total,paid:invoice.amount_paid,due:invoice.amount_due,createdAt:new Date(invoice.created*1000).toISOString(),pdf:invoiceLink(invoice.invoice_pdf),hosted:invoiceLink(invoice.hosted_invoice_url),...(detail?{subtotal:invoice.subtotal,lines:(invoice.lines?.data||[]).map(l=>({description:l.description||'Membership',amount:l.amount})),moreLines:invoice.lines?.has_more===true}:{})};
}
export async function nativeInvoices(db,uid,{invoiceId,after,config,stripe}={}){
  const {ctx}=await verifiedSubscription(db,uid,config,stripe);
  const retrieve=async value=>{if(typeof value!=='string'||!/^in_[A-Za-z0-9]+$/.test(value))throw new HttpError(404,'invoice-not-found');const invoice=await stripe.invoices.retrieve(value);if(invoice.livemode!==false||id(invoice.customer)!==ctx.record.customerId)throw new HttpError(404,'invoice-not-found');return invoice;};
  if(invoiceId){const invoice=await retrieve(invoiceId);if(invoice.lines?.has_more)invoice.lines=await stripe.invoices.listLineItems(invoice.id,{limit:100});return {invoice:invoiceDTO(invoice,true)};}
  if(after)await retrieve(after);
  const list=await stripe.invoices.list({customer:ctx.record.customerId,limit:10,...(after?{starting_after:after}:{})});
  if(list.data.some(i=>i.livemode!==false||id(i.customer)!==ctx.record.customerId))throw new HttpError(409,'invoice-binding-mismatch');
  return {invoices:list.data.map(i=>invoiceDTO(i)),next:list.has_more?list.data.at(-1)?.id||null:null};
}
