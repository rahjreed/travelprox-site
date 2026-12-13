import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {AuditStore,integrationFixture} from './integration-fixture.js';
import {provisionIndividual,accountSummary} from '../server/accounts.js';
import {ownerCommand,createInvitation,redeemInvitation} from '../server/owner-command.js';
import {defaultOffers,configureOffers,offerSettings} from '../server/offers.js';
import {initializeFunnels,readFunnels} from '../server/funnels.js';
import {provisionOrganization,assignSeat} from '../server/organizations.js';
import {organizationAdmin,reconcileOrganization,organizationWebhook,createSeatInvitation,redeemSeatInvitation,manageOrganizationMember,seatInvitations} from '../server/private-jet.js';
import {nttsPublication,configureNttsPreview} from '../server/ntts.js';
import {nttsQuiz} from '../server/ntts-quiz.js';
import {recordMarketing} from '../server/public-marketing.js';
const identity=(uid='owner')=>({uid,email:uid+'@example.test',name:uid,authTime:Math.floor(Date.now()/1000)});
async function fixture(){const db=new AuditStore();for(const uid of ['owner','alice','bob'])await provisionIndividual(db,identity(uid));db.docs.set('platformAdmins/owner',{active:true,role:'super-admin'});return {db,owner:identity(),alice:identity('alice'),bob:identity('bob'),path:(await db.get('users/alice')).personalWorkspaceId};}
const reason='Approved local acceptance fixture';
test('owner commands reject non-platform roles and stale authentication without writes',async()=>{
 const f=await fixture(),before=structuredClone([...f.db.docs]);
 await assert.rejects(ownerCommand(f.db,f.alice,{operation:'overview'}),/super-admin-required/);
 await assert.rejects(ownerCommand(f.db,{...f.owner,authTime:1},{operation:'invite',data:{}}),/recent-sign-in-required/);
 assert.deepEqual([...f.db.docs],before);
});
test('private complimentary invitations bind fresh verified identity, are idempotent and never create billing',async()=>{
 for(const days of [7,14,30,60,90,null]){const f=await fixture();const result=await createInvitation(f.db,f.owner,{email:f.alice.email,plan:'first_arcade',days,expiresDays:7,reason});
  await assert.rejects(redeemInvitation(f.db,f.bob,result.invitation),/invitation-unavailable/);
  const responses=await Promise.all([redeemInvitation(f.db,f.alice,result.invitation),redeemInvitation(f.db,f.alice,result.invitation)]);assert.equal(responses[0].workspaceId,responses[1].workspaceId);
  const account=await accountSummary(f.db,f.alice.uid);assert.equal(account.entitlements.plan,'first_arcade');assert.equal(account.entitlements.arcadePlus,true);assert.equal(account.entitlements.lifetime,days===null);
  assert.equal([...f.db.docs.keys()].some(p=>p.includes('/billing/')),false);
 }
});
test('expired invitations and existing paid memberships cannot be overwritten',async()=>{
 const f=await fixture(),result=await createInvitation(f.db,f.owner,{email:f.alice.email,plan:'business',days:7,expiresDays:7,reason}),key='platformInvitations/'+createHash('sha256').update(result.invitation).digest('hex');
 f.db.docs.get(key).expiresAt='2000-01-01T00:00:00Z';await assert.rejects(redeemInvitation(f.db,f.alice,result.invitation),/invitation-unavailable/);
 f.db.docs.get(key).expiresAt='2099-01-01T00:00:00Z';f.db.docs.set('workspaces/'+f.path+'/entitlements/current',{status:'active',source:'subscription',plan:'first',validUntil:'2099-01-01T00:00:00Z'});
 const before=structuredClone([...f.db.docs]);await assert.rejects(redeemInvitation(f.db,f.alice,result.invitation),/existing-membership-protected/);assert.deepEqual([...f.db.docs],before);
});
test('NTTS requires a dedicated account; Preview collection is explicit and tenant-isolated',async()=>{
 const f=await fixture(),result=await createInvitation(f.db,f.owner,{purpose:'ntts',email:f.alice.email,plan:'first_arcade',days:null,expiresDays:7,reason});
 await redeemInvitation(f.db,f.alice,result.invitation);await assert.rejects(nttsPublication(f.db),/ntts-preview-not-enabled/);
 assert.equal([...f.db.docs.keys()].filter(p=>p.startsWith('published/')).length,0);
 await configureNttsPreview(f.db,'owner',{revision:1,enabled:true,reason});const pub=await nttsPublication(f.db);assert.equal(pub.data.questions.length,6);assert.equal(pub.publicationId,f.path+'_ntts-flight-plan');
 const input={action:'submit',id:pub.publicationId,eventId:'ntts-isolation',source:'NTTS Preview',answers:[0,1,2,1,0,2],name:'Local visitor',email:'visitor@example.test',contactConsent:true,marketingConsent:true};
 const one=await recordMarketing(f.db,input),two=await recordMarketing(f.db,input);assert.deepEqual(one,two);
 const leads=[...f.db.docs.keys()].filter(p=>p.includes('/leads/'));assert.equal(leads.length,1);assert.ok(leads[0].startsWith('workspaces/'+f.path+'/'));assert.deepEqual((await f.db.get('workspaces/'+f.path+'/state/quizzes')).data,[nttsQuiz]);
 const other=await f.db.get('users/bob');assert.equal([...f.db.docs.keys()].some(p=>p.startsWith('workspaces/'+other.personalWorkspaceId+'/members/bob/leads/')),false);
});
test('NTTS assignment refuses existing consumer content rather than mixing records',async()=>{
 const f=await fixture();f.db.docs.set('workspaces/'+f.path+'/state/website',{data:{brandName:'Existing business'},revision:8});const result=await createInvitation(f.db,f.owner,{purpose:'ntts',email:f.alice.email,plan:'first_arcade',days:null,expiresDays:7,reason});const before=structuredClone([...f.db.docs]);await assert.rejects(redeemInvitation(f.db,f.alice,result.invitation),/ntts-requires-empty-dedicated-account/);assert.deepEqual([...f.db.docs],before);
});
test('automatic funnels preserve legacy projections, originals, revisions and idempotency',async()=>{
 const f=await integrationFixture(),originals=structuredClone([...f.db.docs]);const library=await initializeFunnels(f.db,f.uid);assert.equal(library.migrationRequired,false);assert.equal(library.published,1);
 for(const [key,value]of originals)if(!key.startsWith('published/'))assert.deepEqual(await f.db.get(key),value,key);
 const snapshot=structuredClone([...f.db.docs]);await Promise.all([initializeFunnels(f.db,f.uid),initializeFunnels(f.db,f.uid)]);assert.deepEqual([...f.db.docs],snapshot);
});
test('new subscriber gets a private empty first funnel; corrupt legacy data receives recovery without writes',async()=>{
 const f=await fixture();f.db.docs.set('workspaces/'+f.path+'/entitlements/current',{status:'active',source:'complimentary',plan:'economy',lifetime:true,validUntil:null});
 const library=await initializeFunnels(f.db,'alice');assert.equal(library.items[0].emptyPrimary,true);assert.equal(library.published,0);assert.equal([...f.db.docs.keys()].some(p=>p.startsWith('published/')),false);
 const g=await integrationFixture();g.db.docs.get(g.path+'/state/website').data.template='invalid';const before=structuredClone([...g.db.docs]);const recovery=await initializeFunnels(g.db,g.uid);assert.equal(recovery.initializationFailed,true);assert.deepEqual([...g.db.docs],before);
});
test('approved founding/standard monthly and annual catalog is exact; bindings are verified and immutable',async()=>{
 assert.equal(Object.keys(defaultOffers).length,16);assert.equal(defaultOffers['first_arcade-standard-year'].amount,139000);assert.equal(defaultOffers['business-founding-year'].amount,39000);assert.equal(defaultOffers['economy-standard-month'].amount,3900);
 const f=await fixture(),offer={...defaultOffers['business-founding-year'],priceId:'price_fixture'},price={id:'price_fixture',livemode:false,active:true,currency:'usd',unit_amount:39000,type:'recurring',billing_scheme:'per_unit',recurring:{interval:'year',interval_count:1,usage_type:'licensed'},product:{active:true,livemode:false,metadata:{tpx_app:'travel-pro-x',tpx_plan:'business'}}},adapters={config:{configured:true,accountId:'acct_fixture'},stripe:{accounts:{retrieve:async()=>({id:'acct_fixture'})},prices:{retrieve:async()=>price}}};
 const updated=await configureOffers(f.db,'owner',{operation:'bind',offer,revision:0,reason},adapters);assert.equal(updated.revision,1);
 await assert.rejects(configureOffers(f.db,'owner',{operation:'bind',offer:{...offer,amount:59000},revision:1,reason},adapters),/offer-terms-immutable/);
 price.livemode=true;await assert.rejects(configureOffers(f.db,'owner',{operation:'bind',offer,revision:1,reason},adapters),/offer-price-mismatch/);
 assert.equal((await offerSettings(f.db,'owner')).offers[offer.id].amount,39000);
});
async function orgFixture(){const f=await fixture(),{organizationId}=await provisionOrganization(f.db,f.owner,{name:'Local Private Jet',seats:2});await organizationAdmin(f.db,'owner',{operation:'contract',organizationId,revision:0,seats:2,monthlyCents:12345,priceId:'price_contract',reason});const now=Math.floor(Date.now()/1000),customer={id:'cus_org',livemode:false,metadata:{tpx_organization:organizationId,tpx_owner:'owner'}},sub={id:'sub_org',customer:customer.id,livemode:false,status:'active',metadata:customer.metadata,items:{data:[{quantity:1,current_period_end:now+30*86400,price:{id:'price_contract',livemode:false,unit_amount:12345,currency:'usd',type:'recurring',billing_scheme:'per_unit',recurring:{interval:'month',interval_count:1,usage_type:'licensed'},product:{livemode:false,metadata:{tpx_organization:organizationId}}}}]},latest_invoice:{livemode:false,status:'paid',customer:customer.id,subscription:'sub_org',currency:'usd',amount_paid:12345,amount_remaining:0,lines:{data:[{price:'price_contract'}]}}},adapters={config:{configured:true,accountId:'acct_org'},stripe:{accounts:{retrieve:async()=>({id:'acct_org'})},subscriptions:{retrieve:async()=>structuredClone(sub)},customers:{retrieve:async()=>customer}}};return {...f,organizationId,sub,adapters};}
test('custom contract never funds seats without matching paid sandbox provider evidence',async()=>{
 const f=await orgFixture();assert.equal((await f.db.get('organizations/'+f.organizationId)).subscription.seatCapacity,0);
 f.sub.livemode=true;await assert.rejects(reconcileOrganization(f.db,f.organizationId,'sub_org',f.adapters),/organization-billing-verification-failed/);f.sub.livemode=false;
 assert.equal((await reconcileOrganization(f.db,f.organizationId,'sub_org',f.adapters)).seatCapacity,2);
 f.sub.latest_invoice.status='open';await reconcileOrganization(f.db,f.organizationId,'sub_org',f.adapters);assert.equal((await f.db.get('organizations/'+f.organizationId)).subscription.seatCapacity,0);
});
test('team invitations, role administration and seat release preserve private data and paid grants',async()=>{
 const f=await orgFixture();await reconcileOrganization(f.db,f.organizationId,'sub_org',f.adapters);
 const invite=await createSeatInvitation(f.db,'owner',{organizationId:f.organizationId,seatId:'1',email:f.alice.email});await assert.rejects(redeemSeatInvitation(f.db,f.bob,invite.invitation),/invitation-unavailable/);
 await Promise.all([redeemSeatInvitation(f.db,f.alice,invite.invitation),redeemSeatInvitation(f.db,f.alice,invite.invitation)]);assert.equal((await f.db.get('organizations/'+f.organizationId)).assignedSeats,1);
 await manageOrganizationMember(f.db,'owner',{operation:'role',organizationId:f.organizationId,memberUid:'alice',role:'admin',reason});
 await assert.rejects(manageOrganizationMember(f.db,'alice',{operation:'role',organizationId:f.organizationId,memberUid:'owner',role:'member',reason}),/organization-owner-required/);
 f.db.docs.set('workspaces/'+f.path+'/members/alice/leads/retained',{name:'Retained local lead'});
 await manageOrganizationMember(f.db,'owner',{operation:'release',organizationId:f.organizationId,memberUid:'alice',expectedSeatId:'1',reason});assert.ok(await f.db.get('workspaces/'+f.path+'/members/alice/leads/retained'));assert.equal((await f.db.get('workspaces/'+f.path+'/entitlements/current')).status,'revoked');
});
test('organization signed-event projection is idempotent and does not unfreeze risk-blocked access',async()=>{
 const f=await orgFixture();await reconcileOrganization(f.db,f.organizationId,'sub_org',f.adapters);const event={id:'evt_org1',livemode:false,type:'charge.dispute.created',data:{object:{customer:'cus_org'}}};
 await organizationWebhook(f.db,event,f.adapters);assert.equal((await f.db.get('organizations/'+f.organizationId)).subscription.seatCapacity,0);
 assert.equal((await organizationWebhook(f.db,event,f.adapters)).outcome,'duplicate');await reconcileOrganization(f.db,f.organizationId,'sub_org',f.adapters);assert.equal((await f.db.get('organizations/'+f.organizationId)).subscription.seatCapacity,0);
});

