import {randomUUID} from 'node:crypto';
import {HttpError} from './http.js';
import {effectiveEntitlements} from './accounts.js';
import {memberContext} from './member.js';
import {blogPriceCents,blogAccess} from './subscriber-blog.js';

const app='travel-pro-x-blog';
const objectId=value=>typeof value==='string'?value:value?.id;
const blogPath=workspaceId=>'workspaces/'+workspaceId+'/billing/blog';
const workspacePattern=/^individual-[a-f0-9]{64}$/;
const terminal=new Set(['canceled','incomplete_expired']);
const asDate=seconds=>new Date(seconds*1000).toISOString();
const baseUrl='https://preview.travelprox.com/dashboard/studio/?workspace=blog';

export function blogCheckoutAvailable(config){
 return config?.configured===true&&config.syncEnabled===true&&config.webhookSecret?.startsWith('whsec_')&&/^price_[a-zA-Z0-9]+$/.test(config.blogPrice||'');
}

function validateBlogPrice(price,priceId){
 const product=price.product;
 if(price.id!==priceId||price.active!==true||price.livemode!==false||price.currency!=='usd'||price.unit_amount!==blogPriceCents||price.billing_scheme!=='per_unit'||price.recurring?.interval!=='month'||price.recurring.interval_count!==1||price.recurring.usage_type!=='licensed'||price.transform_quantity||price.custom_unit_amount||product?.active!==true||product.livemode!==false||product.metadata?.tpx_app!==app){
  throw new HttpError(503,'blog-price-misconfigured');
 }
}

const matches=(metadata,workspaceId,attempt)=>metadata?.tpx_app===app&&metadata.tpx_workspace===workspaceId&&metadata.tpx_attempt===attempt?.id;

export async function createBlogCheckout(db,uid,{config,stripe,now=Date.now()}){
 if(!blogCheckoutAvailable(config)||!stripe)throw new HttpError(503,'blog-checkout-unavailable');
 const account=await stripe.accounts.retrieve();
 if(account.id!==config.accountId)throw new HttpError(503,'billing-account-mismatch');
 const price=await stripe.prices.retrieve(config.blogPrice,{expand:['product']});
 validateBlogPrice(price,config.blogPrice);

 const prepare=async retired=>db.runTransaction(async tx=>{
  const context=await memberContext(tx,uid),{workspaceId,profile}=context,path=blogPath(workspaceId);
  const current=await tx.get(path)||{};
  if(blogAccess(context,current,now).canEdit)throw new HttpError(409,'blog-access-already-active');
  if(current.attempt&&current.attempt.id!==retired)return {workspaceId,profile,record:current};
  const record={version:(current.version||0)+1,attempt:{id:randomUUID(),priceId:config.blogPrice,createdAt:now}};
  tx.set(path,record);
  return {workspaceId,profile,record};
 });
 let context=await prepare();
 if(context.record.sessionId){
  const old=context.record;
  const session=await stripe.checkout.sessions.retrieve(old.sessionId);
  if(session.livemode!==false||session.mode!=='subscription'||!matches(session.metadata,context.workspaceId,old.attempt))throw new HttpError(409,'blog-checkout-binding-mismatch');
  if(session.status==='open')return {url:checkoutLink(session)};
  const id=objectId(session.subscription);
  if(session.status!=='expired'&&(!id||!terminal.has((await stripe.subscriptions.retrieve(id)).status)))throw new HttpError(409,'blog-checkout-pending');
  context=await prepare(old.attempt.id);
 }
 const {workspaceId,profile,record}=context,{attempt}=record;
 if(record.sessionId||attempt.priceId!==config.blogPrice||now-attempt.createdAt>20*3600000)throw new HttpError(409,'blog-checkout-pending');
 const metadata={tpx_app:app,tpx_workspace:workspaceId,tpx_attempt:attempt.id};
 const session=await stripe.checkout.sessions.create({
  mode:'subscription',
  integration_identifier:'tpx-blog-studio-qmtyaxdv',
  customer_email:profile.email,
  client_reference_id:workspaceId,
  line_items:[{price:attempt.priceId,quantity:1}],
  metadata,
  subscription_data:{metadata},
  success_url:baseUrl+'&blogCheckout=success',
  cancel_url:baseUrl
 },{idempotencyKey:'tpx-blog-checkout-'+attempt.id});
 if(session.livemode!==false||session.mode!=='subscription'||!matches(session.metadata,workspaceId,attempt))throw new HttpError(409,'blog-checkout-binding-mismatch');
 const url=checkoutLink(session);
 await db.runTransaction(async tx=>{
  const path=blogPath(workspaceId),latest=await tx.get(path);
  if(latest?.attempt?.id!==attempt.id)throw new HttpError(409,'blog-checkout-pending');
  if(latest.sessionId&&latest.sessionId!==session.id)throw new HttpError(409,'blog-checkout-binding-mismatch');
  if(!latest.sessionId)tx.set(path,{...latest,sessionId:session.id,version:latest.version+1});
 });
 return {url};
}

function checkoutLink(session){
 let url;try{url=new URL(session.url);}catch{throw new HttpError(503,'blog-checkout-unavailable');}
 if(url.origin!=='https://checkout.stripe.com')throw new HttpError(503,'blog-checkout-unavailable');
 return url.href;
}

function assertSubscription(subscription,workspaceId,record){
 const item=subscription.items?.data?.[0];
 if(subscription.livemode!==false||!matches(subscription.metadata,workspaceId,record.attempt)||subscription.items.data.length!==1||item?.quantity!==1||objectId(item.price)!==record.attempt.priceId||record.subscriptionId&&record.subscriptionId!==subscription.id||record.customerId&&record.customerId!==objectId(subscription.customer)){
  throw new HttpError(409,'blog-subscription-binding-mismatch');
 }
 return item;
}

