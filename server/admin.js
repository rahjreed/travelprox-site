import {randomUUID} from 'node:crypto';
import {HttpError} from './http.js';
import {catalog} from './accounts.js';

export async function requireSuperAdmin(tx, uid) {
  const access = await tx.get('platformAdmins/' + uid);
  if (!access || access.active !== true || access.role !== 'super-admin') throw new HttpError(403,'super-admin-required');
}
export function trustedPreviewOrigin(origin){return origin==='https://preview.travelprox.com'||typeof process.env.VERCEL_URL==='string'&&/^[a-z0-9-]+\.vercel\.app$/i.test(process.env.VERCEL_URL)&&origin==='https://'+process.env.VERCEL_URL;}
export const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
export function audit(tx, uid, action, target, details = {}) {
  tx.set('platformAudit/' + randomUUID(),{actorUid:uid,action,target,details,createdAt:new Date().toISOString()},true);
}
export async function adminDirectory(db, uid, section, after = '') {
  const collections = {
    users:{collection:'users',fields:['uid','email','name','personalWorkspaceId','createdAt']},
    organizations:{collection:'organizations',fields:['name','ownerUid','status','requestedSeats','assignedSeats','monthlyCents','subscription.status','subscription.plan','subscription.seatCapacity','subscription.validUntil','createdAt']},
    posts:{collection:'blogDrafts',fields:['slug','title','excerpt','author','category','status','isPublic','revision','updatedAt']},
    audit:{collection:'platformAudit',fields:['actorUid','action','target','details','createdAt']}
  };
  if (!Object.hasOwn(collections,section) || (after && !validId(after))) throw new HttpError(400,'invalid-section');
  const config = collections[section];
  return db.runTransaction(async tx => {
    await requireSuperAdmin(tx,uid);
    const rows = await tx.list(config.collection,{limit:26,after,fields:config.fields});
    const entries = rows.slice(0,25).map(({id,data}) => ({...data,id}));
    return {entries,next:rows.length > 25 ? entries.at(-1).id : null};
  });
}
export async function adminSession(db, identity) {
  return db.runTransaction(async tx => {
    await requireSuperAdmin(tx,identity.uid);
    return {role:'super-admin',name:identity.name || 'Administrator'};
  });
}
export async function manageGrant(db, uid, input) {
  if (!validId(input.workspaceId) || !['grant','revoke'].includes(input.operation) || typeof input.reason !== 'string' || input.reason.trim().length < 5 || input.reason.length > 300 || !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0) throw new HttpError(400,'invalid-grant');
  const lifetime = input.lifetime === true;
  if (input.operation === 'grant' && (!Object.hasOwn(catalog,input.plan) || !['complimentary','promotion','affiliate'].includes(input.source) || (lifetime ? input.source !== 'complimentary' || input.validUntil !== null : !Number.isFinite(Date.parse(input.validUntil)) || Date.parse(input.validUntil) <= Date.now() || Date.parse(input.validUntil) > Date.now() + 366*86400000))) throw new HttpError(400,'invalid-grant');
  return db.runTransaction(async tx => {
    await requireSuperAdmin(tx,uid);
    const path = 'workspaces/' + input.workspaceId;
    const [workspace,current] = await Promise.all([tx.get(path),tx.get(path + '/entitlements/current')]);
    if (!workspace || workspace.type !== 'individual' || workspace.status !== 'active' || !current) throw new HttpError(404,'workspace-not-found');
    if ((current.revision || 0) !== input.expectedRevision) throw new HttpError(409,'grant-conflict');
    if (['subscription','organization'].includes(current.source)) throw new HttpError(409,'billing-managed-membership');
    const now = new Date().toISOString(), revision = (current.revision || 0) + 1;
    const grant = input.operation === 'grant' ? {status:'active',source:input.source,plan:input.plan,lifetime,validUntil:lifetime ? null : new Date(input.validUntil).toISOString(),schemaVersion:1,revision,updatedAt:now} : {...current,status:'revoked',revision,updatedAt:now};
    tx.set(path + '/entitlements/current',grant);
    audit(tx,uid,'membership-' + input.operation,input.workspaceId,{reason:input.reason.trim(),previousStatus:current.status,plan:grant.plan,source:grant.source,lifetime:grant.lifetime === true,revision});
    return {workspaceId:input.workspaceId,grant};
  });
}
export async function inspectGrant(db,uid,workspaceId) {
  if (!validId(workspaceId)) throw new HttpError(400,'invalid-workspace');
  return db.runTransaction(async tx => {
    await requireSuperAdmin(tx,uid);
    const [workspace,grant] = await Promise.all([tx.get('workspaces/' + workspaceId),tx.get('workspaces/' + workspaceId + '/entitlements/current')]);
    if (!workspace || workspace.type !== 'individual' || !grant) throw new HttpError(404,'workspace-not-found');
    return {workspaceId,ownerUid:workspace.ownerUid,grant:{...grant,revision:grant.revision || 0}};
  });
}
