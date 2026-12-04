import {createHash,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {HttpError} from './http.js';
import {requireWorkspace,effectiveEntitlements} from './accounts.js';
import {normalizeCustomDomain,domainTxtPrefix} from './domain-names.js';

export const customDomainStates=Object.freeze(['pending','verification_required','connected','failed','disconnected']);
export const customDomainOrigin='https://preview.travelprox.com';
const ttl=24*3600000;
const digest=value=>createHash('sha256').update(value).digest('hex');
export const customDomainId=host=>digest(normalizeCustomDomain(host));
const claimPath=host=>'customDomains/'+customDomainId(host);
const pointerPath=workspace=>'workspaces/'+workspace+'/domains/primary';
const proofHash=(claim,value)=>digest([claim.hostname,claim.workspaceId,claim.ownerUid,value].join('\n'));
const clock=options=>options?.now??Date.now();
async function context(tx,uid,{eligible=false,published=false,now=Date.now()}={}){
  const user=await tx.get('users/'+uid);if(!user)throw new HttpError(404,'account-not-provisioned');
  const workspaceId=user.personalWorkspaceId;await requireWorkspace(tx,uid,workspaceId);
  const entitlements=await effectiveEntitlements(tx,uid,workspaceId,now);
  if(eligible&&(!entitlements.active||!entitlements.customDomain||!['business','first'].includes(entitlements.plan)))throw new HttpError(403,'custom-domain-membership-required');
  const publicationId=workspaceId+'_site',site=await tx.get('published/'+publicationId);
  const available=site?.type==='site'&&site.workspaceId===workspaceId&&site.ownerUid===uid;
  if(published&&!available)throw new HttpError(409,'published-website-required');
  return {workspaceId,publicationId,site:available?site:null,entitlements};
}
function bound(claim,ctx,uid,hostname){
  if(!claim||claim.hostname!==hostname||claim.workspaceId!==ctx.workspaceId||claim.ownerUid!==uid||claim.publicationId!==ctx.publicationId)throw new HttpError(404,'domain-claim-not-found');
}
function currentRevision(claim,revision){if(!Number.isSafeInteger(revision)||revision<1||claim.revision!==revision)throw new HttpError(409,'domain-claim-changed');}
function publicClaim(claim,ctx,now){return claim?{hostname:claim.hostname,status:claim.status,revision:claim.revision,eligible:ctx.entitlements.active&&ctx.entitlements.customDomain===true,publishedUrl:ctx.site?'/p/?id='+ctx.publicationId:null,effectiveConnected:claim.status==='connected'&&!!ctx.site&&ctx.entitlements.active&&ctx.entitlements.customDomain===true&&claim.provider?.validUntil>now,verification:claim.challenge?{recordType:'TXT',recordName:domainTxtPrefix+'.'+claim.hostname,expiresAt:new Date(claim.challenge.expiresAt).toISOString(),expired:claim.challenge.expiresAt<=now,ownershipVerified:!!claim.ownershipVerifiedAt}:null,failure:claim.failure||null}:null;}
function write(tx,claim,action,now){
  tx.set(claimPath(claim.hostname),claim);
  tx.set('workspaces/'+claim.workspaceId+'/domainAudit/'+randomUUID(),{action,hostname:claim.hostname,actorUid:claim.ownerUid,revision:claim.revision,at:new Date(now).toISOString()},true);
}
export async function readCustomDomain(db,uid,options={}){
  const now=clock(options);
  return db.runTransaction(async tx=>{
    const ctx=await context(tx,uid,{now}),pointer=await tx.get(pointerPath(ctx.workspaceId));
    const claim=pointer?await tx.get('customDomains/'+pointer.claimId):null;
    if(pointer){bound(claim,ctx,uid,claim?.hostname);if(pointer.claimId!==customDomainId(claim.hostname))throw new HttpError(409,'domain-pointer-mismatch');}
    return {domain:publicClaim(claim,ctx,now),eligible:ctx.entitlements.active&&ctx.entitlements.customDomain===true,automationEnabled:false};
  });
}
export async function customDomainAction(db,uid,input,options={}){
  if(!input||input.action!=='domain'||!['claim','challenge','disconnect'].includes(input.operation)||Object.keys(input).some(k=>!['action','operation','hostname','revision'].includes(k)))throw new HttpError(400,'invalid-domain-action');
  const hostname=normalizeCustomDomain(input.hostname),now=clock(options);
  return db.runTransaction(async tx=>{
    const ctx=await context(tx,uid,{eligible:input.operation!=='disconnect',published:input.operation!=='disconnect',now});
    const [pointer,claim]=await Promise.all([tx.get(pointerPath(ctx.workspaceId)),tx.get(claimPath(hostname))]);
    if(input.operation==='claim'){
      if(claim&&(claim.workspaceId!==ctx.workspaceId||claim.ownerUid!==uid))throw new HttpError(409,'domain-already-claimed');
      if(pointer&&pointer.claimId!==customDomainId(hostname))throw new HttpError(409,'workspace-domain-already-claimed');
      if(claim){bound(claim,ctx,uid,hostname);if(claim.status!=='disconnected')return {domain:publicClaim(claim,ctx,now)};}
      const next={schemaVersion:1,hostname,workspaceId:ctx.workspaceId,ownerUid:uid,publicationId:ctx.publicationId,status:'pending',revision:(claim?.revision||0)+1,challenge:null,ownershipVerifiedAt:null,provider:claim?.provider||null,failure:null,createdAt:claim?.createdAt||new Date(now).toISOString(),updatedAt:new Date(now).toISOString()};
      write(tx,next,'domain-claimed',now);tx.set(pointerPath(ctx.workspaceId),{claimId:customDomainId(hostname)});
      return {domain:publicClaim(next,ctx,now)};
    }
    bound(claim,ctx,uid,hostname);
    if(pointer?.claimId!==customDomainId(hostname))throw new HttpError(409,'domain-pointer-mismatch');
    if(input.operation==='disconnect'&&claim.status==='disconnected')return {domain:publicClaim(claim,ctx,now)};
    currentRevision(claim,input.revision);
    if(input.operation==='disconnect'){
      const next={...claim,status:'disconnected',challenge:null,ownershipVerifiedAt:null,failure:null,revision:claim.revision+1,updatedAt:new Date(now).toISOString()};
      // Keep the global reservation and any provider metadata for safe CD2 cleanup.
      write(tx,next,'domain-disconnected',now);return {domain:publicClaim(next,ctx,now)};
    }
    if(!['pending','verification_required','failed'].includes(claim.status))throw new HttpError(409,'domain-state-conflict');
    const value='tpx-domain-verification='+randomBytes(32).toString('hex');
    const next={...claim,status:'verification_required',revision:claim.revision+1,challenge:{id:randomUUID(),hash:proofHash(claim,value),issuedAt:now,expiresAt:now+ttl},ownershipVerifiedAt:null,failure:null,updatedAt:new Date(now).toISOString()};
    write(tx,next,'domain-challenge-issued',now);
    return {domain:publicClaim(next,ctx,now),verification:{recordType:'TXT',recordName:domainTxtPrefix+'.'+hostname,recordValue:value,expiresAt:new Date(now+ttl).toISOString()}};
  });
}

// Internal CD2 adapter boundaries. No public route accepts resolvers, provider
// responses, verification flags or the connected state. CD1 has no live adapters.
export async function verifyCustomDomainOwnership(db,uid,{hostname,revision},{resolveTxt,...options}={}){
  if(typeof resolveTxt!=='function')throw new HttpError(503,'domain-verifier-not-configured');
  hostname=normalizeCustomDomain(hostname);const now=clock(options);
  const before=await db.runTransaction(async tx=>{
    const ctx=await context(tx,uid,{eligible:true,published:true,now}),claim=await tx.get(claimPath(hostname));bound(claim,ctx,uid,hostname);currentRevision(claim,revision);
    if(!['verification_required','failed','connected'].includes(claim.status)||!claim.challenge||claim.status!=='connected'&&claim.challenge.expiresAt<=now)throw new HttpError(409,'domain-challenge-expired');return claim;
  });
  let matched=false,failure='txt-not-found';
  try{
    const records=await resolveTxt(domainTxtPrefix+'.'+hostname);
    if(Array.isArray(records)&&records.length<=50)matched=records.some(parts=>{
      if(!Array.isArray(parts)||parts.some(p=>typeof p!=='string'))return false;
      const value=parts.join('');if(value.length>1024)return false;
      return timingSafeEqual(Buffer.from(proofHash(before,value),'hex'),Buffer.from(before.challenge.hash,'hex'));
    });
  }catch{failure='dns-lookup-failed';}
  return db.runTransaction(async tx=>{
    const ctx=await context(tx,uid,{eligible:true,published:true,now:clock(options)}),claim=await tx.get(claimPath(hostname));bound(claim,ctx,uid,hostname);currentRevision(claim,revision);
    if(claim.challenge?.id!==before.challenge.id||claim.status==='disconnected'||claim.status!=='connected'&&claim.challenge.expiresAt<=clock(options))throw new HttpError(409,'domain-claim-changed');
    const next={...claim,status:matched?(claim.status==='connected'?'connected':'verification_required'):'failed',ownershipVerifiedAt:matched?now:null,failure:matched?null:failure,revision:claim.revision+1,updatedAt:new Date(now).toISOString()};
    write(tx,next,matched?'domain-txt-verified':'domain-txt-failed',now);return {domain:publicClaim(next,ctx,now)};
  });
}
export async function verifyCustomDomainProvider(db,uid,{hostname,revision},{verify,projectId,teamId,gitBranch,...options}={}){
  if(process.env.VERCEL_ENV!=='preview'||typeof verify!=='function'||!projectId||!teamId||!gitBranch)throw new HttpError(503,'domain-provider-not-configured');
  hostname=normalizeCustomDomain(hostname);const now=clock(options);
  const before=await db.runTransaction(async tx=>{
    const ctx=await context(tx,uid,{eligible:true,published:true,now}),claim=await tx.get(claimPath(hostname));bound(claim,ctx,uid,hostname);currentRevision(claim,revision);
    if(!['verification_required','connected'].includes(claim.status)||!claim.challenge||!claim.ownershipVerifiedAt||now-claim.ownershipVerifiedAt>600000||claim.status!=='connected'&&claim.challenge.expiresAt<=now)throw new HttpError(409,'domain-ownership-required');return claim;
  });
  const result=await verify({hostname,workspaceId:before.workspaceId,publicationId:before.publicationId,projectId,teamId,gitBranch});
  const observed=Date.parse(result?.observedAt);
  if(!result||result.hostname!==hostname||result.workspaceId!==before.workspaceId||result.publicationId!==before.publicationId||result.projectId!==projectId||result.teamId!==teamId||result.gitBranch!==gitBranch||result.verified!==true||result.configured!==true||result.tlsReady!==true||!Number.isFinite(observed)||observed>now||now-observed>60000)throw new HttpError(409,'domain-provider-not-verified');
  return db.runTransaction(async tx=>{
    const ctx=await context(tx,uid,{eligible:true,published:true,now:clock(options)}),claim=await tx.get(claimPath(hostname));bound(claim,ctx,uid,hostname);currentRevision(claim,revision);
    if(claim.challenge?.id!==before.challenge.id||claim.ownershipVerifiedAt!==before.ownershipVerifiedAt||claim.status==='disconnected')throw new HttpError(409,'domain-claim-changed');
    const next={...claim,status:'connected',provider:{projectId,teamId,gitBranch,verifiedAt:now,validUntil:now+ttl},failure:null,revision:claim.revision+1,updatedAt:new Date(now).toISOString()};
    write(tx,next,'domain-provider-verified',now);return {domain:publicClaim(next,ctx,now)};
  });
}
export async function resolveConnectedCustomDomain(db,hostname,{projectId,teamId,gitBranch,...options}={}){
  hostname=normalizeCustomDomain(hostname);const now=clock(options);
  if(!projectId||!teamId||!gitBranch)return null;
  return db.runTransaction(async tx=>{
    const claim=await tx.get(claimPath(hostname));
    if(!claim||claim.status!=='connected'||!claim.ownershipVerifiedAt||claim.provider?.projectId!==projectId||claim.provider.teamId!==teamId||claim.provider.gitBranch!==gitBranch||!Number.isSafeInteger(claim.provider.validUntil)||claim.provider.validUntil<=now)return null;
    let ctx;try{ctx=await context(tx,claim.ownerUid,{eligible:true,published:true,now});}catch(error){if([403,404,409].includes(error.status))return null;throw error;}
    bound(claim,ctx,claim.ownerUid,hostname);const pointer=await tx.get(pointerPath(ctx.workspaceId));if(pointer?.claimId!==customDomainId(hostname))return null;
    return {publicationId:ctx.publicationId,publishedUrl:'/p/?id='+ctx.publicationId};
  });
}