async function readBlogBilling(tx,workspaceId){
 const record=await tx.get(blogPath(workspaceId));
 if(!record?.attempt)return {record,included:false};
 const workspacePath='workspaces/'+workspaceId;
 const grant=await tx.get(workspacePath+'/entitlements/current');
 if(grant?.status!=='active'||grant.plan!=='first_arcade')return {record,included:false};
 const workspace=await tx.get(workspacePath);
 if(!workspace?.ownerUid)return {record,included:false};
 try{
  const entitlements=await effectiveEntitlements(tx,workspace.ownerUid,workspaceId);
  return {record,included:entitlements.active&&entitlements.plan==='first_arcade'};
 }catch(error){
  if(error.message==='workspace-access-denied')return {record,included:false};
  throw error;
 }
}

async function scheduleBlogCancellation(stripe,subscription,record){
 if(terminal.has(subscription.status)||subscription.cancel_at_period_end)return false;
 await stripe.subscriptions.update(subscription.id,{cancel_at_period_end:true},{idempotencyKey:'tpx-blog-cancel-'+record.attempt.id});
 return true;
}

async function syncBlogSubscription(db,stripe,subscriptionId,metadata){
 const workspaceId=metadata.tpx_workspace;
 if(!workspacePattern.test(workspaceId||''))return {outcome:'blog-ignored'};
 const path=blogPath(workspaceId);
 for(let tries=0;tries<3;tries++){
  const {record,included}=await db.runTransaction(tx=>readBlogBilling(tx,workspaceId),{readOnly:true});
  if(!matches(metadata,workspaceId,record?.attempt))return {outcome:'blog-ignored'};
  let sub=await stripe.subscriptions.retrieve(subscriptionId,{expand:['latest_invoice']});
  let item=assertSubscription(sub,workspaceId,record);
  if(included&&['active','past_due','unpaid'].includes(sub.status)&&await scheduleBlogCancellation(stripe,sub,record)){
   sub=await stripe.subscriptions.retrieve(subscriptionId,{expand:['latest_invoice']});
   item=assertSubscription(sub,workspaceId,record);
  }
  const invoice=sub.latest_invoice;
  const paid=sub.status==='active'&&invoice?.livemode===false&&invoice.status==='paid'&&invoice.currency==='usd'&&invoice.amount_paid>=blogPriceCents&&objectId(invoice.customer)===objectId(sub.customer)&&objectId(invoice.parent?.subscription_details?.subscription||invoice.subscription)===sub.id;
  const end=item.current_period_end||sub.current_period_end;
  const paidThrough=paid&&Number.isSafeInteger(end)&&end>0?asDate(end):['active','past_due'].includes(sub.status)?record.paidThrough||null:null;
  const applied=await db.runTransaction(async tx=>{
   const latest=await tx.get(path);
   if(latest?.version!==record.version)return false;
   const next={...latest,subscriptionId:sub.id,customerId:objectId(sub.customer),paidThrough,cancelScheduled:sub.cancel_at_period_end===true};
   if(Object.keys(next).some(key=>next[key]!==latest[key]))tx.set(path,{...next,version:latest.version+1});
   return true;
  });
  if(applied)return {outcome:'blog-synced'};
 }
 throw new HttpError(503,'blog-sync-retry');
}

export async function stopIncludedBlogRenewal(db,workspaceId,stripe){
 const record=await db.runTransaction(tx=>tx.get(blogPath(workspaceId)),{readOnly:true});
 if(!record?.subscriptionId||record.cancelScheduled===true)return;
 await syncBlogSubscription(db,stripe,record.subscriptionId,{tpx_app:app,tpx_workspace:workspaceId,tpx_attempt:record.attempt?.id});
}

export async function processBlogEvent(db,event,stripe){
 if(event.livemode!==false)return null;
 const object=event.data?.object;
 let metadata,subscriptionId;
 if(event.type.startsWith('checkout.session.')){
  if(object?.metadata?.tpx_app!==app)return null;
  if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)||object.payment_status!=='paid'||object.mode!=='subscription')return {outcome:'blog-ignored'};
  metadata=object.metadata;
  subscriptionId=objectId(object.subscription);
 }else if(event.type.startsWith('customer.subscription.')){
  metadata=object?.metadata;
  subscriptionId=object?.id;
 }else if(event.type.startsWith('invoice.')){
  metadata=object?.parent?.subscription_details?.metadata||object?.subscription_details?.metadata;
  subscriptionId=objectId(object?.parent?.subscription_details?.subscription||object?.subscription);
 }
 if(metadata?.tpx_app!==app)return null;
 if(!subscriptionId)return {outcome:'blog-ignored'};
 return syncBlogSubscription(db,stripe,subscriptionId,metadata);
}

export async function cancelBlogRenewal(db,uid,{config,stripe}){
 if(!blogCheckoutAvailable(config)||!stripe)throw new HttpError(503,'blog-checkout-unavailable');
 const {workspaceId,record}=await db.runTransaction(async tx=>{
  const {workspaceId}=await memberContext(tx,uid);
  return {workspaceId,record:await tx.get(blogPath(workspaceId))};
 },{readOnly:true});
 if(!record?.subscriptionId)throw new HttpError(409,'blog-subscription-unavailable');
 const subscription=await stripe.subscriptions.retrieve(record.subscriptionId);
 assertSubscription(subscription,workspaceId,record);
 await scheduleBlogCancellation(stripe,subscription,record);
 return syncBlogSubscription(db,stripe,subscription.id,subscription.metadata);
}
