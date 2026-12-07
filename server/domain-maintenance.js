import {randomUUID} from 'node:crypto';
import {integrationConfig,integrationAccessToken,rejectIntegrationToken} from './vercel-integration.js';
import {vercelDomainAdapter,trustedTxtResolver} from './domain-verification.js';
import {customDomainId,checkProof,providerLease,resolveConnectedCustomDomainTx,registryHostname} from './custom-domains.js';
import {customRoutingScope} from './domain-hosts.js';

// Traffic-driven periodic checks avoid paid scheduling and Preview cron limits.
// Inactive domains need no background work: their routing lease simply expires.
export async function ensureDomainFresh(db,hostname,{env=process.env,now=Date.now,verify,resolveTxt}={}){
  const scope=customRoutingScope(env),auth=integrationConfig(env);
  if(!scope)return false;
  const path='customDomains/'+customDomainId(hostname),current=await db.get(path),at=now();
  if(!current||current.status!=='connected')return false;
  if(current.provider?.schemaVersion===2&&current.provider.tlsReady===true&&current.provider.tlsExpiresAt>at&&current.provider.nextCheckAt>at&&current.provider.validUntil>at)return true;
  if(!auth&&!verify)return false;
  const token=randomUUID();
  const claim=await db.runTransaction(async tx=>{
    const candidate=await tx.get(path);
    if(!await resolveConnectedCustomDomainTx(tx,hostname,{...scope,allowExpiredProvider:true,now:now()}))return null;
    if(candidate.revalidation?.leaseUntil>now()||candidate.revalidation?.retryAt>now())return null;
    if(candidate.provider?.schemaVersion===2&&candidate.provider.nextCheckAt>now()&&candidate.provider.validUntil>now())return null;
    tx.set(path,{...candidate,revalidation:{...candidate.revalidation,token,leaseUntil:now()+60000}});return candidate;
  });
  if(!claim)return current.provider?.schemaVersion===2&&current.provider.validUntil>now();
  const adapter=verify||vercelDomainAdapter({...scope,getAccessToken:()=>integrationAccessToken(db,auth),rejectAccessToken:t=>rejectIntegrationToken(db,auth,t)},fetch,{readOnly:true,allowWildcard:true,normalizeHost:registryHostname});
  let facts,failure=null;
  try{
    failure=claim.kind==='subscriber'?null:await checkProof(claim,resolveTxt||trustedTxtResolver());
    if(!failure){facts=await adapter(hostname,()=>{throw new Error('read-only-revalidation');});
      if(facts.hostname!==hostname||Object.entries(scope).some(([key,value])=>facts[key]!==value)||facts.verified!==true||facts.configured!==true)failure='vercel-domain-invalid';
      else if(facts.tlsReady!==true)failure=facts.failure||'tls-not-ready';
      else providerLease(facts,scope,now());
    }
  }catch(error){failure=/^(vercel|tls|dns|domain)-[a-z-]+$/.test(error.message)?error.message:'vercel-unavailable';}
  await db.runTransaction(async tx=>{
    const latest=await tx.get(path);
    if(!latest||latest.status!=='connected'||latest.revalidation?.token!==token||latest.revalidation.leaseUntil<=now()||latest.revision!==claim.revision||latest.challenge?.id!==claim.challenge?.id)return;
    if(!await resolveConnectedCustomDomainTx(tx,hostname,{...scope,allowExpiredProvider:true,now:now()}))return;
    const failures=failure?Math.min((latest.revalidation?.failures||0)+1,5):0;
    const invalid=['txt-not-found','vercel-domain-missing','vercel-domain-invalid','vercel-domain-scope-mismatch','tls-address-rejected'].includes(failure);
    tx.set(path,{...latest,status:invalid?'failed':'connected',ownershipVerifiedAt:invalid?null:latest.ownershipVerifiedAt,
      provider:failure?{...latest.provider,validUntil:0}:providerLease(facts,scope,now()),failure,
      revalidation:{token:null,leaseUntil:0,failures,retryAt:failure?now()+Math.min(30000*2**(failures-1),300000):0},
      integration:{...latest.integration,status:failure?'verification_failed':'connected',tlsReady:!failure,checkedAt:new Date(now()).toISOString()}});
  });
  const latest=await db.get(path);return latest?.status==='connected'&&latest.provider?.schemaVersion===2&&latest.provider.validUntil>now();
}
