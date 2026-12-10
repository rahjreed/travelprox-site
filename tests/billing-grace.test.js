import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,uid} from './billing-fixture.js';
import {reconcileMembership,processStripeEvent} from '../server/billing-sync.js';
import {accountSummary} from '../server/accounts.js';
import {renewalGraceEvidence} from '../server/billing-grace.js';

async function renewal(){
 const f=await fixture(),now=Math.floor(Date.now()/1000);f.subscription.status='active';f.subscription.trial_end=now-30*86400;
 await reconcileMembership(f.db,uid,f);
 f.subscription.status='past_due';Object.assign(f.subscription.latest_invoice,{id:'in_failed',status:'open',billing_reason:'subscription_cycle',attempted:true,attempt_count:1,amount_remaining:1900,period_start:now-120,created:now-120});
 f.prior={...structuredClone(f.subscription.latest_invoice),id:'in_prior',status:'paid',amount_paid:1900,period_end:now-120};
 f.charge={id:'ch_failed',customer:'cus_fixture',payment_intent:'pi_failed',status:'failed',livemode:false,created:now-60,disputed:false};
 f.stripe.invoices={list:async()=>({data:[f.prior],has_more:false}),retrieve:async()=>structuredClone(f.subscription.latest_invoice)};
 f.stripe.invoicePayments={list:async()=>({data:[{invoice:'in_failed',payment:{type:'payment_intent',payment_intent:'pi_failed'}}],has_more:false})};
 f.failedAt=now-30;f.stripe.events={list:async()=>({data:[{id:'evt_canonical',livemode:false,type:'invoice.payment_failed',created:f.failedAt,data:{object:structuredClone(f.subscription.latest_invoice)}}],has_more:false})};
 f.charges=[f.charge];f.stripe.charges={list:async()=>({data:structuredClone(f.charges),has_more:false}),retrieve:async()=>structuredClone(f.charge)};
 f.failureEvent=id=>({...f.makeEvent(id,'invoice.payment_failed'),data:{object:{id:'in_failed',subscription:'sub_fixture'}}});return f;
}
test('verified failed renewal keeps the same plan for exactly 72 hours; duplicate events and retries never extend it',async t=>{
 const f=await renewal();assert.equal((await processStripeEvent(f.db,f.failureEvent('evt_grace'),f)).outcome,'active');
 const grant=f.db.docs.get(f.path+'/entitlements/current'),ends=f.failedAt*1000+72*3600000;
 assert.equal(Date.parse(grant.validUntil),ends);assert.equal(grant.plan,'economy');
 assert.equal((await processStripeEvent(f.db,f.failureEvent('evt_grace'),f)).outcome,'duplicate');
 f.subscription.latest_invoice.attempt_count=2;f.charges=[{...f.charge,created:f.charge.created+30}];
 await processStripeEvent(f.db,f.failureEvent('evt_retry'),f);assert.equal(Date.parse(f.db.docs.get(f.path+'/entitlements/current').validUntil),ends);
 t.mock.method(Date,'now',()=>ends);assert.equal((await accountSummary(f.db,uid)).entitlements.active,false);
});
test('paid renewal ends grace and restores verified paid access without deleting the immutable failure receipt',async()=>{
 const f=await renewal();await reconcileMembership(f.db,uid,f);
 f.subscription.status='active';f.subscription.latest_invoice.status='paid';await reconcileMembership(f.db,uid,f);
 assert.equal(f.db.docs.get(f.path+'/billing/test').paymentGrace,null);assert.equal((await accountSummary(f.db,uid)).entitlements.active,true);
 assert.ok(f.db.docs.get(f.path+'/renewalGrace/in_failed'));
});
test('initial checkout, trial conversion, fraud, disputes, foreign invoices and unknown risk evidence cannot grant grace',async()=>{
 for(const alter of [f=>f.subscription.latest_invoice.billing_reason='subscription_create',f=>f.prior.amount_paid=0,f=>f.prior.period_end--,f=>f.subscription.trial_end=Math.floor(Date.now()/1000)+60,f=>f.charge.failure_code='fraudulent',f=>f.charge.disputed=true,f=>f.subscription.latest_invoice.customer='cus_foreign',f=>f.stripe.charges.list=async()=>({data:[],has_more:true}),f=>f.stripe.invoicePayments.list=async()=>({data:[],has_more:false})]){
  const f=await renewal();alter(f);assert.equal(await renewalGraceEvidence(f.stripe,f.subscription,f.db.docs.get(f.path+'/billing/test'),Date.now()),null);
  await reconcileMembership(f.db,uid,f);assert.equal((await accountSummary(f.db,uid)).entitlements.active,false);
 }
});
test('a verified dispute removes existing grace immediately and retries cannot restore it',async()=>{
 const f=await renewal();await reconcileMembership(f.db,uid,f);assert.equal((await accountSummary(f.db,uid)).entitlements.active,true);
 await processStripeEvent(f.db,{...f.makeEvent('evt_dispute','charge.dispute.created'),data:{object:{charge:f.charge.id}}},f);
 assert.equal((await accountSummary(f.db,uid)).entitlements.active,false);
 await reconcileMembership(f.db,uid,f);assert.equal((await accountSummary(f.db,uid)).entitlements.active,false);
});

test('asynchronous payment failure starts grace when failure is verified rather than when the charge was created',async()=>{
 const f=await renewal();f.charge.created-=4*86400;f.subscription.latest_invoice.created-=4*86400;f.subscription.latest_invoice.period_start-=4*86400;f.prior.period_end=f.subscription.latest_invoice.period_start;
 await reconcileMembership(f.db,uid,f);assert.equal(Date.parse(f.db.docs.get(f.path+'/entitlements/current').validUntil),f.failedAt*1000+72*3600000);
});
