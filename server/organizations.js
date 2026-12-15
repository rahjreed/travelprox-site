import {createHash, randomUUID} from 'node:crypto';
import {HttpError} from './http.js';
import {personalWorkspaceId, privateJetIncludedPlan} from './accounts.js';
import {validateQuizzes} from './member.js';

export const organizationPrices = Object.freeze({50:75000,100:100000});
const organizationId = uid => 'org-' + createHash('sha256').update(uid).digest('hex');
const timestamp = () => new Date().toISOString();

// One initial organization per owner. Additional/custom organizations require a future admin workflow.
export async function provisionOrganization(db, actor, input) {
  if (typeof input.name !== 'string' || !input.name.trim() || input.name.length > 100 || !Number.isSafeInteger(input.seats)||input.seats<1||input.seats>10000) throw new HttpError(400,'invalid-organization');
  const id = organizationId(actor.uid), path = 'organizations/' + id;
  return db.runTransaction(async tx => {
    const [user, org, member] = await Promise.all([tx.get('users/' + actor.uid),tx.get(path),tx.get(path + '/members/' + actor.uid)]);
    if (!user) throw new HttpError(409,'provision-account-first');
    if (org) {
      if (org.ownerUid !== actor.uid || !member || member.role !== 'owner' || member.active !== true) throw new HttpError(403,'organization-access-denied');
      return {organizationId:id, created:false};
    }
    if (member) throw new HttpError(409,'organization-requires-repair');
    const now = timestamp();
    tx.set(path,{type:'private-jet', name:input.name.trim(),ownerUid:actor.uid,status:'active',requestedSeats:input.seats,monthlyCents:organizationPrices[input.seats]??null,assignedSeats:0,branding:{},subscription:{status:'pending',plan:privateJetIncludedPlan,seatCapacity:0,validUntil:null},schemaVersion:1,createdAt:now},true);
    tx.set(path + '/members/' + actor.uid,{uid:actor.uid,role:'owner',active:true,seatId:null,createdAt:now},true);
    tx.set(path + '/audit/' + randomUUID(),{action:'organization-created',actorUid:actor.uid,createdAt:now},true);
    return {organizationId:id,created:true};
  });
}

export function organizationFunded(org, now=Date.now()) {
  const sub=org?.subscription;
  return org?.status==='active'&&sub?.status==='active'&&sub.plan===privateJetIncludedPlan&&Number.isSafeInteger(sub.seatCapacity)&&sub.seatCapacity>0&&Number.isFinite(Date.parse(sub.validUntil))&&Date.parse(sub.validUntil)>now;
}

export async function organizationSummary(db, uid, id) {
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id || '')) throw new HttpError(400,'invalid-organization');
  return db.runTransaction(async tx => {
    const [org, member] = await Promise.all([tx.get('organizations/' + id),tx.get('organizations/' + id + '/members/' + uid)]);
    if (!org || org.status !== 'active' || !member || member.active !== true) throw new HttpError(403,'organization-access-denied');
    return {organizationId:id,name:org.name,branding:org.branding,role:member.role,subscriptionStatus:org.subscription.status,managementActive:organizationFunded(org),seatCapacity:org.subscription.seatCapacity,assignedSeats:org.assignedSeats};
  });
}

export async function organizationTools(db,uid,id,input) {
  if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(id))throw new HttpError(400,'invalid-organization');
  return db.runTransaction(async tx=>{
    const path='organizations/'+id,[org,member]=await Promise.all([tx.get(path),tx.get(path+'/members/'+uid)]);
    if(!org||org.status!=='active'||!member?.active)throw new HttpError(403,'organization-access-denied');
    if(!organizationFunded(org))throw new HttpError(403,'organization-subscription-required');
    if(!input)return {branding:org.branding,sharedTemplates:org.sharedTemplates||[],role:member.role};
    if(!['owner','admin'].includes(member.role))throw new HttpError(403,'organization-access-denied');
    if(input.action==='roster'){const rows=await tx.list(path+'/members',{limit:50,fields:['uid','role','active','seatId']});return {members:rows.map(row=>row.data)};}
    if(input.action==='branding'){
      const data=input.branding;
      if(!data||Object.keys(data).some(key=>!['brandName','tagline','primary','accent','logoUrl'].includes(key))||typeof data.brandName!=='string'||data.brandName.length>100||typeof data.tagline!=='string'||data.tagline.length>200||!/^#[a-f0-9]{6}$/i.test(data.primary)||!/^#[a-f0-9]{6}$/i.test(data.accent)||typeof data.logoUrl!=='string'||data.logoUrl.length>2000||(data.logoUrl&&!/^https:\/\//.test(data.logoUrl)))throw new HttpError(400,'invalid-branding');
      tx.set(path,{...org,branding:data,updatedAt:timestamp()});
    }else if(input.action==='templates') {validateQuizzes(input.templates,10);tx.set(path,{...org,sharedTemplates:input.templates,updatedAt:timestamp()});}
    else throw new HttpError(400,'invalid-action');
    tx.set(path+'/audit/'+randomUUID(),{action:'organization-'+input.action,actorUid:uid,createdAt:timestamp()},true);return {ok:true};
  });
}

