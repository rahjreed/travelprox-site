import {randomBytes,createHash} from 'node:crypto';
import {HttpError} from './http.js';
import {requireSuperAdmin,audit,validId} from './admin.js';
import {assignSeat,organizationFunded} from './organizations.js';
const hash=v=>createHash('sha256').update(v).digest('hex'),id=v=>typeof v==='string'?v:v?.id;
const contractPath=org=>'organizations/'+org+'/contracts/current';
const why=input=>{if(typeof input.reason!=='string'||input.reason.trim().length<5||input.reason.length>300)throw new HttpError(400,'audit-reason-required');return input.reason.trim();};
export async function organizationAdmin(db,uid,input,{stripe,config}={}){
 const orgId=input.organizationId;if(!validId(orgId))throw new HttpError(400,'invalid-organization');
 if(input.operation==='read')return db.runTransaction(async tx=>{await requireSuperAdmin(tx,uid);const org=await tx.get('organizations/'+orgId);if(!org)throw new HttpError(404,'organization-not-found');const roster=await tx.list('organizations/'+orgId+'/members',{limit:101});return {organization:org,contract:await tx.get(contractPath(orgId)),members:roster.slice(0,100).map(r=>({...r.data,id:r.id})),truncated:roster.length>100};});
 if(input.operation==='contract'){
  const reason=why(input);
  if(!Number.isSafeInteger(input.revision)||!Number.isSafeInteger(input.seats)||input.seats<1||input.seats>10000||!Number.isSafeInteger(input.monthlyCents)||input.monthlyCents<50||input.monthlyCents>100000000||!/^price_[A-Za-z0-9]+$/.test(input.priceId||''))throw new HttpError(400,'invalid-private-jet-contract');
  return db.runTransaction(async tx=>{await requireSuperAdmin(tx,uid);const org=await tx.get('organizations/'+orgId),current=await tx.get(contractPath(orgId));if(!org||org.status!=='active')throw new HttpError(404,'organization-not-found');if((current?.revision||0)!==input.revision)throw new HttpError(409,'contract-conflict');const contract={organizationId:orgId,ownerUid:org.ownerUid,seats:input.seats,monthlyCents:input.monthlyCents,priceId:input.priceId,currency:'usd',interval:'month',revision:input.revision+1,updatedAt:new Date().toISOString()};tx.set(contractPath(orgId),contract);audit(tx,uid,'private-jet-contract',orgId,{reason,revision:contract.revision,seats:input.seats,monthlyCents:input.monthlyCents});return contract;});
 }
 if(input.operation==='verify'){
  why(input);await db.runTransaction(tx=>requireSuperAdmin(tx,uid));
  return reconcileOrganization(db,orgId,input.subscriptionId,{stripe,config,actorUid:uid});
 }
 throw new HttpError(400,'invalid-organization-operation');
}
export async function reconcileOrganization(db,orgId,subscriptionId,{stripe,config,actorUid,event}={}){
 if(!config?.configured||!stripe)throw new HttpError(503,'test-billing-not-configured');
 if(!/^sub_[A-Za-z0-9]+$/.test(subscriptionId||''))throw new HttpError(400,'invalid-subscription');
 const before=await db.runTransaction(async tx=>({org:await tx.get('organizations/'+orgId),contract:await tx.get(contractPath(orgId)),binding:await tx.get('organizations/'+orgId+'/billing/test')}));
 if(!before.org||!before.contract||before.contract.ownerUid!==before.org.ownerUid)throw new HttpError(409,'private-jet-contract-required');
 if(before.binding&&before.binding.subscriptionId!==subscriptionId)throw new HttpError(409,'organization-billing-binding-conflict');
 if((await stripe.accounts.retrieve()).id!==config.accountId)throw new HttpError(503,'billing-account-mismatch');
 const sub=await stripe.subscriptions.retrieve(subscriptionId,{expand:['items.data.price.product','latest_invoice']});
 const item=sub.items?.data?.[0],price=item?.price,contract=before.contract;
 const customer=await stripe.customers.retrieve(id(sub.customer));
 if(sub.livemode!==false||customer.livemode!==false||customer.deleted||customer.metadata?.tpx_organization!==orgId||customer.metadata?.tpx_owner!==before.org.ownerUid||sub.metadata?.tpx_organization!==orgId||sub.metadata?.tpx_owner!==before.org.ownerUid||sub.items?.has_more||sub.items?.data?.length!==1||item?.quantity!==1||price?.id!==contract.priceId||price.livemode!==false||price.unit_amount!==contract.monthlyCents||price.currency!=='usd'||price.type!=='recurring'||price.billing_scheme!=='per_unit'||price.recurring?.interval!=='month'||price.recurring.interval_count!==1||price.recurring.usage_type!=='licensed'||price.transform_quantity||price.custom_unit_amount||price.product?.active===false||price.product?.livemode!==false||price.product?.metadata?.tpx_organization!==orgId)throw new HttpError(409,'organization-billing-verification-failed');
 let invoice=sub.latest_invoice;if(typeof invoice==='string')invoice=await stripe.invoices.retrieve(invoice);
 const end=item.current_period_end||sub.current_period_end,now=Date.now();
 const riskBlocked=before.binding?.riskBlocked||['charge.dispute.created','radar.early_fraud_warning.created','charge.refunded'].includes(event?.type);
 const active=!riskBlocked&&sub.status==='active'&&!sub.pause_collection&&!sub.pending_update&&Number.isSafeInteger(end)&&end*1000>now&&end*1000<now+40*86400000&&invoice?.livemode===false&&invoice.status==='paid'&&id(invoice.customer)===customer.id&&id(invoice.parent?.subscription_details?.subscription||invoice.subscription)===sub.id&&invoice.currency==='usd'&&invoice.amount_paid>=contract.monthlyCents&&invoice.amount_remaining===0&&!invoice.lines?.has_more&&invoice.lines?.data?.some(l=>id(l.pricing?.price_details?.price||l.price)===price.id);
 return db.runTransaction(async tx=>{
  if(actorUid)await requireSuperAdmin(tx,actorUid);
  const org=await tx.get('organizations/'+orgId),current=await tx.get(contractPath(orgId)),binding=await tx.get('organizations/'+orgId+'/billing/test'),customerBinding=await tx.get('stripeTestOrganizationCustomers/'+customer.id),receipt=event?await tx.get('stripeTestOrganizationEvents/'+event.id):null;
  if(receipt)return {outcome:'duplicate'};
  if(!org||org.ownerUid!==before.org.ownerUid||current?.revision!==contract.revision||binding&&binding.subscriptionId!==sub.id||customerBinding&&customerBinding.organizationId!==orgId)throw new HttpError(409,'organization-billing-conflict');
  const funded=active&&!binding?.riskBlocked;
  const subscription={status:funded?'active':sub.status==='active'?'unpaid':sub.status,plan:'economy',seatCapacity:funded?contract.seats:0,validUntil:funded?new Date(end*1000).toISOString():null};
  tx.set('organizations/'+orgId,{...org,monthlyCents:contract.monthlyCents,subscription,updatedAt:new Date().toISOString()});
  tx.set('organizations/'+orgId+'/billing/test',{subscriptionId:sub.id,customerId:customer.id,contractRevision:contract.revision,riskBlocked:!!(riskBlocked||binding?.riskBlocked),verifiedAt:new Date().toISOString(),mode:'test'});
  tx.set('stripeTestOrganizationCustomers/'+customer.id,{organizationId:orgId,subscriptionId:sub.id});
  if(event)tx.set('stripeTestOrganizationEvents/'+event.id,{organizationId:orgId,outcome:funded?'funded':'unfunded',at:new Date().toISOString()},true);
  audit(tx,actorUid||'stripe-webhook','private-jet-billing-verified',orgId,{seats:subscription.seatCapacity,status:subscription.status,subscriptionId:sub.id});return {outcome:funded?'funded':'unfunded',seatCapacity:subscription.seatCapacity};
 });
}
export async function organizationWebhook(db,event,adapters){
 if(!/^evt_[A-Za-z0-9]+$/.test(event.id||'')||event.livemode!==false||event.account&&event.account!==adapters.config.accountId)throw new HttpError(400,'invalid-test-stripe-event');
 const customer=id(event.data?.object?.customer);if(!customer)return null;
 const binding=await db.runTransaction(tx=>tx.get('stripeTestOrganizationCustomers/'+customer));if(!binding)return null;
 return reconcileOrganization(db,binding.organizationId,binding.subscriptionId,{...adapters,event});
}
export async function createSeatInvitation(db,uid,input){
 const {organizationId,seatId}=input;if(!validId(organizationId)||!/^\S+@\S+\.\S+$/.test(input.email||'')||input.email.length>254||!/^\d{1,5}$/.test(seatId||''))throw new HttpError(400,'invalid-seat-invitation');
 const token=randomBytes(32).toString('hex'),invitationId=hash(token);
 await db.runTransaction(async tx=>{const org=await tx.get('organizations/'+organizationId),member=await tx.get('organizations/'+organizationId+'/members/'+uid);if(!organizationFunded(org)||!member?.active||!['owner','admin'].includes(member.role)||org.subscription?.status!=='active'||Number(seatId)<1||Number(seatId)>org.subscription.seatCapacity||Date.parse(org.subscription.validUntil)<=Date.now())throw new HttpError(403,'organization-access-denied');tx.set('organizationInvitations/'+invitationId,{organizationId,seatId,email:input.email.trim().toLowerCase(),createdBy:uid,status:'pending',expiresAt:Date.now()+7*86400000},true);tx.set('organizations/'+organizationId+'/invitations/'+invitationId,{createdAt:new Date().toISOString()},true);audit(tx,uid,'private-jet-seat-invited',organizationId,{seatId});});
 return {invitation:token};
}
export async function redeemSeatInvitation(db,identity,token){
 if(!/^[a-f0-9]{64}$/.test(token||''))throw new HttpError(400,'invalid-invitation');
 const invitationId=hash(token),invite=await db.runTransaction(tx=>tx.get('organizationInvitations/'+invitationId));if(!invite)throw new HttpError(403,'invitation-unavailable');
 return assignSeat(db,invite.createdBy,{organizationId:invite.organizationId,seatId:invite.seatId,uid:identity.uid},{invitationId,email:identity.email});
}
export async function manageOrganizationMember(db,uid,input){
 const {organizationId,memberUid,operation}=input;if(!validId(organizationId)||!validId(memberUid)||!['release','role'].includes(operation))throw new HttpError(400,'invalid-organization-member');const reason=why(input);
 return db.runTransaction(async tx=>{
  const path='organizations/'+organizationId,org=await tx.get(path),actor=await tx.get(path+'/members/'+uid),member=await tx.get(path+'/members/'+memberUid),seat=member?.seatId?await tx.get(path+'/seats/'+member.seatId):null,user=await tx.get('users/'+memberUid),grant=user?await tx.get('workspaces/'+user.personalWorkspaceId+'/entitlements/current'):null;
  if(!org||org.status!=='active'||!actor?.active||!['owner','admin'].includes(actor.role)||!member)throw new HttpError(403,'organization-access-denied');
  if(operation==='role'&&!organizationFunded(org))throw new HttpError(403,'organization-subscription-required');
  if(operation==='role'){
   if(actor.role!=='owner'||member.role==='owner'||!['admin','member'].includes(input.role)||member.active!==true)throw new HttpError(403,'organization-owner-required');tx.set(path+'/members/'+memberUid,{...member,role:input.role});
  }else{
   if(member.seatId!==input.expectedSeatId||!seat?.active||seat.uid!==memberUid||org.assignedSeats<1)throw new HttpError(409,'seat-conflict');
   tx.set(path+'/seats/'+member.seatId,{...seat,active:false});tx.set(path+'/members/'+memberUid,{...member,seatId:null,active:member.role!=='member'});tx.set(path,{...org,assignedSeats:org.assignedSeats-1});
   if(grant?.source==='organization'&&grant.organizationId===organizationId&&grant.seatId===member.seatId)tx.set('workspaces/'+user.personalWorkspaceId+'/entitlements/current',{...grant,status:'revoked'});
  }
  audit(tx,uid,'private-jet-member-'+operation,organizationId,{memberUid,reason});return {ok:true};
 });
}

