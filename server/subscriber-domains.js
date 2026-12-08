import {randomUUID} from 'node:crypto';
import {HttpError} from './http.js';
import {subscriberLabel} from './subdomain-names.js';
import {domainContext,customDomainId,registryHostname,publicClaim,providerLease} from './custom-domains.js';
import {readOnlyDomainAdapters} from './domain-verification.js';
const pointerPath=id=>'workspaces/'+id+'/domains/subscriber';
const claimPath=host=>'customDomains/'+customDomainId(host);
function owned(claim,ctx,uid){if(!claim||claim.kind!=='subscriber'||claim.ownerUid!==uid||claim.workspaceId!==ctx.workspaceId||claim.publicationId!==ctx.publicationId)throw new HttpError(404,'domain-claim-not-found');}
export async function readSubscriberDomain(db,uid){
 return db.runTransaction(async tx=>{
  const ctx=await domainContext(tx,uid),pointer=await tx.get(pointerPath(ctx.workspaceId));
  const claim=pointer?await tx.get('customDomains/'+pointer.claimId):null;
  if(pointer){owned(claim,ctx,uid);if(pointer.claimId!==customDomainId(claim.hostname))throw new HttpError(409,'domain-pointer-mismatch');}
  return {domain:publicClaim(claim,ctx,Date.now()),eligible:ctx.entitlements.active&&ctx.entitlements.funnels>0,publishedUrl:ctx.availablePublicationId?'/p/?id='+ctx.availablePublicationId:null,whiteLabel:ctx.entitlements.whiteLabel===true&&ctx.site?.data?.whiteLabel===true};
 });
}
export async function subscriberDomainAction(db,uid,input,{adapters=readOnlyDomainAdapters(db,process.env,registryHostname),now=Date.now,authorize,onChange,operatorUid=uid}={}){
 if(!input||input.action!=='subdomain'||!['availability','claim','verify','disconnect'].includes(input.operation)||Object.keys(input).some(k=>!['action','operation','label','revision'].includes(k)))throw new HttpError(400,'invalid-domain-action');
 const hostname=subscriberLabel(input.label)+'.travelprox.com',path=claimPath(hostname),token=randomUUID();
 async function load(tx,eligible=true){
  if(authorize)await authorize(tx);
  const ctx=await domainContext(tx,uid,{eligible,published:eligible&&input.operation==='verify',subscriber:true,now:now()}),pointer=await tx.get(pointerPath(ctx.workspaceId)),claim=await tx.get(path);
  return {ctx,pointer,claim};
 }
 const before=await db.runTransaction(async tx=>{
  const {ctx,pointer,claim}=await load(tx,input.operation!=='disconnect');
  if(input.operation==='availability')return {result:{hostname,available:!claim||(claim.ownerUid===uid&&claim.workspaceId===ctx.workspaceId&&claim.kind==='subscriber'),status:claim?'Reserved':'Available'}};
  if(input.operation==='claim'){
   if(claim&&(claim.ownerUid!==uid||claim.workspaceId!==ctx.workspaceId||claim.kind!=='subscriber'))throw new HttpError(409,'subdomain-unavailable');
   if(pointer?.claimId&&pointer.claimId!==customDomainId(hostname))throw new HttpError(409,'workspace-subdomain-already-reserved');
   if(claim&&claim.status!=='disconnected'){owned(claim,ctx,uid);return {result:{domain:publicClaim(claim,ctx,now())}};}
   const next={kind:'subscriber',hostname,ownerUid:uid,workspaceId:ctx.workspaceId,publicationId:ctx.publicationId,status:'pending',revision:(claim?.revision||0)+1,ownershipVerifiedAt:now(),createdAt:claim?.createdAt||new Date(now()).toISOString(),updatedAt:new Date(now()).toISOString()};
   tx.set(path,next);tx.set(pointerPath(ctx.workspaceId),{claimId:customDomainId(hostname)});
   tx.set('workspaces/'+ctx.workspaceId+'/domainAudit/'+token,{actorUid:uid,hostname,action:'subscriber-domain-reserved',at:new Date(now()).toISOString()},true);
   return {result:{domain:publicClaim(next,ctx,now())}};
  }
  owned(claim,ctx,uid);
  if(pointer?.claimId!==customDomainId(hostname))throw new HttpError(409,'domain-pointer-mismatch');
  if(input.operation==='disconnect'&&claim.status==='disconnected')return {result:{domain:publicClaim(claim,ctx,now())}};
  if(!Number.isSafeInteger(input.revision)||input.revision!==claim.revision)throw new HttpError(409,'domain-claim-changed');
  if(input.operation==='disconnect'){
   const next={...claim,status:'disconnected',revision:claim.revision+1,attempt:null,revalidation:null,ownershipVerifiedAt:null};tx.set(path,next);
   tx.set('workspaces/'+ctx.workspaceId+'/domainAudit/'+token,{actorUid:operatorUid,hostname,action:'subscriber-domain-disconnected',revision:next.revision,at:new Date(now()).toISOString()},true);onChange?.(tx,next);
   return {result:{domain:publicClaim(next,ctx,now())}};
  }
  if(claim.status==='disconnected')throw new HttpError(409,'domain-state-conflict');
  if(!adapters)throw new HttpError(503,'domain-verifier-not-configured');
  if(claim.attempt?.expiresAt>now()||claim.attempt?.nextCheckAt>now())throw new HttpError(429,'domain-verification-rate-limited');
  tx.set(path,{...claim,attempt:{token,expiresAt:now()+60000,nextCheckAt:now()+30000}});return claim;
 });
 if(before.result)return before.result;
 let facts,failure=null;
 try{
  facts=await adapters.verifyDomain(hostname,()=>db.runTransaction(async tx=>{
   const {ctx,pointer,claim}=await load(tx);owned(claim,ctx,uid);
   if(pointer?.claimId!==customDomainId(hostname)||claim.revision!==before.revision||claim.status==='disconnected'||claim.attempt?.token!==token||claim.attempt.expiresAt<=now()+3000)throw new HttpError(409,'domain-claim-changed');
  }));
  if(facts.hostname!==hostname||Object.entries(adapters.scope).some(([key,value])=>facts[key]!==value)||!facts.verified||!facts.configured||!facts.tlsReady)failure='platform-domain-not-ready';
  if(!failure)providerLease(facts,adapters.scope,now());
 }catch(error){failure=error.message==='vercel-domain-missing'?'platform-activation-pending':/^(vercel|managed)-[a-z-]+$/.test(error.message)?error.message:'platform-domain-not-ready';facts={retryAfterMs:Math.min(300000,Math.max(30000,error.retryAfterMs||0))};}
 return db.runTransaction(async tx=>{
  const {ctx,pointer,claim}=await load(tx);owned(claim,ctx,uid);
  if(pointer?.claimId!==customDomainId(hostname)||claim.revision!==before.revision||claim.status==='disconnected'||claim.attempt?.token!==token||claim.attempt.expiresAt<=now())throw new HttpError(409,'domain-claim-changed');
  const next={...claim,status:failure?'pending':'connected',revision:claim.revision+1,failure,provider:failure?null:providerLease(facts,adapters.scope,now()),attempt:{token:null,expiresAt:0,nextCheckAt:now()+(facts?.retryAfterMs||30000)},integration:{status:failure?'platform_activation_pending':'connected',vercelVerified:facts?.verified??false,dnsConfigured:facts?.configured??false,tlsReady:facts?.tlsReady??false,checkedAt:new Date(now()).toISOString()}};
  tx.set(path,next);tx.set('workspaces/'+ctx.workspaceId+'/domainAudit/'+token,{actorUid:operatorUid,hostname,action:'subscriber-domain-checked',revision:next.revision,success:!failure,failure,at:new Date(now()).toISOString()},true);onChange?.(tx,next);
  return {domain:publicClaim(next,ctx,now())};
 });
}
