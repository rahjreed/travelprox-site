import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,uid} from './billing-fixture.js';
import {managementSummary,createPortalSession,validatePortalConfiguration} from '../server/billing-portal.js';
import {reconcileMembership,processStripeEvent} from '../server/billing-sync.js';
import {accountSummary,catalog} from '../server/accounts.js';
import {readMemberState,updateProfile} from '../server/member.js';
import {membershipPresentation,dateLabel,money} from '../public/member/account-view.js';
const rejectCode=(fn,code)=>assert.rejects(fn,e=>e.message===code);
import {portalFixture} from './portal-fixture.js';
test('portal upgrades and downgrades follow verified current prices while preserving all subscriber data',async()=>{
  const f=await portalFixture();const artifacts={website:{data:{brandName:'Keep me'}},quizzes:{data:[{id:'one'},{id:'two'},{id:'three'}]},leads:{private:'Keep leads'}};
  for(const [id,data]of Object.entries(artifacts))f.db.docs.set(f.path+'/state/'+id,data);
  const leadPath=f.path+'/members/'+uid+'/leads/private-prospect',lead={email:'private@example.invalid',notes:'Keep private lead data'};f.db.docs.set(leadPath,lead);
  f.setPlan('first');await processStripeEvent(f.db,f.makeEvent('evt_upgrade'),f);assert.equal((await accountSummary(f.db,uid)).entitlements.plan,'first');assert.equal(f.db.docs.get(f.path+'/billing/test').attempt.plan,'economy');
  f.setPlan('launch');await processStripeEvent(f.db,f.makeEvent('evt_downgrade'),f);const account=await accountSummary(f.db,uid);assert.equal(account.entitlements.plan,'launch');assert.equal(account.entitlements.funnels,0);
  for(const [id,data]of Object.entries(artifacts))assert.deepEqual(f.db.docs.get(f.path+'/state/'+id),data);
  assert.deepEqual(f.db.docs.get(leadPath),lead);
  const late=f.makeEvent('evt_lateupgrade');late.data.object.status='active';await processStripeEvent(f.db,late,f);assert.equal((await accountSummary(f.db,uid)).entitlements.plan,'launch');
});
test('scheduled downgrades keep the current class until the verified Stripe price changes',async()=>{
  const f=await portalFixture();f.setPlan('first');f.subscription.schedule='sub_sched_fixture';f.stripe.subscriptionSchedules={retrieve:async()=>({livemode:false,subscription:'sub_fixture',phases:[{start_date:f.subscription.items.data[0].current_period_end,items:[{price:'price_economy',quantity:1}]}]})};
  const summary=await managementSummary(f.db,uid,f);assert.equal(summary.membership.plan,'first');assert.equal(summary.membership.scheduledChange.plan,'economy');assert.equal((await accountSummary(f.db,uid)).entitlements.funnels,10);
});
test('period-end cancellation retains paid/trial access until Stripe confirms cancellation',async()=>{
  const f=await portalFixture();f.subscription.cancel_at_period_end=true;f.subscription.cancel_at=f.subscription.items.data[0].current_period_end;
  const summary=await managementSummary(f.db,uid,f);assert.equal(summary.membership.active,true);assert.equal(summary.membership.nextBillingAt,null);assert.equal(summary.membership.cancellationAt,new Date(f.subscription.cancel_at*1000).toISOString());
  f.subscription.status='canceled';await processStripeEvent(f.db,f.makeEvent('evt_cancel','customer.subscription.deleted'),f);assert.equal((await accountSummary(f.db,uid)).entitlements.active,false);
});
test('an unpaid pending upgrade cannot grant higher limits or extend existing access',async()=>{
  const f=await portalFixture();f.subscription.status='active';await reconcileMembership(f.db,uid,f);const before=structuredClone(f.db.docs.get(f.path+'/entitlements/current'));
  f.setPlan('first');f.subscription.latest_invoice.status='open';f.subscription.pending_update={expires_at:Math.floor(Date.now()/1000)+3600};
  assert.equal((await reconcileMembership(f.db,uid,f)).outcome,'payment-pending');assert.deepEqual(f.db.docs.get(f.path+'/entitlements/current'),before);assert.equal(f.db.docs.get(f.path+'/billing/test').currentPlan,'economy');
  f.subscription.latest_invoice.status='paid';f.subscription.pending_update=null;await reconcileMembership(f.db,uid,f);assert.equal((await accountSummary(f.db,uid)).entitlements.plan,'first');
});
test('a paid invoice for the old class cannot activate a higher class',async()=>{
  const f=await portalFixture();f.subscription.status='active';await reconcileMembership(f.db,uid,f);const oldLines=structuredClone(f.subscription.latest_invoice.lines);f.setPlan('first');f.subscription.latest_invoice.lines=oldLines;await reconcileMembership(f.db,uid,f);assert.equal((await accountSummary(f.db,uid)).entitlements.active,false);assert.equal(f.db.docs.get(f.path+'/entitlements/current').plan,'economy');
});
test('portal sessions bind customer, subscription, configuration, purpose and return URL on the server',async()=>{
  const f=await portalFixture();for(const purpose of ['payment','history','change','cancel']){const result=await createPortalSession(f.db,uid,{action:'portal',purpose},f);assert.equal(result.mode,'test');const call=f.portalRequests.at(-1);assert.equal(call.customer,'cus_fixture');assert.equal(call.return_url,'https://preview.travelprox.com/dashboard/account/');assert.equal(call.configuration,['change','cancel'].includes(purpose)?'bpc_membership':'bpc_billing');assert.equal(call.flow_data?.subscription_update?.subscription||call.flow_data?.subscription_cancel?.subscription||null,['change','cancel'].includes(purpose)?'sub_fixture':null);assert.equal(call.flow_data?.subscription_cancel?.retention,undefined);}
});
test('caller-supplied customers, prices, return URLs, quantities and coupons are rejected',async()=>{
  const f=await portalFixture();for(const extra of [{customer:'cus_other'},{subscription:'sub_other'},{price:'price_first'},{return_url:'https://other.invalid'},{quantity:2},{coupon:'free'}])await rejectCode(()=>createPortalSession(f.db,uid,{action:'portal',purpose:'change',...extra},f),'invalid-portal-action');assert.equal(f.portalRequests.length,0);
});
test('portal configuration rejects immediate cancellation, untrusted prices, quantity or promotion changes',async()=>{
  const f=await portalFixture();validatePortalConfiguration(f.membership,'membership',f.prices);
  for(const mutate of [v=>v.livemode=true,v=>v.features.subscription_cancel.mode='immediately',v=>v.features.subscription_update.proration_behavior='none',v=>v.features.subscription_update.trial_update_behavior='end_trial',v=>v.features.subscription_update.default_allowed_updates.push('promotion_code'),v=>v.features.subscription_update.products[0].prices=['price_rogue'],v=>v.features.subscription_update.products[0].adjustable_quantity.enabled=true,v=>v.features.subscription_update.schedule_at_period_end.conditions=[]]){const changed=structuredClone(f.membership);mutate(changed);assert.throws(()=>validatePortalConfiguration(changed,'membership',f.prices));}
  const altered=structuredClone(f.billing);altered.features.subscription_cancel.enabled=true;assert.throws(()=>validatePortalConfiguration(altered,'billing',[]));
});
test('complimentary lifetime access and Super Admin cannot be changed through any portal purpose',async()=>{
  const f=await portalFixture(),grant={status:'active',source:'complimentary',plan:'first',lifetime:true,validUntil:null};f.db.docs.set(f.path+'/entitlements/current',grant);f.db.docs.set('platformAdmins/'+uid,{active:true,role:'super-admin'});
  for(const purpose of ['payment','history','change','cancel'])await rejectCode(()=>createPortalSession(f.db,uid,{action:'portal',purpose},f),'portal-membership-protected');assert.deepEqual(f.db.docs.get(f.path+'/entitlements/current'),grant);assert.equal((await accountSummary(f.db,uid)).superAdmin,true);assert.equal((await managementSummary(f.db,uid,f)).portalAvailable,false);
});
test('a complimentary lifetime grant created during portal preparation blocks the session',async()=>{
  const f=await portalFixture(),retrieve=f.stripe.billingPortal.configurations.retrieve;f.stripe.billingPortal.configurations.retrieve=async(...args)=>{const config=await retrieve(...args);f.db.docs.set(f.path+'/entitlements/current',{status:'active',source:'complimentary',plan:'first',lifetime:true,validUntil:null});return config;};await rejectCode(()=>createPortalSession(f.db,uid,{action:'portal',purpose:'history'},f),'portal-membership-protected');assert.equal(f.portalRequests.length,0);
});
test('inactive subscribers can recover billing and save their profile but cannot access paid tools',async()=>{
  const f=await portalFixture();f.subscription.status='past_due';const summary=await managementSummary(f.db,uid,f);assert.equal(summary.membership.active,false);assert.equal(summary.portalAvailable,true);await createPortalSession(f.db,uid,{action:'portal',purpose:'payment'},f);
  await assert.rejects(()=>readMemberState(f.db,uid),e=>e.status===403);const saved=await updateProfile(f.db,uid,{name:'Updated',company:'Agency',objective:'Keep my work'});assert.equal(saved.profile.name,'Updated');assert.equal((await accountSummary(f.db,uid)).entitlements.active,false);
});
test('tenant isolation, disabled portal and unsafe session URLs fail closed',async()=>{
  const f=await portalFixture();await rejectCode(()=>createPortalSession(f.db,'other-user',{action:'portal',purpose:'history'},f),'account-not-provisioned');f.config.portalEnabled=false;await rejectCode(()=>createPortalSession(f.db,uid,{action:'portal',purpose:'history'},f),'test-portal-not-configured');f.config.portalEnabled=true;f.stripe.billingPortal.sessions.create=async()=>({livemode:false,customer:'cus_fixture',url:'https://attacker.invalid/'});await rejectCode(()=>createPortalSession(f.db,uid,{action:'portal',purpose:'history'},f),'portal-session-invalid');
});
test('retention alternatives are lower-priced and no discounts or free months are granted',async()=>{
  const f=await portalFixture();f.setPlan('first');let summary=await managementSummary(f.db,uid,f);assert.deepEqual(summary.retention.alternatives.map(p=>p.id),['launch','economy','business']);assert.equal(summary.retention.promotionsEnabled,false);assert.equal(summary.retention.automaticDiscounts,false);f.setPlan('launch');summary=await managementSummary(f.db,uid,f);assert.deepEqual(summary.retention.alternatives,[]);
});
test('membership cards distinguish trial, paid, lifetime and other statuses with readable prices/dates',()=>{
  assert.equal(membershipPresentation({source:'subscription',subscriptionStatus:'trialing',active:true}).status,'Free trial');assert.equal(membershipPresentation({source:'subscription',subscriptionStatus:'active',active:true}).status,'Paid active');assert.equal(membershipPresentation({source:'complimentary',lifetime:true}).status,'Complimentary lifetime');assert.equal(membershipPresentation({source:'subscription',subscriptionStatus:'past_due'}).status,'Payment overdue');assert.match(money(1900),/19/);assert.equal(dateLabel(null),'Not scheduled');assert.doesNotMatch(dateLabel('2026-12-09T12:00:00Z'),/T12|Z$/);
});

