import {createHash,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {HttpError} from './http.js';
import {effectiveEntitlements} from './accounts.js';
import {normalizeCustomDomain,domainTxtPrefix} from './domain-names.js';
import {isControlledTestHost} from './domain-test-scope.js';
import {requireSuperAdmin,validId} from './admin.js';
import {isSubscriberHostname} from './subdomain-names.js';

export const customDomainStates=Object.freeze(['pending','verification_required','connected','failed','disconnected']);
export const customDomainOrigin='https://preview.travelprox.com';
export const providerLeaseMs=600000;
export function providerLease(facts,scope,now){
  if(facts.tlsReady!==true||!Number.isSafeInteger(facts.tlsExpiresAt)||facts.tlsExpiresAt<=now+providerLeaseMs)throw new HttpError(409,'domain-tls-not-ready');
  return {...scope,schemaVersion:2,verifiedAt:now,validUntil:Math.min(now+providerLeaseMs,facts.tlsExpiresAt-30000),nextCheckAt:now+300000,tlsReady:true,tlsExpiresAt:facts.tlsExpiresAt};
}
const ttl=24*3600000;
const verificationLeaseMs=90000,verificationCooldownMs=30000;
const digest=value=>createHash('sha256').update(value).digest('hex');
export const registryHostname=host=>isSubscriberHostname(host)?host:normalizeCustomDomain(host);
export const customDomainId=host=>digest(registryHostname(host));
const claimPath=host=>'customDomains/'+customDomainId(host);
const pointerPath=workspace=>'workspaces/'+workspace+'/domains/primary';
const proofHash=(claim,value)=>digest([claim.hostname,claim.workspaceId,claim.ownerUid,value].join('\n'));
const clock=options=>options?.now??Date.now();
export async function domainContext(tx,uid,{eligible=false,published=false,subscriber=false,now=Date.now()}={}){
  const user=await tx.get('users/'+uid);if(!user)throw new HttpError(404,'account-not-provisioned');
  const workspaceId=user.personalWorkspaceId;
  if(!validId(workspaceId)||workspaceId.length>100)throw new HttpError(400,'invalid-workspace');
  const [entitlements,site,manifest]=await Promise.all([
    effectiveEntitlements(tx,uid,workspaceId,now),
    tx.get('published/'+workspaceId+'_site'),
    tx.get('workspaces/'+workspaceId+'/publishing/current')
  ]);
  if(eligible&&(!entitlements.active||(subscriber?entitlements.funnels<1:!entitlements.customDomain||!['business','first','first_arcade'].includes(entitlements.plan))))throw new HttpError(403,subscriber?'website-membership-required':'custom-domain-membership-required');
  const publicationId=workspaceId+'_site';
  const available=entitlements.active&&entitlements.funnels>0&&site?.type==='site'&&site.workspaceId===workspaceId&&site.ownerUid===uid&&(!manifest||manifest.publishedIds.slice(0,entitlements.funnels).includes(manifest.rootFunnelId));
  if(published&&!(manifest?entitlements.active&&manifest.publishedIds.slice(0,entitlements.funnels).length>0:available))throw new HttpError(409,'published-website-required');
  const rootSnapshot=available&&site?.funnelId?await tx.get('workspaces/'+workspaceId+'/funnels/'+site.funnelId+'/publications/current'):null;
  const activeIds=manifest&&entitlements.active?manifest.publishedIds.slice(0,entitlements.funnels):[];
  const availablePublicationId=available?publicationId:activeIds[0]?workspaceId+'_f_'+activeIds[0]+'_site':null;
  const landing=available?null:activeIds[0]?await tx.get('workspaces/'+workspaceId+'/funnels/'+activeIds[0]):null;
  const landingPath=available?'/':landing?.ownerUid===uid&&landing.workspaceId===workspaceId?'/'+landing.slug:null;
  return {workspaceId,publicationId,availablePublicationId,landingPath,hasPublished:!!availablePublicationId,site:available?(rootSnapshot?{...site,data:rootSnapshot.website}:site):null,entitlements};
}
const context=domainContext;
function bound(claim,ctx,uid,hostname){
  if(!claim||claim.hostname!==hostname||claim.workspaceId!==ctx.workspaceId||claim.ownerUid!==uid||claim.publicationId!==ctx.publicationId)throw new HttpError(404,'domain-claim-not-found');
}
function currentRevision(claim,revision){if(!Number.isSafeInteger(revision)||revision<1||claim.revision!==revision)throw new HttpError(409,'domain-claim-changed');}
export function publicClaim(claim,ctx,now){
  if(!claim)return null;
  const eligible=ctx.entitlements.active&&(claim.kind==='subscriber'?ctx.entitlements.funnels>0:ctx.entitlements.customDomain===true);
  const processing=claim.attempt?.expiresAt>now;
  const provider=claim.integration;
  const expired=claim.status!=='connected'&&claim.challenge?.expiresAt<=now;
  const showProvider=eligible&&ctx.hasPublished&&claim.ownershipVerifiedAt&&!expired;
  return {
    hostname:claim.hostname,kind:claim.kind||'custom',status:claim.status,revision:claim.revision,eligible,
    publishedUrl:ctx.availablePublicationId?'/p/?id='+ctx.availablePublicationId:null,
    landingPath:ctx.landingPath,
    effectiveConnected:claim.status==='connected'&&ctx.hasPublished&&eligible&&claim.provider?.validUntil>now,
    verification:claim.challenge?{
      recordType:'TXT',recordName:domainTxtPrefix+'.'+claim.hostname,expiresAt:new Date(claim.challenge.expiresAt).toISOString(),
      expired,ownershipVerified:!!claim.ownershipVerifiedAt
    }:null,
    integration:eligible&&claim.status!=='disconnected'?{
      status:processing?'checking':expired?'challenge_expired':provider?.status||(claim.kind==='subscriber'?'platform_activation_pending':claim.challenge?'txt_required':'challenge_required'),
      nextCheckAt:claim.attempt?.nextCheckAt>now?new Date(claim.attempt.nextCheckAt).toISOString():null,
      vercelVerified:showProvider?provider?.vercelVerified??null:null,
      dnsConfigured:showProvider?provider?.dnsConfigured??null:null,
      tlsReady:showProvider?provider?.tlsReady??null:null,
      ownershipRecords:showProvider?provider?.ownershipRecords||[]:[],
      dnsRecords:showProvider?provider?.dnsRecords||[]:[],
      checkedAt:provider?.checkedAt||null
    }:null,
    failure:claim.failure||null
  };
}
function write(tx,claim,action,now,actorUid=claim.ownerUid){
  tx.set(claimPath(claim.hostname),claim);
  tx.set('workspaces/'+claim.workspaceId+'/domainAudit/'+randomUUID(),{action,hostname:claim.hostname,actorUid,revision:claim.revision,status:claim.status,failure:claim.failure||null,at:new Date(now).toISOString()},true);
}
export async function readCustomDomain(db,uid,options={}){
  const now=clock(options);
  return db.runTransaction(async tx=>{
    const ctx=await context(tx,uid,{now}),pointer=await tx.get(pointerPath(ctx.workspaceId));
    const claim=pointer?await tx.get('customDomains/'+pointer.claimId):null;
    if(pointer){bound(claim,ctx,uid,claim?.hostname);if(pointer.claimId!==customDomainId(claim.hostname))throw new HttpError(409,'domain-pointer-mismatch');}
    return {domain:publicClaim(claim,ctx,now),eligible:ctx.entitlements.active&&ctx.entitlements.customDomain===true,automationEnabled:options.automationEnabled===true};
  });
}
export async function customDomainAction(db,uid,input,options={}){
  if(!input||input.action!=='domain'||!['claim','challenge','disconnect','verify'].includes(input.operation)||Object.keys(input).some(k=>!['action','operation','hostname','revision'].includes(k)))throw new HttpError(400,'invalid-domain-action');
  const hostname=normalizeCustomDomain(input.hostname),now=clock(options);
  if(isControlledTestHost(hostname))await db.runTransaction(tx=>requireSuperAdmin(tx,options.operatorUid||uid));
  if(input.operation==='verify')return verifyCustomDomain(db,uid,hostname,input.revision,options);
  return db.runTransaction(async tx=>{
    if(options.authorize)await options.authorize(tx);
    const ctx=await context(tx,uid,{eligible:input.operation!=='disconnect',published:input.operation!=='disconnect'&&input.operation!=='claim',now});
    const [pointer,claim]=await Promise.all([tx.get(pointerPath(ctx.workspaceId)),tx.get(claimPath(hostname))]);
    if(input.operation==='claim'){
      if(claim&&(claim.workspaceId!==ctx.workspaceId||claim.ownerUid!==uid))throw new HttpError(409,'domain-already-claimed');
      if(pointer&&pointer.claimId!==customDomainId(hostname))throw new HttpError(409,'workspace-domain-already-claimed');
      if(claim){bound(claim,ctx,uid,hostname);if(claim.status!=='disconnected')return {domain:publicClaim(claim,ctx,now)};}
      const next={schemaVersion:1,hostname,workspaceId:ctx.workspaceId,ownerUid:uid,publicationId:ctx.publicationId,status:'pending',revision:(claim?.revision||0)+1,challenge:null,ownershipVerifiedAt:null,provider:claim?.provider||null,attempt:claim?.attempt||null,integration:null,failure:null,createdAt:claim?.createdAt||new Date(now).toISOString(),updatedAt:new Date(now).toISOString()};
      write(tx,next,'domain-claimed',now);tx.set(pointerPath(ctx.workspaceId),{claimId:customDomainId(hostname)});
      return {domain:publicClaim(next,ctx,now)};
    }
    bound(claim,ctx,uid,hostname);
    if(pointer?.claimId!==customDomainId(hostname))throw new HttpError(409,'domain-pointer-mismatch');
    if(input.operation==='disconnect'&&claim.status==='disconnected')return {domain:publicClaim(claim,ctx,now)};
    currentRevision(claim,input.revision);
    if(input.operation!=='disconnect'&&claim.attempt?.expiresAt>now)throw new HttpError(409,'domain-verification-in-progress');
    if(input.operation==='disconnect'){
      const next={...claim,status:'disconnected',challenge:null,ownershipVerifiedAt:null,failure:null,attempt:null,revalidation:null,revision:claim.revision+1,updatedAt:new Date(now).toISOString()};
      // Keep the global reservation and any provider metadata for safe CD2 cleanup.
      write(tx,next,'domain-disconnected',now,options.operatorUid);options.onChange?.(tx,next);return {domain:publicClaim(next,ctx,now)};
    }
    if(!['pending','verification_required','failed'].includes(claim.status))throw new HttpError(409,'domain-state-conflict');
    const value='tpx-domain-verification='+randomBytes(32).toString('hex');
    const next={...claim,status:'verification_required',revision:claim.revision+1,challenge:{id:randomUUID(),hash:proofHash(claim,value),issuedAt:now,expiresAt:now+ttl},ownershipVerifiedAt:null,integration:null,failure:null,updatedAt:new Date(now).toISOString()};
    write(tx,next,'domain-challenge-issued',now);
    return {domain:publicClaim(next,ctx,now),verification:{recordType:'TXT',recordName:domainTxtPrefix+'.'+hostname,recordValue:value,expiresAt:new Date(now+ttl).toISOString()}};
  });
}

function canCheckProof(claim,now){
  return ['verification_required','failed','connected'].includes(claim.status)&&claim.challenge&&
    (claim.status==='connected'||claim.challenge.expiresAt>now);
}
export async function checkProof(claim,resolveTxt){
  try{
    const records=await resolveTxt(domainTxtPrefix+'.'+claim.hostname);
    if(!Array.isArray(records)||records.length>50)return 'dns-lookup-failed';
    const expected=Buffer.from(claim.challenge.hash,'hex');
    const matched=records.some(parts=>{
      if(!Array.isArray(parts)||parts.length>50||parts.some(part=>typeof part!=='string'||part.length>1024))return false;
      const value=parts.join('');
      return value.length<=1024&&timingSafeEqual(Buffer.from(proofHash(claim,value),'hex'),expected);
    });
    return matched?null:'txt-not-found';
  }catch{return 'dns-lookup-failed';}
}

async function verifyCustomDomain(db,uid,hostname,revision,options){
  const {automation}=options;
  if(!automation?.resolveTxt||!automation.verifyDomain)throw new HttpError(503,'domain-automation-not-configured');
  const token=randomUUID();
  const path=claimPath(hostname);
  async function load(tx){
    if(options.authorize)await options.authorize(tx);
    const now=clock(options);
    if(isControlledTestHost(hostname))await requireSuperAdmin(tx,options.operatorUid||uid);
    const ctx=await context(tx,uid,{eligible:true,published:true,now});
    const [pointer,claim]=await Promise.all([tx.get(pointerPath(ctx.workspaceId)),tx.get(path)]);
    bound(claim,ctx,uid,hostname);
    if(pointer?.claimId!==customDomainId(hostname))throw new HttpError(409,'domain-pointer-mismatch');
    currentRevision(claim,revision);
    if(claim.status==='connected')throw new HttpError(409,'domain-state-conflict');
    if(!canCheckProof(claim,now))throw new HttpError(409,'domain-challenge-expired');
    return {ctx,claim,now};
  }
  const before=await db.runTransaction(async tx=>{
    const {claim,now}=await load(tx);
    if(claim.attempt?.expiresAt>now)throw new HttpError(409,'domain-verification-in-progress');
    if(claim.attempt?.nextCheckAt>now)throw new HttpError(429,'domain-verification-rate-limited');
    tx.set(path,{...claim,attempt:{token,expiresAt:now+verificationLeaseMs,nextCheckAt:now+verificationCooldownMs}});
    return claim;
  });
  async function checkLease(tx){
    const state=await load(tx);
    if(state.claim.challenge.id!==before.challenge.id||state.claim.attempt?.token!==token||
      state.claim.attempt.expiresAt<=state.now)throw new HttpError(409,'domain-claim-changed');
    return state;
  }
  const beforeMutation=()=>db.runTransaction(async tx=>{
    const {claim,now}=await checkLease(tx);
    // Leave room for the timed provider call before either guard expires.
    if(Math.min(claim.attempt.expiresAt,claim.challenge.expiresAt)-now<3000)throw new HttpError(409,'domain-claim-changed');
  });
  let completed=false;
  try{
    const failure=await checkProof(before,automation.resolveTxt);
    const ownershipVerifiedAt=failure?null:clock(options);
    let provider=null,providerFailure=null,retryAfterMs=verificationCooldownMs;
    if(!failure){
      await beforeMutation();
      try{
        provider=await automation.verifyDomain(hostname,beforeMutation);
        const {projectId,teamId,gitBranch}=automation.scope;
        if(provider?.hostname!==hostname||provider.projectId!==projectId||provider.teamId!==teamId||provider.gitBranch!==gitBranch||
          typeof provider.verified!=='boolean'||typeof provider.configured!=='boolean'){
          throw new HttpError(409,'vercel-domain-scope-mismatch');
        }
      }catch(error){
        if(!/^vercel-[a-z-]+$/.test(error.message))throw error;
        provider=null;
        providerFailure=error.message;
        if(Number.isSafeInteger(error.retryAfterMs))retryAfterMs=Math.max(retryAfterMs,error.retryAfterMs);
      }
    }
    const result=await db.runTransaction(async tx=>{
      const {ctx,claim,now}=await checkLease(tx);
      const checkedAt=new Date(now).toISOString();
      const status=failure?(failure==='txt-not-found'?'txt_required':'verification_failed'):
        providerFailure?'verification_failed':
        !provider.verified?'vercel_ownership_required':
        !provider.configured?'dns_configuration_required':provider.tlsReady===true?'connected':provider.tlsReady===false?'tls_required':'provider_verified';
      const integration={status,checkedAt,scope:provider?automation.scope:null,vercelVerified:provider?.verified??null,
        dnsConfigured:provider?.configured??null,tlsReady:provider?.tlsReady??null,ownershipRecords:provider?.ownershipRecords||[],dnsRecords:(provider?.records||[]).map(record=>({...record,name:hostname}))};
      const next={...claim,status:status==='connected'?'connected':status==='verification_failed'?'failed':'verification_required',
        provider:status==='connected'?providerLease(provider,automation.scope,now):claim.provider,
        ownershipVerifiedAt,integration,
        failure:failure||providerFailure||(status==='vercel_ownership_required'&&!integration.ownershipRecords.length?'vercel-verification-record-unavailable':null),
        attempt:{token:null,expiresAt:0,nextCheckAt:now+retryAfterMs},
        revision:claim.revision+1,updatedAt:checkedAt};
      write(tx,next,'domain-verification-checked',now,options.operatorUid);options.onChange?.(tx,next);
      return {domain:publicClaim(next,ctx,now)};
    });
    completed=true;
    return result;
  }finally{
    if(!completed)await db.runTransaction(async tx=>{
      const claim=await tx.get(path);
      if(claim?.attempt?.token===token)tx.set(path,{...claim,attempt:{...claim.attempt,token:null,expiresAt:0}});
    }).catch(()=>{}); // The lease expires if cleanup is temporarily unavailable.
  }
}

// Existing internal CD1 boundaries remain available for the later connection phase.
export async function verifyCustomDomainOwnership(db,uid,{hostname,revision},{resolveTxt,...options}={}){
  if(typeof resolveTxt!=='function')throw new HttpError(503,'domain-verifier-not-configured');
  hostname=normalizeCustomDomain(hostname);const now=clock(options);
  const before=await db.runTransaction(async tx=>{
    const ctx=await context(tx,uid,{eligible:true,published:true,now}),claim=await tx.get(claimPath(hostname));bound(claim,ctx,uid,hostname);currentRevision(claim,revision);
    if(claim.attempt?.expiresAt>now)throw new HttpError(409,'domain-verification-in-progress');
    if(!canCheckProof(claim,now))throw new HttpError(409,'domain-challenge-expired');return claim;
  });
  const failure=await checkProof(before,resolveTxt),matched=!failure;
  return db.runTransaction(async tx=>{
    const ctx=await context(tx,uid,{eligible:true,published:true,now:clock(options)}),claim=await tx.get(claimPath(hostname));bound(claim,ctx,uid,hostname);currentRevision(claim,revision);
    if(claim.attempt?.expiresAt>clock(options)||claim.challenge?.id!==before.challenge.id||claim.status==='disconnected'||claim.status!=='connected'&&claim.challenge.expiresAt<=clock(options))throw new HttpError(409,'domain-claim-changed');
    const next={...claim,status:matched?(claim.status==='connected'?'connected':'verification_required'):'failed',ownershipVerifiedAt:matched?now:null,failure:matched?null:failure,revision:claim.revision+1,updatedAt:new Date(now).toISOString()};
    write(tx,next,matched?'domain-txt-verified':'domain-txt-failed',now);return {domain:publicClaim(next,ctx,now)};
  });
}
export async function verifyCustomDomainProvider(db,uid,{hostname,revision},{verify,projectId,teamId,gitBranch,...options}={}){
  if(process.env.VERCEL_ENV!=='preview'||typeof verify!=='function'||!projectId||!teamId||!gitBranch)throw new HttpError(503,'domain-provider-not-configured');
  hostname=normalizeCustomDomain(hostname);const now=clock(options);
  const before=await db.runTransaction(async tx=>{
    const ctx=await context(tx,uid,{eligible:true,published:true,now}),claim=await tx.get(claimPath(hostname));bound(claim,ctx,uid,hostname);currentRevision(claim,revision);
    if(claim.attempt?.expiresAt>now)throw new HttpError(409,'domain-verification-in-progress');
    if(!['verification_required','connected'].includes(claim.status)||!claim.challenge||!claim.ownershipVerifiedAt||now-claim.ownershipVerifiedAt>600000||claim.status!=='connected'&&claim.challenge.expiresAt<=now)throw new HttpError(409,'domain-ownership-required');return claim;
  });
  const result=await verify({hostname,workspaceId:before.workspaceId,publicationId:before.publicationId,projectId,teamId,gitBranch});
  const observed=Date.parse(result?.observedAt);
  if(!result||result.hostname!==hostname||result.workspaceId!==before.workspaceId||result.publicationId!==before.publicationId||result.projectId!==projectId||result.teamId!==teamId||result.gitBranch!==gitBranch||result.verified!==true||result.configured!==true||result.tlsReady!==true||!Number.isFinite(observed)||observed>now||now-observed>60000)throw new HttpError(409,'domain-provider-not-verified');
  return db.runTransaction(async tx=>{
    const ctx=await context(tx,uid,{eligible:true,published:true,now:clock(options)}),claim=await tx.get(claimPath(hostname));bound(claim,ctx,uid,hostname);currentRevision(claim,revision);
    if(claim.attempt?.expiresAt>clock(options)||claim.challenge?.id!==before.challenge.id||claim.ownershipVerifiedAt!==before.ownershipVerifiedAt||claim.status==='disconnected')throw new HttpError(409,'domain-claim-changed');
    const next={...claim,status:'connected',provider:{projectId,teamId,gitBranch,verifiedAt:now,validUntil:now+ttl},failure:null,revision:claim.revision+1,updatedAt:new Date(now).toISOString()};
    write(tx,next,'domain-provider-verified',now);return {domain:publicClaim(next,ctx,now)};
  });
}
export async function resolveConnectedCustomDomain(db,hostname,{projectId,teamId,gitBranch,...options}={}){
  return db.runTransaction(async tx=>{
    const result=await resolveConnectedCustomDomainTx(tx,hostname,{projectId,teamId,gitBranch,...options});
    return result?{publicationId:result.publicationId,publishedUrl:result.publishedUrl}:null;
  });
}
// Public reads/writes can bind host and publication in the same transaction.
export async function resolveConnectedCustomDomainTx(tx,hostname,{projectId,teamId,gitBranch,allowExpiredProvider=false,...options}={}){
  hostname=registryHostname(hostname);const now=clock(options);
  if(!projectId||!teamId||!gitBranch)return null;
    const claim=await tx.get(claimPath(hostname));
    const subscriber=isSubscriberHostname(hostname);
    if(subscriber!==(claim?.kind==='subscriber'))return null;
    if(!claim||claim.status!=='connected'||!claim.ownershipVerifiedAt||claim.provider?.projectId!==projectId||claim.provider.teamId!==teamId||claim.provider.gitBranch!==gitBranch||!Number.isSafeInteger(claim.provider.validUntil)||(!allowExpiredProvider&&claim.provider.validUntil<=now))return null;
    if(!allowExpiredProvider&&claim.provider.schemaVersion===2&&(claim.provider.tlsReady!==true||claim.provider.tlsExpiresAt<=now))return null;
    let ctx;try{ctx=await context(tx,claim.ownerUid,{eligible:true,published:true,subscriber,now});}catch(error){if([403,404,409].includes(error.status))return null;throw error;}
    bound(claim,ctx,claim.ownerUid,hostname);const pointer=await tx.get(subscriber?'workspaces/'+ctx.workspaceId+'/domains/subscriber':pointerPath(ctx.workspaceId));if(pointer?.claimId!==customDomainId(hostname))return null;
    return {publicationId:ctx.publicationId,publishedUrl:'/p/?id='+ctx.publicationId,workspaceId:ctx.workspaceId,ownerUid:claim.ownerUid};
}
