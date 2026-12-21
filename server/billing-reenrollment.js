import {randomUUID} from 'node:crypto';
import {requireWorkspace} from './accounts.js';
import {HttpError} from './http.js';
import {billingOrigin,validatePrice,sessionFor} from './billing.js';

export const canReenroll=(grant,record)=>grant?.source==='subscription'&&grant.billingMode==='test'&&
  !!record?.subscriptionId&&grant.stripeCustomerId===record.customerId&&grant.stripeSubscriptionId===record.subscriptionId&&
  ['canceled','incomplete_expired'].includes(record.subscriptionStatus)&&!record.syncLease&&
  !['executing','submitted'].includes(record.nativeOperation?.status)&&!record.paymentPending;
async function context(tx,uid){
  const user=await tx.get('users/'+uid);if(!user)throw new HttpError(404,'account-not-provisioned');
  const {grant}=await requireWorkspace(tx,uid,user.personalWorkspaceId),path='workspaces/'+user.personalWorkspaceId+'/billing/test';
  return {user,grant,path,workspaceId:user.personalWorkspaceId,record:await tx.get(path)};
}
function allowed(ctx){
  if(!canReenroll(ctx.grant,ctx.record)&&!(pendingReenrollment(ctx.record)&&ctx.record.previousSubscriptionId===ctx.grant?.stripeSubscriptionId&&ctx.grant.source==='subscription'&&ctx.grant.billingMode==='test'))throw new HttpError(409,'reenrollment-unavailable');
}
const pendingReenrollment=record=>record?.attempt?.purpose==='reenroll'&&!record.subscriptionId;
export async function createReenrollment(db,uid,input,{config,stripe,now=Date.now()}){
  if(Object.keys(input).some(k=>!['plan','ui','purpose'].includes(k))||input.purpose!=='reenroll'||!Object.hasOwn(config.prices,input.plan)||input.ui!==undefined&&!['hosted','embedded'].includes(input.ui))throw new HttpError(400,'invalid-billing-plan');
  if(!config.configured||!config.syncEnabled||!stripe)throw new HttpError(503,'test-checkout-not-configured');
  if(input.ui==='embedded'&&!config.embeddedEnabled)throw new HttpError(503,'embedded-checkout-not-configured');
  let ctx=await db.runTransaction(tx=>context(tx,uid));allowed(ctx);
  if((await stripe.accounts.retrieve()).id!==config.accountId)throw new HttpError(503,'billing-account-mismatch');
  validatePrice(await stripe.prices.retrieve(config.prices[input.plan],{expand:['product']}),input.plan,config.prices[input.plan],config);
  const customer=await stripe.customers.retrieve(ctx.record.customerId);
  if(customer.deleted||customer.livemode!==false||customer.metadata?.tpx_app!=='travel-pro-x'||customer.metadata?.tpx_workspace!==ctx.workspaceId)throw new HttpError(409,'billing-record-requires-review');
  const subscriptions=await stripe.subscriptions.list({customer:customer.id,status:'all',limit:100});
  const previousId=ctx.record.subscriptionId||ctx.record.previousSubscriptionId;
  if(subscriptions.has_more||!subscriptions.data.some(s=>s.id===previousId)||subscriptions.data.some(s=>!['canceled','incomplete_expired'].includes(s.status)))throw new HttpError(409,'subscription-already-exists');
  const invoices=await stripe.invoices.list({customer:customer.id,limit:100});
  if(invoices.has_more||invoices.data.some(i=>!['paid','void'].includes(i.status)))throw new HttpError(409,'outstanding-invoice-requires-review');
  const sessions=await stripe.checkout.sessions.list({customer:customer.id,limit:100});
  if(sessions.has_more)throw new HttpError(409,'billing-record-requires-review');
  const existing=pendingReenrollment(ctx.record)?ctx.record:null;
  const completed=existing&&sessions.data.find(s=>s.status==='complete'&&s.metadata?.tpx_attempt===existing.attempt.id);
  if(completed)throw new HttpError(409,'checkout-already-completed');
  const open=sessions.data.filter(s=>s.status==='open');
  if(open.length>1||open.some(s=>s.metadata?.tpx_attempt!==existing?.attempt.id))throw new HttpError(409,'checkout-already-open');
  if(open.length===1&&input.ui==='hosted'&&['embedded','embedded_page'].includes(open[0].ui_mode)){
    try{await stripe.checkout.sessions.expire(open[0].id,{}, {idempotencyKey:'tpx-test-reenroll-fallback-'+existing.attempt.id});}
    catch{const fresh=sessionFor(await stripe.checkout.sessions.retrieve(open[0].id),ctx,existing.attempt,customer.id);if(fresh.status==='complete')throw new HttpError(409,'checkout-already-completed');if(fresh.status!=='expired')throw new HttpError(409,'checkout-fallback-pending');}
    const fresh=await stripe.checkout.sessions.retrieve(open[0].id);if(fresh.status!=='expired')throw new HttpError(409,'checkout-fallback-pending');
    return createReenrollment(db,uid,input,{config,stripe,now});
  }
  const stale=existing?.sessionId&&sessions.data.find(s=>s.id===existing.sessionId)?.status==='expired';
  ctx=await db.runTransaction(async tx=>{
    const latest=await context(tx,uid);allowed(latest);
    if(latest.record.customerId!==customer.id||latest.record.syncLease)throw new HttpError(409,'checkout-state-conflict');
    if(pendingReenrollment(latest.record)&&!(stale&&latest.record.attempt.id===existing.attempt.id)){
      if(latest.record.attempt.plan!==input.plan)throw new HttpError(409,'checkout-already-open');
      if(now-latest.record.attempt.startedAt>20*3600000&&!latest.record.sessionId)throw new HttpError(409,'billing-record-requires-review');
      return latest;
    }
    const old=latest.record,attempt={id:randomUUID(),purpose:'reenroll',plan:input.plan,priceId:config.prices[input.plan],startedAt:now,ui:input.ui||'hosted'};
    const history=latest.path+'/history/'+old.attempt.id;
    tx.set(history,old);
    const record={...old,attempt,previousSubscriptionId:previousId,subscriptionId:null,subscriptionStatus:null,sessionId:null,status:'preparing',trialUsed:true,trialDenied:false,syncLease:null,paymentGrace:null,upgradeReceipt:null,nativeOperation:null,scheduleId:null};
    tx.set(latest.path,record);return {...latest,record};
  });
  const {attempt}=ctx.record;
  if(attempt.priceId!==config.prices[input.plan])throw new HttpError(409,'billing-record-requires-review');
  let session=open[0];
  if(!session){
    const metadata={tpx_app:'travel-pro-x',tpx_workspace:ctx.workspaceId,tpx_plan:attempt.plan,tpx_attempt:attempt.id};
    session=await stripe.checkout.sessions.create({mode:'subscription',customer:customer.id,client_reference_id:uid,line_items:[{price:attempt.priceId,quantity:1}],payment_method_collection:'always',subscription_data:{metadata},metadata,
      ...(attempt.ui==='embedded'?{ui_mode:'embedded_page',return_url:billingOrigin+'/auth/account/?checkout=return',redirect_on_completion:'if_required'}:{success_url:billingOrigin+'/auth/account/?checkout=success',cancel_url:billingOrigin+'/auth/account/?checkout=cancelled'})},{idempotencyKey:'tpx-test-reenroll-'+attempt.id});
  }
  sessionFor(session,ctx,attempt,customer.id);
  await db.runTransaction(async tx=>{const latest=await context(tx,uid);allowed(latest);if(latest.record.attempt.id!==attempt.id)throw new HttpError(409,'checkout-state-conflict');tx.set(latest.path,{...latest.record,sessionId:session.id,status:session.status});});
  if(['embedded','embedded_page'].includes(session.ui_mode)){
    if(!config.embeddedEnabled||!session.client_secret?.startsWith(session.id+'_secret_'))throw new HttpError(503,'embedded-checkout-not-configured');
    return {mode:'test',ui:'embedded',clientSecret:session.client_secret,publishableKey:config.publishableKey,reused:!!open.length};
  }
  const url=new URL(session.url);if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com'||url.username||url.password)throw new HttpError(503,'checkout-unavailable');
  return {mode:'test',ui:'hosted',url:url.href,reused:!!open.length};
}
