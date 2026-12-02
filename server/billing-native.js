import {randomUUID,createHash} from 'node:crypto';
import {HttpError} from './http.js';
import {catalog} from './accounts.js';
import {billingPlans,sessionFor,validatePrice} from './billing.js';
import {lookup,managed,assertSubscription,reconcileMembership} from './billing-sync.js';

const id=value=>typeof value==='string'?value:value?.id;
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const owner=(db,uid)=>db.runTransaction(tx=>lookup(tx,uid));
const quotePath=(ctx,quoteId)=>ctx.path+'/billingQuotes/'+quoteId;
const validQuoteId=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value);
function eligible(ctx,config,stripe){
  if(!managed(ctx.grant,ctx.record))throw new HttpError(409,'native-membership-protected');
  if(!config?.nativeEnabled||!stripe)throw new HttpError(503,'native-billing-not-configured');
}
export function financialFingerprint(sub){
  const item=sub.items.data[0];
  return hash({subscription:sub.id,customer:id(sub.customer),status:sub.status,item:item.id,price:item.price.id,quantity:item.quantity,start:item.current_period_start||sub.current_period_start||null,end:item.current_period_end||sub.current_period_end,trialEnd:sub.trial_end||null,cancel:sub.cancel_at_period_end===true,cancelAt:sub.cancel_at||null,schedule:id(sub.schedule)||null,pending:sub.pending_update||null,invoice:id(sub.latest_invoice)||null,paymentMethod:id(sub.default_payment_method)||null,discounts:sub.discounts||[],tax:sub.automatic_tax||null});
}
async function verifiedSubscription(db,uid,config,stripe){
  const ctx=await owner(db,uid);eligible(ctx,config,stripe);
  const account=await stripe.accounts.retrieve();if(account.id!==config.accountId)throw new HttpError(503,'billing-account-mismatch');
  const session=await stripe.checkout.sessions.retrieve(ctx.record.sessionId);sessionFor(session,ctx,ctx.record.attempt,ctx.record.customerId);
  if(session.status!=='complete'||id(session.subscription)!==ctx.record.subscriptionId)throw new HttpError(409,'subscription-binding-mismatch');
  const customer=await stripe.customers.retrieve(ctx.record.customerId);
  if(customer.deleted||customer.livemode!==false||customer.metadata?.tpx_workspace!==ctx.workspaceId||customer.metadata?.tpx_app!=='travel-pro-x')throw new HttpError(409,'subscription-binding-mismatch');
  const sub=await stripe.subscriptions.retrieve(ctx.record.subscriptionId,{expand:['items.data.price.product']});
  const plan=assertSubscription(sub,session,ctx,config);return {ctx,sub,plan};
}
export function invoiceLink(value){
  try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&['invoice.stripe.com','pay.stripe.com','billing.stripe.com'].includes(url.hostname)?url.href:null;}catch{return null;}
}
function invoiceMoney(invoice){
  if(!invoice)return {amountDue:0,total:0,currency:'usd',prorationCharge:0,prorationCredit:0,lines:[]};
  if(invoice.livemode!==false||invoice.currency!=='usd'||!Number.isSafeInteger(invoice.amount_due)||!Number.isSafeInteger(invoice.total)||invoice.lines?.has_more)throw new HttpError(409,'invoice-preview-requires-portal');
  const lines=(invoice.lines?.data||[]).map(l=>({amount:l.amount,description:(l.description||'Membership billing').slice(0,250),start:l.period?.start||0,end:l.period?.end||0,price:id(l.pricing?.price_details?.price||l.price)||null,proration:l.parent?.subscription_item_details?.proration===true||l.proration===true}));
  if(lines.some(l=>!Number.isSafeInteger(l.amount)))throw new HttpError(409,'invoice-preview-requires-portal');
  return {amountDue:invoice.amount_due,total:invoice.total,currency:invoice.currency,prorationCharge:lines.filter(l=>l.proration&&l.amount>0).reduce((n,l)=>n+l.amount,0),prorationCredit:-lines.filter(l=>l.proration&&l.amount<0).reduce((n,l)=>n+l.amount,0),lines};
}
async function previewMoney(stripe,quote){
  const details=quote.kind==='cancel'?{cancel_at_period_end:true,proration_behavior:'none'}:{items:[{id:quote.itemId,price:quote.targetPrice,quantity:1}],proration_behavior:quote.kind==='upgrade'?'always_invoice':'none',...(quote.kind==='upgrade'?{proration_date:quote.prorationDate}:{})};
  try{
    const invoice=await stripe.invoices.createPreview({customer:quote.customerId,subscription:quote.subscriptionId,subscription_details:details});
    if(id(invoice.customer)!==quote.customerId)throw new HttpError(409,'invoice-binding-mismatch');return invoiceMoney(invoice);
  }catch(error){if(quote.kind==='cancel'&&error.code==='invoice_upcoming_none')return invoiceMoney(null);throw error;}
}
export function publicQuote(q){
  return {id:q.id,kind:q.kind,current:billingPlans[q.currentPlan],proposed:q.targetPlan?billingPlans[q.targetPlan]:null,effectiveAt:new Date(q.effectiveAt*1000).toISOString(),expiresAt:new Date(q.expiresAt).toISOString(),trialEndsAt:q.trialEnd?new Date(q.trialEnd*1000).toISOString():null,dueNow:q.kind==='upgrade'&&!q.trialEnd?q.money.amountDue:0,nextInvoiceAmount:q.kind==='cancel'?null:q.kind==='upgrade'&&!q.trialEnd?null:q.money.amountDue,...q.money,features:{current:catalog[q.currentPlan],proposed:q.targetPlan?catalog[q.targetPlan]:null},replacesScheduledChange:!!q.originalScheduleId};
}
export async function previewNativeChange(db,uid,input,{config,stripe,now=Date.now()}={}){
  if(!input||Object.keys(input).some(k=>!['action','plan','kind'].includes(k))||input.action!=='native-preview'||!['change','cancel'].includes(input.kind)||input.kind==='change'&&!Object.hasOwn(billingPlans,input.plan)||input.kind==='cancel'&&input.plan!==undefined)throw new HttpError(400,'invalid-native-change');
  const {ctx,sub,plan}=await verifiedSubscription(db,uid,config,stripe);
  if(ctx.record.nativeOperation?.status==='executing')throw new HttpError(409,'billing-operation-pending');
  if(!['trialing','active',...(input.kind==='cancel'?['past_due']:[])].includes(sub.status)||sub.pending_update||sub.cancel_at_period_end||sub.cancel_at)throw new HttpError(409,'subscription-change-requires-portal');
  if(sub.discounts?.length||sub.default_tax_rates?.length||sub.automatic_tax?.enabled||sub.collection_method&&sub.collection_method!=='charge_automatically')throw new HttpError(409,'subscription-change-requires-portal');
  const target=input.kind==='cancel'?null:input.plan;if(target===plan)throw new HttpError(400,'membership-already-selected');
  if(target){const price=await stripe.prices.retrieve(config.prices[target],{expand:['product']});validatePrice(price,target,config.prices[target]);}
  const item=sub.items.data[0],kind=!target?'cancel':catalog[target].monthlyCents>catalog[plan].monthlyCents?'upgrade':'downgrade',periodEnd=item.current_period_end||sub.current_period_end;
  const q={id:randomUUID(),kind,currentPlan:plan,targetPlan:target,targetPrice:target?config.prices[target]:null,currentPrice:item.price.id,itemId:item.id,customerId:ctx.record.customerId,subscriptionId:sub.id,originalScheduleId:id(sub.schedule)||null,trialEnd:sub.status==='trialing'?sub.trial_end:null,effectiveAt:kind==='upgrade'?Math.floor(now/1000):periodEnd,prorationDate:Math.floor(now/1000),expiresAt:now+300000,createdAt:now,fingerprint:financialFingerprint(sub),status:'quoted'};
  if(!item.id||!Number.isSafeInteger(q.effectiveAt)||q.effectiveAt*1000<now-1000)throw new HttpError(409,'subscription-change-requires-portal');
  if(q.originalScheduleId){const schedule=await stripe.subscriptionSchedules.retrieve(q.originalScheduleId);if(schedule.livemode!==false||id(schedule.subscription)!==sub.id||id(schedule.customer)!==q.customerId)throw new HttpError(409,'subscription-binding-mismatch');}
  q.money=await previewMoney(stripe,q);
  await db.runTransaction(async tx=>{const current=await lookup(tx,uid);eligible(current,config,stripe);if(current.record.nativeOperation?.status==='executing')throw new HttpError(409,'billing-operation-pending');tx.set(quotePath(current,q.id),q);});
  return {quote:publicQuote(q)};
}
async function applyChange(stripe,q){
  const key=suffix=>({idempotencyKey:'tpx-test-native-'+q.id+'-'+suffix});
  if(q.originalScheduleId)await stripe.subscriptionSchedules.release(q.originalScheduleId,{},key('release'));
  if(q.kind==='upgrade')return stripe.subscriptions.update(q.subscriptionId,{items:[{id:q.itemId,price:q.targetPrice,quantity:1}],proration_behavior:'always_invoice',proration_date:q.prorationDate,payment_behavior:'pending_if_incomplete',expand:['latest_invoice']},key('upgrade'));
  if(q.kind==='cancel')return stripe.subscriptions.update(q.subscriptionId,{cancel_at_period_end:true,proration_behavior:'none'},key('cancel'));
  const schedule=await stripe.subscriptionSchedules.create({from_subscription:q.subscriptionId},key('schedule-create'));
  if(schedule.livemode!==false||id(schedule.subscription)!==q.subscriptionId||id(schedule.customer)!==q.customerId||!Number.isSafeInteger(schedule.current_phase?.start_date))throw new HttpError(409,'subscription-binding-mismatch');
  return stripe.subscriptionSchedules.update(schedule.id,{end_behavior:'release',proration_behavior:'none',phases:[{start_date:schedule.current_phase.start_date,end_date:q.effectiveAt,items:[{price:q.currentPrice,quantity:1}],proration_behavior:'none',...(q.trialEnd?{trial_end:q.trialEnd}:{})},{start_date:q.effectiveAt,duration:{interval:'month',interval_count:1},items:[{price:q.targetPrice,quantity:1}],proration_behavior:'none'}]},key('schedule-update'));
}
export async function confirmNativeChange(db,uid,input,{config,stripe,now=Date.now()}={}){
  if(!input||Object.keys(input).some(k=>!['action','quoteId','confirmed'].includes(k))||input.action!=='native-confirm'||input.confirmed!==true||!validQuoteId(input.quoteId))throw new HttpError(400,'explicit-confirmation-required');
  let ctx=await owner(db,uid);eligible(ctx,config,stripe);
  let q=await db.runTransaction(tx=>tx.get(quotePath(ctx,input.quoteId)));if(!q)throw new HttpError(404,'billing-quote-not-found');
  if(q.status==='applied')return {operation:q.result};
  if(q.customerId!==ctx.record.customerId||q.subscriptionId!==ctx.record.subscriptionId)throw new HttpError(409,'subscription-binding-mismatch');
  if(q.status==='quoted'){
    if(q.expiresAt<=now)throw new HttpError(409,'billing-quote-expired');
    const current=await verifiedSubscription(db,uid,config,stripe);ctx=current.ctx;
    if(financialFingerprint(current.sub)!==q.fingerprint||hash(await previewMoney(stripe,q))!==hash(q.money))throw new HttpError(409,'billing-quote-changed');
  }else if(now-q.startedAt>20*3600000)throw new HttpError(409,'billing-operation-requires-review');
  const token=randomUUID();
  const reserved=await db.runTransaction(async tx=>{
    const current=await lookup(tx,uid);eligible(current,config,stripe);const quote=await tx.get(quotePath(current,q.id));
    if(quote.status==='applied')return {completed:quote.result};
    const running=current.record.nativeOperation;
    if(running?.status==='executing'&&(running.quoteId!==q.id||running.lease?.expiresAt>now))return {pending:true};
    const next={...quote,status:'executing',startedAt:quote.startedAt||now,lease:{token,expiresAt:now+90000}};
    tx.set(quotePath(current,q.id),next);tx.set(current.path+'/billing/test',{...current.record,nativeOperation:{quoteId:q.id,status:'executing',startedAt:next.startedAt,lease:next.lease}});return {quote:next};
  });
  if(reserved.completed)return {operation:reserved.completed};if(reserved.pending)return {operation:{id:q.id,status:'processing'}};q=reserved.quote;
  try{
    const latest=await owner(db,uid);eligible(latest,config,stripe);
    const changed=await applyChange(stripe,q);
    if(changed.livemode!==false||id(changed.customer)!==q.customerId)throw new HttpError(409,'subscription-binding-mismatch');
    const result={id:q.id,kind:q.kind,plan:q.targetPlan,status:q.kind==='upgrade'?'confirmation-pending':q.kind==='cancel'?'cancellation-scheduled':'scheduled',effectiveAt:new Date(q.effectiveAt*1000).toISOString(),paymentUrl:invoiceLink(changed.latest_invoice?.hosted_invoice_url)};
    await db.runTransaction(async tx=>{
      const current=await lookup(tx,uid),quote=await tx.get(quotePath(current,q.id));
      if(quote.lease?.token!==token||current.record.nativeOperation?.quoteId!==q.id)throw new HttpError(409,'billing-operation-conflict');
      tx.set(quotePath(current,q.id),{...quote,status:'applied',result,lease:null});tx.set(current.path+'/billing/test',{...current.record,nativeOperation:{quoteId:q.id,status:'applied',completedAt:Date.now()}});
    });
    // Only the existing verified synchronization path writes entitlements. No XP is touched.
    try{await reconcileMembership(db,uid,{config,stripe});}catch{/* A signed webhook or Account refresh will finish verification. */}
    return {operation:result};
  }catch(error){
    await db.runTransaction(async tx=>{const current=await tx.get(ctx.path+'/billing/test'),quote=await tx.get(quotePath(ctx,q.id));if(quote?.lease?.token===token){tx.set(quotePath(ctx,q.id),{...quote,lease:null});if(current?.nativeOperation?.quoteId===q.id)tx.set(ctx.path+'/billing/test',{...current,nativeOperation:{...current.nativeOperation,lease:null}});}});
    if(error.statusCode===403)throw new HttpError(503,'native-billing-permission-required');throw error;
  }
}
export async function nativeOperationStatus(db,uid,{config,stripe}={}){
  const ctx=await owner(db,uid);eligible(ctx,config,stripe);const active=ctx.record.nativeOperation;
  if(!active)return {operation:null};
  const quote=await db.runTransaction(tx=>tx.get(quotePath(ctx,active.quoteId)));
  return {operation:quote?.result||{id:active.quoteId,status:active.status==='executing'?'retry-required':'unknown'},quote:quote?.status==='executing'?publicQuote(quote):null};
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
