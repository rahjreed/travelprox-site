import {createHash} from 'node:crypto';
import {HttpError} from './http.js';

export const personalWorkspaceId = uid => 'individual-' + createHash('sha256').update(uid).digest('hex');
export const privateJetIncludedPlan = 'economy';
const roles = ['owner','admin','member'];
export const catalog = Object.freeze({
  launch:{monthlyCents:700, funnels:0, customDomain:false, whiteLabel:false},
  economy:{monthlyCents:1900, funnels:2, customDomain:false, whiteLabel:false},
  business:{monthlyCents:3900, funnels:5, customDomain:true, whiteLabel:true},
  first:{monthlyCents:5900, funnels:10, customDomain:true, whiteLabel:true},
  first_arcade:{monthlyCents:9900, funnels:10, customDomain:true, whiteLabel:true,arcadePlus:true}
});
const noAccess = () => ({active:false, plan:null, funnels:0, customDomain:false, whiteLabel:false});

// No trial or paid access on signup. A trusted, audited grant/billing workflow must activate it.
export async function provisionIndividual(db, identity) {
  const id = personalWorkspaceId(identity.uid);
  return db.runTransaction(async tx => {
    const userPath = 'users/' + identity.uid;
    const workspacePath = 'workspaces/' + id;
    const [user, workspace, member, entitlement] = await Promise.all([
      tx.get(userPath), tx.get(workspacePath), tx.get(workspacePath + '/members/' + identity.uid), tx.get(workspacePath + '/entitlements/current')
    ]);
    if (user || workspace || member || entitlement) {
      if (!user || user.personalWorkspaceId !== id || !workspace || workspace.ownerUid !== identity.uid || !member || !entitlement) throw new HttpError(409,'account-requires-repair');
      // Never reactivate a suspended member or overwrite a billing entitlement on retries.
      return {workspaceId:id, created:false};
    }
    const now = new Date().toISOString();
    tx.set(userPath, {uid:identity.uid, email:identity.email, name:identity.name, personalWorkspaceId:id, schemaVersion:1, createdAt:now}, true);
    tx.set(workspacePath, {type:'individual', ownerUid:identity.uid, status:'active', schemaVersion:1, createdAt:now}, true);
    tx.set(workspacePath + '/members/' + identity.uid, {uid:identity.uid, role:'owner', active:true, createdAt:now}, true);
    tx.set(workspacePath + '/entitlements/current', {status:'pending', source:'none', plan:null, validUntil:null, schemaVersion:1, updatedAt:now}, true);
    return {workspaceId:id, created:true};
  });
}

export async function requireWorkspace(tx, uid, id) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw new HttpError(400,'invalid-workspace');
  const [workspace, member, grant] = await Promise.all([
    tx.get('workspaces/' + id), tx.get('workspaces/' + id + '/members/' + uid), tx.get('workspaces/' + id + '/entitlements/current')
  ]);
  if (!workspace || workspace.status !== 'active' || !member || member.active !== true || !roles.includes(member.role)) throw new HttpError(403,'workspace-access-denied');
  // No personal-data route accepts an organization workspace, even for organization admins.
  if (workspace.type !== 'individual' || workspace.ownerUid !== uid) throw new HttpError(403,'workspace-access-denied');
  return {workspace, member, grant};
}

export async function effectiveEntitlements(tx, uid, id, now = Date.now()) {
  const context = await requireWorkspace(tx, uid, id);
  const grant = context.grant;
  const lifetime = grant?.source === 'complimentary' && grant.lifetime === true && grant.validUntil === null;
  if (!grant || grant.status !== 'active' || !Object.hasOwn(catalog,grant.plan) || (!lifetime && (!Number.isFinite(Date.parse(grant.validUntil)) || Date.parse(grant.validUntil) <= now))) return noAccess();
  if (grant.source === 'organization') {
    if (grant.plan !== privateJetIncludedPlan) return noAccess();
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(grant.organizationId || '') || !/^[a-zA-Z0-9_-]{1,100}$/.test(grant.seatId || '')) return noAccess();
    const orgPath = 'organizations/' + grant.organizationId;
    const [org, seat, membership] = await Promise.all([tx.get(orgPath),tx.get(orgPath + '/seats/' + grant.seatId),tx.get(orgPath + '/members/' + uid)]);
    if (!org || org.status !== 'active' || org.subscription?.status !== 'active' || Date.parse(org.subscription.validUntil) <= now || !Number.isFinite(Date.parse(org.subscription.validUntil)) || !seat || seat.active !== true || seat.uid !== uid || seat.workspaceId !== id || !membership || membership.active !== true || membership.seatId !== grant.seatId || org.subscription.plan !== grant.plan || !Number.isSafeInteger(org.subscription.seatCapacity) || Number(grant.seatId)>org.subscription.seatCapacity) return noAccess();
  } else if (!['subscription','complimentary','promotion','affiliate'].includes(grant.source)) return noAccess();
  return {active:true, plan:grant.plan, source:grant.source, lifetime, validUntil:grant.validUntil,organizationId:grant.organizationId||null, ...catalog[grant.plan]};
}

export async function accountSummary(db, uid) {
  return db.runTransaction(async tx => {
    const user = await tx.get('users/' + uid);
    if (!user) throw new HttpError(404,'account-not-provisioned');
    const ownerOrgId='org-'+createHash('sha256').update(uid).digest('hex');
    const [entitlements,admin,ownerOrg,billing]=await Promise.all([
      effectiveEntitlements(tx,uid,user.personalWorkspaceId),
      tx.get('platformAdmins/'+uid),
      tx.get('organizations/'+ownerOrgId),
      tx.get('workspaces/'+user.personalWorkspaceId+'/billing/test')
    ]);
    return {activationPending:entitlements.active&&entitlements.source==='subscription'&&!!billing?.activatedAt&&!billing.welcomeShownAt,workspaceId:user.personalWorkspaceId, organizationId:ownerOrg?.ownerUid===uid?ownerOrgId:entitlements.organizationId,profile:{uid:user.uid,name:user.name,email:user.email,company:user.company||'',objective:user.objective||''},superAdmin:admin?.active === true && admin.role === 'super-admin',entitlements,dashboardUrl:entitlements.active ? '/dashboard/' : '/auth/account/'};
  },{readOnly:true});
}
