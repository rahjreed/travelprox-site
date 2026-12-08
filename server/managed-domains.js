import {HttpError} from './http.js';
import {customRoutingScope} from './domain-hosts.js';
import {registryHostname,customDomainAction,readCustomDomain} from './custom-domains.js';
import {subscriberDomainAction,readSubscriberDomain} from './subscriber-domains.js';
import {integrationConfig,integrationAccessToken,rejectIntegrationToken} from './vercel-integration.js';
import {vercelDomainAdapter,trustedTxtResolver} from './domain-verification.js';
export const managedControlPath='platformDomainControls/managed';
export function managedScope(env=process.env,now=Date.now()){
 const scope=customRoutingScope(env),until=Date.parse(env.TPX_MANAGED_DOMAIN_ACTIVATION_UNTIL||'');
 if(!scope||!Number.isFinite(until)||until<=now||until>now+7200000)return null;
 const raw=(env.TPX_MANAGED_DOMAIN_HOSTS||'').split(',');
 if(!raw.length||raw.length>10)return null;
 try{const hosts=raw.map(h=>registryHostname(h));if(hosts.some((h,i)=>h!==raw[i])||new Set(hosts).size!==hosts.length)return null;return {...scope,hosts,until};}catch{return null;}
}
export async function managedEnabled(db,hostname,env=process.env){
 const scope=managedScope(env);return !!scope?.hosts.includes(hostname)&&(await db.get(managedControlPath))?.paused===false;
}
export function managedAdapters(db,env=process.env,{request=fetch,checkTls,resolveTxt=trustedTxtResolver(request),accessToken}={}){
 const scope=customRoutingScope(env),auth=integrationConfig(env);if(!scope||!auth)return null;
 const guard=async hostname=>{if(!await managedEnabled(db,hostname,env))throw new HttpError(503,'managed-activation-paused');};
 const adapter=vercelDomainAdapter({...scope,getAccessToken:accessToken||(()=>integrationAccessToken(db,auth)),rejectAccessToken:t=>rejectIntegrationToken(db,auth,t)},request,{normalizeHost:registryHostname,allowWildcard:true,checkTls,canMutate:host=>!!managedScope(env)?.hosts.includes(host)});
 return {scope,resolveTxt,verifyDomain:async(host,beforeMutation)=>{
  await guard(host);
  return adapter(host,async()=>{await guard(host);await beforeMutation();await guard(host);});
 }};
}
export function managedStatus(domain){
 if(!domain)return 'Available';
 if(domain.status==='disconnected')return 'Disconnected';
 if(domain.effectiveConnected)return 'Active and secure';
 if(!domain.eligible||domain.failure&&domain.failure!=='platform-activation-pending')return 'Action required';
 if(domain.integration?.status==='checking')return 'Activating';
 return 'Reserved';
}
// Await bounded activation within a real request, never rely on work after response.
// Existing verifier leases/cooldowns make polling and publication retries safe.
export async function activateReservedDomains(db,uid,{env=process.env,adapters=managedAdapters(db,env)}={}){
 if(!adapters||!managedScope(env))return;
 for(const [kind,read]of [['subscriber',readSubscriberDomain],['custom',readCustomDomain]]){
  const state=await read(db,uid),d=state.domain;
  if(!d||!state.eligible||!d.publishedUrl||d.status==='disconnected'||d.effectiveConnected||d.integration?.nextCheckAt||!await managedEnabled(db,d.hostname,env))continue;
  if(kind==='custom'&&(!d.verification?.ownershipVerified||d.verification.expired))continue;
  try{
   if(kind==='subscriber')await subscriberDomainAction(db,uid,{action:'subdomain',operation:'verify',label:d.hostname.split('.')[0],revision:d.revision},{adapters});
   else if(d.status!=='connected')await customDomainAction(db,uid,{action:'domain',operation:'verify',hostname:d.hostname,revision:d.revision},{automation:adapters});
  }catch(error){if(![403,404,409,429,503].includes(error.status))throw error;}
 }
}
