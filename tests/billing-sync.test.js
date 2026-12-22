import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {provisionIndividual,accountSummary} from '../server/accounts.js';
import {publishAsset,saveMemberState} from '../server/member.js';
import {readPublication} from '../server/public-marketing.js';
import {processStripeEvent,reconcileMembership,claimActivation,subscriptionAccess} from '../server/billing-sync.js';
import {verifiedStripeEvent,rawRequest} from '../server/stripe-webhook.js';
import {createHandler} from '../api/billing.js';
import {HttpError} from '../server/http.js';
import {uid,secret,sdk,fixture} from './billing-fixture.js';
import {canReenroll} from '../server/billing-reenrollment.js';
import {billingSummary} from '../server/billing.js';
const rejectCode=(fn,code)=>assert.rejects(fn,e=>e.message===code);
test('webhook signatures require exact raw bytes, current timestamp and correct secret',async()=>{
  const raw=Buffer.from(JSON.stringify({id:'evt_valid',type:'customer.subscription.updated',livemode:false})),settings={syncEnabled:true,webhookSecret:secret};
  const signature=sdk.webhooks.generateTestHeaderString({payload:raw.toString(),secret});assert.equal(verifiedStripeEvent(raw,signature,settings,sdk).id,'evt_valid');
  for(const [body,header,key]of [[Buffer.concat([raw,Buffer.from(' ')]),signature,secret],[raw,'bad',secret],[raw,signature,'whsec_wrong'],[raw,sdk.webhooks.generateTestHeaderString({payload:raw.toString(),secret,timestamp:Math.floor(Date.now()/1000)-600}),secret]])assert.throws(()=>verifiedStripeEvent(body,header,{...settings,webhookSecret:key},sdk),/invalid-stripe-signature/);
  assert.deepEqual(await rawRequest(Readable.from([raw.subarray(0,12),raw.subarray(12)])),raw);await rejectCode(()=>rawRequest({body:JSON.parse(raw)}),'raw-body-required');await rejectCode(()=>rawRequest(Readable.from([raw]),10),'body-too-large');
});
test('sync recognizes the existing completed Economy trial without another checkout',async()=>{
  const f=await fixture();assert.equal((await reconcileMembership(f.db,uid,f)).outcome,'active');
  const account=await accountSummary(f.db,uid);assert.equal(account.entitlements.active,true);assert.equal(account.entitlements.plan,'economy');assert.equal(account.entitlements.funnels,2);assert.equal(account.activationPending,true);
  const welcome=await claimActivation(f.db,uid);assert.equal(welcome.plan,'economy');assert.equal(welcome.subscriptionStatus,'trialing');assert.equal(await claimActivation(f.db,uid),null);assert.equal((await accountSummary(f.db,uid)).activationPending,false);
});
test('sync active subscriptions require a paid invoice bound to the same subscription',async()=>{
  const f=await fixture();f.subscription.status='active';assert.equal((await reconcileMembership(f.db,uid,f)).outcome,'active');
  f.subscription.latest_invoice.status='open';await reconcileMembership(f.db,uid,f);assert.equal((await accountSummary(f.db,uid)).entitlements.active,false);
  f.subscription.latest_invoice.status='paid';f.subscription.latest_invoice.customer='cus_foreign';assert.equal(subscriptionAccess(f.subscription,f.session).active,false);
});
test('webhook duplicates are atomic and do not increment entitlement revisions',async()=>{
  const f=await fixture(),event=f.makeEvent('evt_duplicate');assert.equal((await processStripeEvent(f.db,event,f)).outcome,'active');const revision=f.db.docs.get(f.path+'/entitlements/current').revision,calls=f.retrieves();
  assert.equal((await processStripeEvent(f.db,event,f)).outcome,'duplicate');assert.equal(f.retrieves(),calls);assert.equal(f.db.docs.get(f.path+'/entitlements/current').revision,revision);
  await processStripeEvent(f.db,f.makeEvent('evt_equivalent'),f);assert.equal(f.db.docs.get(f.path+'/entitlements/current').revision,revision);
});
test('out-of-order webhook payloads always use current Stripe state',async()=>{
  const f=await fixture();await processStripeEvent(f.db,f.makeEvent('evt_initial'),f);f.subscription.status='canceled';const old=f.makeEvent('evt_old');old.created-=3000;old.data.object.status='active';await processStripeEvent(f.db,old,f);assert.equal((await accountSummary(f.db,uid)).entitlements.active,false);
  f.subscription.status='active';const stale=f.makeEvent('evt_stale','customer.subscription.deleted');stale.data.object.status='canceled';await processStripeEvent(f.db,stale,f);assert.equal((await accountSummary(f.db,uid)).entitlements.active,true);
});
test('past-due, paused, incomplete, unpaid, expired and canceled subscriptions cannot retain access',async()=>{
  for(const status of ['past_due','paused','incomplete','incomplete_expired','unpaid','canceled']){const f=await fixture();await reconcileMembership(f.db,uid,f);f.subscription.status=status;await reconcileMembership(f.db,uid,f);assert.equal((await accountSummary(f.db,uid)).entitlements.active,false,status);}
  const f=await fixture();f.subscription.trial_end=Math.floor(Date.now()/1000)-1;assert.equal((await reconcileMembership(f.db,uid,f)).outcome,'inactive');assert.equal((await accountSummary(f.db,uid)).entitlements.active,false);
});
test('sync protects lifetime complimentary membership and platform privileges',async()=>{
  const f=await fixture(),grant={status:'active',source:'complimentary',plan:'first',lifetime:true,validUntil:null};f.db.docs.set(f.path+'/entitlements/current',grant);f.db.docs.set('platformAdmins/'+uid,{active:true,role:'super-admin'});await processStripeEvent(f.db,f.makeEvent('evt_founder'),f);assert.deepEqual(f.db.docs.get(f.path+'/entitlements/current'),grant);assert.equal((await accountSummary(f.db,uid)).superAdmin,true);assert.equal(await claimActivation(f.db,uid),null);
});
test('foreign customer, workspace, attempt, checkout or subscription cannot activate membership',async()=>{
  for(const alter of [f=>f.session.client_reference_id='foreign',f=>f.session.customer='cus_foreign',f=>f.session.metadata={...f.session.metadata,tpx_attempt:'other'},f=>f.subscription.customer='cus_foreign',f=>f.subscription.metadata={...f.subscription.metadata,tpx_workspace:'other'},f=>f.session.subscription='sub_other']){const f=await fixture();alter(f);await assert.rejects(()=>reconcileMembership(f.db,uid,{config:f.config,stripe:f.stripe}));assert.equal((await accountSummary(f.db,uid)).entitlements.active,false);}
});
test('live events, open checkouts, multiple items, price changes and unauthorized reconciliation are blocked',async()=>{
  const f=await fixture();await rejectCode(()=>processStripeEvent(f.db,{...f.makeEvent('evt_live'),livemode:true},f),'invalid-test-stripe-event');f.session.status='open';await rejectCode(()=>reconcileMembership(f.db,uid,f),'completed-checkout-required');f.session.status='complete';await rejectCode(()=>reconcileMembership(f.db,'other-user',f),'account-not-provisioned');
  await reconcileMembership(f.db,uid,f);f.subscription.items.data[0].price.id='price_upgrade';assert.equal((await reconcileMembership(f.db,uid,f)).outcome,'plan-review-required');assert.equal((await accountSummary(f.db,uid)).entitlements.active,false);assert.equal(f.db.docs.get(f.path+'/entitlements/current').plan,'economy');
});
test('workspace lease prevents concurrent stale workers from overwriting membership',async()=>{
  const f=await fixture(),retrieve=f.stripe.subscriptions.retrieve;let release,started;const ready=new Promise(resolve=>{started=resolve;});f.stripe.subscriptions.retrieve=async()=>{started();await new Promise(resolve=>{release=resolve;});return retrieve();};
  const first=reconcileMembership(f.db,uid,f);await ready;await rejectCode(()=>reconcileMembership(f.db,uid,f),'billing-sync-busy');const record=f.db.docs.get(f.path+'/billing/test');record.syncLease={token:'new-worker',expiresAt:Date.now()+90000};release();await rejectCode(()=>first,'billing-sync-conflict');assert.equal((await accountSummary(f.db,uid)).entitlements.active,false);
});
test('a manual lifetime grant created during synchronization is never overwritten',async()=>{
  const f=await fixture(),retrieve=f.stripe.subscriptions.retrieve,grant={status:'active',source:'complimentary',plan:'first',lifetime:true,validUntil:null};
  f.stripe.subscriptions.retrieve=async()=>{const value=await retrieve();f.db.docs.set(f.path+'/entitlements/current',grant);return value;};
  assert.equal((await reconcileMembership(f.db,uid,f)).outcome,'protected');assert.deepEqual(f.db.docs.get(f.path+'/entitlements/current'),grant);
});
test('authenticated raw JSON reconciliation accepts no caller-selected membership or workspace',async t=>{
  const f=await fixture(),before=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';t.after(()=>{if(before===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=before;});
  const handler=createHandler({identity:async()=>({uid}),connect:async()=>f.db,configuration:()=>f.config,client:()=>f.stripe});
  const call=async data=>{const req=Readable.from([Buffer.from(JSON.stringify(data))]);req.method='POST';req.headers={origin:'https://preview.travelprox.com'};const res={setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;}};await handler(req,res);return res;};
  assert.equal((await call({action:'reconcile',plan:'first'})).code,400);assert.equal((await call({action:'reconcile',workspaceId:'foreign'})).code,400);
  const result=await call({action:'reconcile'});assert.equal(result.code,200);assert.equal(result.data.account.entitlements.plan,'economy');assert.equal(result.data.activation.plan,'economy');
});
test('webhook API rejects unsigned requests before database access and preserves raw bytes',async t=>{
  const f=await fixture(),before=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';t.after(()=>{if(before===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=before;});let connects=0;
  const handler=createHandler({identity:async()=>{throw new HttpError(401,'authentication-required');},connect:async()=>{connects++;return f.db;},configuration:()=>f.config,client:()=>f.stripe});
  const call=async(signature,payload=f.makeEvent('evt_signed'))=>{const raw=Buffer.from(JSON.stringify(payload)),req=Readable.from([raw]);req.method='POST';req.query={webhook:'1'};req.headers={'stripe-signature':signature===true?sdk.webhooks.generateTestHeaderString({payload:raw.toString(),secret}):signature};const res={setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;}};await handler(req,res);return res;};
  assert.equal((await call('invalid')).code,400);assert.equal(connects,0);assert.equal((await call(true)).code,200);assert.equal((await accountSummary(f.db,uid)).entitlements.active,true);process.env.VERCEL_ENV='production';assert.equal((await call(true)).code,404);
});