test('scheduled cancellation can be reviewed in the bound portal and only provider confirmation clears it',async()=>{
  const f=await portalFixture(),trialEnd=f.subscription.trial_end;
  const paths=['funnels/primary','state/website','members/'+uid+'/leads/retained','domain/current'];
  for(const path of paths)f.db.docs.set(f.path+'/'+path,{retained:path});
  f.subscription.cancel_at_period_end=true;f.subscription.cancel_at=f.subscription.items.data[0].current_period_end;
  const pending=await managementSummary(f.db,uid,f);
  assert.equal(pending.resumeCancellationAvailable,true);
  assert.equal(pending.membership.trialEndsAt,new Date(trialEnd*1000).toISOString());
  await createPortalSession(f.db,uid,{action:'portal',purpose:'resume'},f);
  assert.deepEqual(f.portalRequests.at(-1),{customer:'cus_fixture',configuration:'bpc_membership',return_url:'https://preview.travelprox.com/dashboard/account/'});
  assert.equal((await managementSummary(f.db,uid,f)).resumeCancellationAvailable,true);
  f.subscription.cancel_at_period_end=false;f.subscription.cancel_at=null;
  await processStripeEvent(f.db,f.makeEvent('evt_resume'),f);
  const resumed=await managementSummary(f.db,uid,f);
  assert.equal(resumed.resumeCancellationAvailable,false);
  assert.equal(resumed.membership.cancellationAt,null);
  assert.equal(resumed.membership.trialEndsAt,pending.membership.trialEndsAt);
  assert.equal(f.db.docs.get(f.path+'/billing/test').trialUsed,true);
  assert.equal(f.db.docs.get(f.path+'/billing/test').subscriptionId,'sub_fixture');
  for(const path of paths)assert.deepEqual(f.db.docs.get(f.path+'/'+path),{retained:path});
  await rejectCode(()=>createPortalSession(f.db,uid,{action:'portal',purpose:'resume'},f),'scheduled-cancellation-unavailable');
  assert.equal(f.portalRequests.length,1);
});
test('payment, expired and ended access remain in the existing account and cannot resume an ended subscription',async()=>{
  const f=await portalFixture();
  f.subscription.cancel_at_period_end=true;f.subscription.cancel_at=f.subscription.items.data[0].current_period_end;
  for(const [status,recovery] of [['past_due','payment'],['unpaid','payment'],['paused','expired'],['canceled','returning']]){
    f.subscription.status=status;
    const summary=await managementSummary(f.db,uid,f);
    assert.equal(summary.recovery,recovery);
    assert.equal(summary.membership.active,false);
    assert.equal(summary.resumeCancellationAvailable,false);
    assert.equal(summary.portalAvailable,true);
    if(status==='canceled')assert.equal(summary.membership.cancellationAt,null);
    await assert.rejects(()=>createPortalSession(f.db,uid,{action:'portal',purpose:'resume'},f),error=>error.status===409);
  }
  assert.equal(f.portalRequests.length,0);
});