// A seat sponsors the member's personal workspace. Organization membership never grants access to its leads.
export async function assignSeat(db, actorUid, {organizationId:id, seatId, uid}, invitation) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(id) || typeof seatId !== 'string' || !/^[1-9][0-9]{0,4}$/.test(seatId) || typeof uid !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) throw new HttpError(400,'invalid-seat');
  const path = 'organizations/' + id;
  return db.runTransaction(async tx => {
    const [org, actor, seat] = await Promise.all([tx.get(path),tx.get(path + '/members/' + actorUid),tx.get(path + '/seats/' + seatId)]);
    if (!org || org.status !== 'active' || !actor || actor.active !== true || !['owner','admin'].includes(actor.role)) throw new HttpError(403,'organization-access-denied');
    const invite=invitation?await tx.get('organizationInvitations/'+invitation.invitationId):null;
    if(invitation&&(!invite||invite.createdBy!==actorUid||invite.organizationId!==id||invite.seatId!==seatId||invite.email!==invitation.email?.toLowerCase()||invite.expiresAt<=Date.now()||invite.status!=='pending'&&!(invite.status==='redeemed'&&invite.redeemedBy===uid)))throw new HttpError(403,'invitation-unavailable');
    if(invite?.status==='redeemed')return {organizationId:id,seatId,uid,changed:false};
    const subscription = org.subscription;
    if (subscription?.status !== 'active' || subscription.plan !== privateJetIncludedPlan || !Number.isInteger(subscription.seatCapacity) || Number(seatId) > subscription.seatCapacity || !Number.isFinite(Date.parse(subscription.validUntil)) || Date.parse(subscription.validUntil) <= Date.now()) throw new HttpError(403,'organization-subscription-required');
    const workspaceId = personalWorkspaceId(uid), workspacePath = 'workspaces/' + workspaceId;
    const previousUid = seat?.active ? seat.uid : null;
    const [user, workspace, membership, grant, targetMember, previousMember, previousGrant] = await Promise.all([
      tx.get('users/' + uid),tx.get(workspacePath),tx.get(workspacePath + '/members/' + uid),tx.get(workspacePath + '/entitlements/current'),tx.get(path + '/members/' + uid),
      previousUid && previousUid !== uid ? tx.get(path + '/members/' + previousUid) : null,
      previousUid && previousUid !== uid ? tx.get('workspaces/' + personalWorkspaceId(previousUid) + '/entitlements/current') : null
    ]);
    if (!user || user.personalWorkspaceId !== workspaceId || !workspace || workspace.status !== 'active' || workspace.ownerUid !== uid || !membership?.active || !grant) throw new HttpError(409,'member-account-required');
    if (targetMember?.seatId && targetMember.seatId !== seatId) throw new HttpError(409,'member-already-seated');
    if (grant.status === 'active' && !(grant.source === 'organization' && grant.organizationId === id && grant.seatId === seatId)) throw new HttpError(409,'existing-membership-conflict');
    if (seat?.active && seat.uid === uid){if(invite)tx.set('organizationInvitations/'+invitation.invitationId,{...invite,status:'redeemed',redeemedBy:uid});return {organizationId:id,seatId,uid,changed:false};}
    const assignedSeats = org.assignedSeats + (previousUid ? 0 : 1);
    if (!Number.isSafeInteger(assignedSeats) || assignedSeats < 1 || assignedSeats > subscription.seatCapacity) throw new HttpError(409,'seat-capacity-reached');
    const now = timestamp();
    if(invite)tx.set('organizationInvitations/'+invitation.invitationId,{...invite,status:'redeemed',redeemedBy:uid});
    if (previousUid && previousUid !== uid) {
      if (previousMember) tx.set(path + '/members/' + previousUid,{...previousMember,active:['owner','admin'].includes(previousMember.role),seatId:null,updatedAt:now});
      if (previousGrant?.source === 'organization' && previousGrant.organizationId === id && previousGrant.seatId === seatId) tx.set('workspaces/' + personalWorkspaceId(previousUid) + '/entitlements/current',{...previousGrant,status:'revoked',updatedAt:now});
    }
    tx.set(path,{...org,assignedSeats,updatedAt:now});
    tx.set(path + '/seats/' + seatId,{uid,workspaceId,active:true,updatedAt:now});
    tx.set(path + '/members/' + uid,{...(targetMember || {}),uid,role:targetMember?.active === true ? targetMember.role : 'member',active:true,seatId,updatedAt:now});
    tx.set(workspacePath + '/entitlements/current',{status:'active',source:'organization',plan:subscription.plan,organizationId:id,seatId,validUntil:subscription.validUntil,schemaVersion:1,updatedAt:now});
    tx.set(path + '/audit/' + randomUUID(),{action:'seat-assigned',actorUid,uid,previousUid,seatId,createdAt:now},true);
    return {organizationId:id,seatId,uid,changed:true};
  });
}