export async function seatInvitations(db,uid,organizationId,input){
 if(!validId(organizationId))throw new HttpError(400,'invalid-organization');
 return db.runTransaction(async tx=>{const actor=await tx.get('organizations/'+organizationId+'/members/'+uid);if(!actor?.active||!['owner','admin'].includes(actor.role))throw new HttpError(403,'organization-access-denied');
  if(input){if(!/^[a-f0-9]{64}$/.test(input.invitationId||''))throw new HttpError(400,'invalid-invitation');const reason=why(input),p='organizationInvitations/'+input.invitationId,invite=await tx.get(p);if(!invite||invite.organizationId!==organizationId||invite.status!=='pending')throw new HttpError(409,'invitation-unavailable');tx.set(p,{...invite,status:'revoked'});audit(tx,uid,'private-jet-invitation-revoked',organizationId,{invitationId:input.invitationId,reason});return {revoked:true};}
  const rows=await tx.list('organizations/'+organizationId+'/invitations',{limit:101}),invites=await Promise.all(rows.slice(0,100).map(r=>tx.get('organizationInvitations/'+r.id)));return {items:invites.flatMap((invite,i)=>invite?.organizationId===organizationId?[{...invite,id:rows[i].id}]:[]),truncated:rows.length>100};
 });
}