test('signed sandbox payment events gate serving without removing subscriber publications',async t=>{
  const f=await fixture();
  const before=process.env.VERCEL_ENV;
  process.env.VERCEL_ENV='preview';
  t.after(()=>{if(before===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=before;});
  const handler=createHandler({identity:async()=>assert.fail('webhook must use Stripe signature'),connect:async()=>f.db,configuration:()=>f.config,client:()=>f.stripe});

  async function deliver(event) {
    const payload=JSON.stringify(event);
    const req=Readable.from([Buffer.from(payload)]);
    req.method='POST';
    req.query={webhook:'1'};
    req.headers={'stripe-signature':sdk.webhooks.generateTestHeaderString({payload,secret})};
    const res={setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;}};
    await handler(req,res);
    assert.equal(res.code,200);
    return res.data.outcome;
  }

  await rejectCode(()=>publishAsset(f.db,uid,{type:'site',publish:true}),'membership-required');
  assert.equal(await deliver(f.makeEvent('evt_firsttrial')),'active');
  const website={template:'travel-education',brandName:'First subscriber site',primary:'#0f172a',accent:'#fbbf24'};
  await saveMemberState(f.db,uid,{resource:'website',data:website,revision:0});
  const {id,url}=await publishAsset(f.db,uid,{type:'site',publish:true});
  const original=await readPublication(f.db,id);
  assert.equal(original.data.brandName,website.brandName);

  const failed={...f.makeEvent('evt_failedrenewal','invoice.payment_failed'),data:{object:{subscription:f.subscription.id}}};
  f.subscription.status='past_due';
  assert.equal(await deliver(failed),'inactive');
  assert.equal(await deliver(failed),'duplicate');
  await rejectCode(()=>readPublication(f.db,id),'publication-unavailable');
  await rejectCode(()=>publishAsset(f.db,uid,{type:'site',publish:true}),'membership-required');
  assert.ok(f.db.docs.has('published/'+id));

  f.subscription.status='active';
  const paid={...f.makeEvent('evt_paidrenewal','invoice.paid'),data:{object:{subscription:f.subscription.id}}};
  assert.equal(await deliver(paid),'active');
  assert.deepEqual(await readPublication(f.db,id),original);
  assert.equal(url,'/p/?id='+id);
});