test('unused complimentary invitations can be revoked only by the freshly signed-in platform owner',async()=>{
 const f=await fixture(),created=await createInvitation(f.db,f.owner,{email:f.alice.email,plan:'business',days:14,expiresDays:7,reason}),id=createHash('sha256').update(created.invitation).digest('hex');
 await assert.rejects(ownerCommand(f.db,f.alice,{operation:'invitations'}),/super-admin-required/);const page=await ownerCommand(f.db,f.owner,{operation:'invitations'});assert.equal(page.items[0].id,id);assert.equal(JSON.stringify(page).includes(created.invitation),false);await ownerCommand(f.db,f.owner,{operation:'revoke-invitation',data:{id,reason}});await assert.rejects(redeemInvitation(f.db,f.alice,created.invitation),/existing-membership-protected/);
});
test('team invitation directory and revocation cannot cross organization boundaries',async()=>{
 const f=await orgFixture();await reconcileOrganization(f.db,f.organizationId,'sub_org',f.adapters);const created=await createSeatInvitation(f.db,'owner',{organizationId:f.organizationId,seatId:'1',email:f.alice.email}),id=createHash('sha256').update(created.invitation).digest('hex');const other=await provisionOrganization(f.db,f.bob,{name:'Other local organization',seats:2});
 assert.equal((await seatInvitations(f.db,'bob',other.organizationId)).items.length,0);await assert.rejects(seatInvitations(f.db,'bob',f.organizationId),/organization-access-denied/);await assert.rejects(seatInvitations(f.db,'bob',other.organizationId,{invitationId:id,reason}),/invitation-unavailable/);assert.equal((await seatInvitations(f.db,'owner',f.organizationId)).items.length,1);await seatInvitations(f.db,'owner',f.organizationId,{invitationId:id,reason});await assert.rejects(redeemSeatInvitation(f.db,f.alice,created.invitation),/invitation-unavailable/);
});
test('a stale organization provider read cannot clear a concurrent risk hold',async()=>{
 const f=await orgFixture();await reconcileOrganization(f.db,f.organizationId,'sub_org',f.adapters);const retrieve=f.adapters.stripe.subscriptions.retrieve;f.adapters.stripe.subscriptions.retrieve=async id=>{const sub=await retrieve(id),p='organizations/'+f.organizationId+'/billing/test';f.db.docs.set(p,{...f.db.docs.get(p),riskBlocked:true});return sub;};const result=await reconcileOrganization(f.db,f.organizationId,'sub_org',f.adapters);assert.equal(result.seatCapacity,0);assert.equal(f.db.docs.get('organizations/'+f.organizationId+'/billing/test').riskBlocked,true);
});