test('replacement subscription activates only after payment and rejects old subscription events',async()=>{
 const f=await fixture();await reconcileMembership(f.db,uid,f);
 const row=f.db.docs.get(f.path+'/billing/test');Object.assign(row,{previousSubscriptionId:'sub_old',subscriptionId:null,attempt:{...row.attempt,purpose:'reenroll'}});
 const grant=f.db.docs.get(f.path+'/entitlements/current');Object.assign(grant,{stripeSubscriptionId:'sub_old',status:'inactive'});
 assert.equal((await reconcileMembership(f.db,uid,f)).outcome,'inactive');
 f.subscription.status='active';assert.equal((await reconcileMembership(f.db,uid,f)).outcome,'active');
 assert.equal(f.db.docs.get(f.path+'/entitlements/current').stripeSubscriptionId,'sub_fixture');
 const event=f.makeEvent('evt_oldsubscription');event.data.object.id='sub_old';
 await assert.rejects(()=>processStripeEvent(f.db,event,f),/subscription-binding-mismatch/);
 assert.equal((await accountSummary(f.db,uid)).entitlements.active,true);
});

test('a verified reused payment fingerprint denies and cancels a second trial but preserves paid access and history',async()=>{
 const f=await fixture();f.subscription.default_payment_method={id:'pm_one',livemode:false,customer:'cus_fixture',card:{fingerprint:'same-provider-card'}};
 await reconcileMembership(f.db,uid,f);const historical=structuredClone([...f.db.docs].filter(([p])=>p.startsWith('trialHistory/')));
 await provisionIndividual(f.db,{uid:'second-trial',email:'other@example.invalid',name:'Other'});
 const secondUser=f.db.docs.get('users/second-trial'),secondPath='workspaces/'+secondUser.personalWorkspaceId;
 const record=structuredClone(f.db.docs.get(f.path+'/billing/test'));record.attempt={id:'second-attempt',plan:'economy',priceId:'price_economy'};record.subscriptionId=null;record.customerId='cus_second';record.sessionId='cs_test_second';
 f.db.docs.set(secondPath+'/billing/test',record);
 Object.assign(f.session,{id:'cs_test_second',customer:'cus_second',subscription:'sub_second',client_reference_id:'second-trial',metadata:{...f.session.metadata,tpx_workspace:secondUser.personalWorkspaceId,tpx_attempt:'second-attempt'}});
 Object.assign(f.subscription,{id:'sub_second',customer:'cus_second',metadata:f.session.metadata});f.subscription.default_payment_method.customer='cus_second';
 Object.assign(f.subscription.latest_invoice,{customer:'cus_second',parent:{subscription_details:{subscription:'sub_second'}}});
 f.stripe.customers.retrieve=async()=>({id:'cus_second',livemode:false,metadata:{tpx_app:'travel-pro-x',tpx_workspace:secondUser.personalWorkspaceId}});
 let cancels=0;f.stripe.subscriptions.cancel=async(id,params)=>{assert.equal(id,'sub_second');assert.equal(params.invoice_now,false);cancels++;};
 assert.equal((await reconcileMembership(f.db,'second-trial',f)).outcome,'trial-ineligible');assert.equal(cancels,1);assert.equal((await accountSummary(f.db,'second-trial')).entitlements.active,false);
 assert.deepEqual([...f.db.docs].filter(([p])=>p.startsWith('trialHistory/')),historical);
 const denied=f.db.docs.get(secondPath+'/entitlements/current');assert.equal(denied.status,'inactive');assert.equal(denied.source,'subscription');assert.equal(denied.stripeSubscriptionId,'sub_second');
 assert.equal(canReenroll(denied,f.db.docs.get(secondPath+'/billing/test')),false);
 f.subscription.status='canceled';await reconcileMembership(f.db,'second-trial',f);
 assert.equal((await accountSummary(f.db,'second-trial')).entitlements.active,false);
 assert.equal(canReenroll(f.db.docs.get(secondPath+'/entitlements/current'),f.db.docs.get(secondPath+'/billing/test')),true);
 const recovery=await billingSummary(f.db,'second-trial',f);
 assert.equal(recovery.purpose,'reenroll');
 assert.equal(recovery.trialDenied,true);
 assert.deepEqual([...f.db.docs].filter(([p])=>p.startsWith('trialHistory/')),historical);
 f.subscription.status='active';assert.equal((await reconcileMembership(f.db,'second-trial',f)).outcome,'active');assert.equal((await accountSummary(f.db,'second-trial')).entitlements.active,true);
});

test('a verified canceled first enrollment repairs pending billing lineage without granting access or replacing the workspace',async()=>{
 const f=await fixture();f.subscription.status='canceled';
 assert.equal(f.db.docs.get(f.path+'/entitlements/current').source,'none');
 assert.equal((await reconcileMembership(f.db,uid,f)).outcome,'inactive');
 const grant=f.db.docs.get(f.path+'/entitlements/current'),record=f.db.docs.get(f.path+'/billing/test');
 assert.equal(grant.status,'inactive');assert.equal(grant.source,'subscription');assert.equal(grant.stripeCustomerId,record.customerId);assert.equal(grant.stripeSubscriptionId,record.subscriptionId);
 assert.equal((await accountSummary(f.db,uid)).entitlements.active,false);assert.equal(canReenroll(grant,record),true);
 const user=f.db.docs.get('users/'+uid);assert.equal((await provisionIndividual(f.db,{uid,email:user.email,name:user.name})).created,false);
 assert.equal(f.db.docs.get('users/'+uid).personalWorkspaceId,f.workspace);
});

test('a paid Arcade upgrade stops Blog renewal and retries after a Stripe failure',async()=>{
  const f=await fixture();
  f.subscription.status='active';
  await reconcileMembership(f.db,uid,f);
  const blogPath=f.path+'/billing/blog',blogStatePath=f.path+'/state/subscriberBlog';
  const attempt={id:'blog-attempt',priceId:'price_blog'};
  const end=Math.floor(Date.now()/1000)+7*86400,paidThrough=new Date(end*1000).toISOString();
  const blog={
    id:'sub_blog',customer:'cus_blog',livemode:false,status:'active',cancel_at_period_end:false,
    metadata:{tpx_app:'travel-pro-x-blog',tpx_workspace:f.workspace,tpx_attempt:attempt.id},
    items:{data:[{price:{id:attempt.priceId},quantity:1,current_period_end:end}]},
    latest_invoice:{status:'paid',livemode:false,currency:'usd',amount_paid:1997,customer:'cus_blog',subscription:'sub_blog'}
  };
  f.db.docs.set(blogPath,{attempt,version:1,subscriptionId:blog.id,customerId:blog.customer,paidThrough});
  const saved={articles:[{id:'example',title:'Saved article'}]};
  f.db.docs.set(blogStatePath,saved);
  const retrieve=f.stripe.subscriptions.retrieve;
  f.stripe.subscriptions.retrieve=async id=>id===blog.id?structuredClone(blog):retrieve(id);
  let updates=0;
  f.stripe.subscriptions.update=async (id,body)=>{
    assert.equal(id,blog.id);
    assert.deepEqual(body,{cancel_at_period_end:true});
    if(++updates===1)throw Error('stripe-temporarily-unavailable');
    blog.cancel_at_period_end=true;
  };
  f.config.planChangesEnabled=true;
  f.config.prices.first_arcade='price_arcade';
  const item=f.subscription.items.data[0];
  item.price={...item.price,id:'price_arcade',unit_amount:9900,product:{...item.price.product,metadata:{...item.price.product.metadata,tpx_plan:'first_arcade'}}};
  f.subscription.latest_invoice.lines.data[0].pricing.price_details.price=item.price.id;
  const event=f.makeEvent('evt_arcadeupgrade');
  await assert.rejects(processStripeEvent(f.db,event,f),/stripe-temporarily-unavailable/);
  assert.equal((await accountSummary(f.db,uid)).entitlements.plan,'first_arcade');
  assert.equal((await processStripeEvent(f.db,event,f)).outcome,'duplicate');
  assert.equal(f.db.docs.get(blogPath).cancelScheduled,true);
  assert.equal(f.db.docs.get(blogPath).paidThrough,paidThrough);
  assert.deepEqual(f.db.docs.get(blogStatePath),saved);
  assert.equal((await processStripeEvent(f.db,event,f)).outcome,'duplicate');
  assert.equal(updates,2);
});

test('the first paid Launch invoice keeps the original trial workspace active',async()=>{
  const f=await fixture();
  const record=f.db.docs.get(f.path+'/billing/test');
  const priceId='price_launch';
  f.config.prices={launch:priceId};
  Object.assign(record.attempt,{plan:'launch',priceId});
  f.session.metadata.tpx_plan='launch';
  f.subscription.metadata.tpx_plan='launch';
  const item=f.subscription.items.data[0];
  Object.assign(item.price,{id:priceId,unit_amount:700});
  item.price.product.metadata.tpx_plan='launch';
  const invoice=f.subscription.latest_invoice;
  const line=invoice.lines.data[0];
  Object.assign(invoice,{amount_due:0,amount_paid:0});
  Object.assign(line,{amount:0,pricing:{price_details:{price:priceId}}});

  await processStripeEvent(f.db,f.makeEvent('evt_launchinitial'),f);
  const trialAccount=await accountSummary(f.db,uid);
  assert.equal(trialAccount.entitlements.active,true);
  assert.equal(trialAccount.entitlements.plan,'launch');

  const now=Math.floor(Date.now()/1000);
  Object.assign(f.subscription,{status:'active',trial_start:now-7*86400,trial_end:now});
  item.current_period_end=now+30*86400;
  Object.assign(invoice,{status:'paid',amount_due:700,amount_paid:700,billing_reason:'subscription_cycle'});
  line.amount=700;
  const paidEvent={...f.makeEvent('evt_launchfirstpaid','invoice.paid'),data:{object:{subscription:f.subscription.id}}};

  assert.equal((await processStripeEvent(f.db,paidEvent,f)).outcome,'active');
  const paidAccount=await accountSummary(f.db,uid);
  assert.equal(paidAccount.entitlements.active,true);
  assert.equal(paidAccount.entitlements.plan,'launch');
  assert.equal(f.db.docs.get('users/'+uid).personalWorkspaceId,f.workspace);
  assert.equal((await processStripeEvent(f.db,paidEvent,f)).outcome,'duplicate');
});
