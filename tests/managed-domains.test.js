import {test} from 'node:test';
import assert from 'node:assert/strict';
import {integrationFixture} from './integration-fixture.js';
import {routingScope} from '../server/domain-hosts.js';
import {managedScope,managedEnabled,managedAdapters,managedControlPath,activateReservedDomains,managedStatus} from '../server/managed-domains.js';
import {managedDomainAdmin} from '../server/managed-domain-admin.js';
import {subscriberDomainAction,readSubscriberDomain} from '../server/subscriber-domains.js';
import {customDomainAction,customDomainId,registryHostname,resolveConnectedCustomDomain,verifyCustomDomainOwnership} from '../server/custom-domains.js';
import {vercelDomainAdapter} from '../server/domain-verification.js';
const host='cd4-local.travelprox.com',label='cd4-local';
const env=()=>({VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:routingScope.gitBranch,TPX_CUSTOM_DOMAIN_PROJECT_ID:routingScope.projectId,TPX_CUSTOM_DOMAIN_TEAM_ID:routingScope.teamId,TPX_CUSTOM_DOMAIN_GIT_BRANCH:routingScope.gitBranch,TPX_MANAGED_DOMAIN_HOSTS:host,TPX_MANAGED_DOMAIN_ACTIVATION_UNTIL:new Date(Date.now()+3600000).toISOString(),TPX_VERCEL_INTEGRATION_AUTH_ENABLED:'true',TPX_VERCEL_INTEGRATION_CLIENT_ID:'oac_synthetic',TPX_VERCEL_INTEGRATION_CLIENT_SECRET:'synthetic-client-secret',TPX_VERCEL_INTEGRATION_TOKEN_KEY:'a'.repeat(64)});
const facts=h=>({...routingScope,hostname:h,verified:true,configured:true,tlsReady:true,tlsExpiresAt:Date.now()+86400000});
async function fixture(){const f=await integrationFixture();f.db.docs.set(managedControlPath,{paused:false,revision:1});f.db.docs.set('platformAdmins/operator',{active:true,role:'super-admin'});return f;}
const reserve=f=>subscriberDomainAction(f.db,f.uid,{action:'subdomain',operation:'claim',label});
const response=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers});
function provider({wildcard=false,branch=routingScope.gitBranch,tls=true,outage=0}={}){
 let attached=false;const calls=[];const request=async(url,options)=>{calls.push({path:url.pathname,method:options.method});if(outage)return response({},outage,{'retry-after':'90'});if(url.pathname.endsWith('/config'))return response({misconfigured:false,recommendedCNAME:[{rank:1,value:'synthetic.vercel-dns.com'}]});if(options.method==='POST'){attached=true;return response({name:host,projectId:routingScope.projectId,gitBranch:routingScope.gitBranch,verified:true},201);}const isWildcard=decodeURIComponent(url.pathname).endsWith('*.travelprox.com');if(isWildcard&&wildcard)return response({name:'*.travelprox.com',projectId:routingScope.projectId,gitBranch:branch,verified:true});return attached?response({name:host,projectId:routingScope.projectId,gitBranch:routingScope.gitBranch,verified:true}):response({},404);};return {request,calls,checkTls:async()=>({tlsReady:tls,tlsExpiresAt:Date.now()+86400000}),accessToken:async()=>'synthetic'};
}
test('managed activation requires exact scope, explicit allowlist, short expiry and an unpaused kill switch',async()=>{
 const f=await fixture(),e=env();assert.ok(managedScope(e));assert.equal(await managedEnabled(f.db,host,e),true);
 for(const patch of [{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'main'},{TPX_MANAGED_DOMAIN_HOSTS:'*.travelprox.com'},{TPX_MANAGED_DOMAIN_HOSTS:'preview.travelprox.com'},{TPX_MANAGED_DOMAIN_HOSTS:host+','+host},{TPX_MANAGED_DOMAIN_ACTIVATION_UNTIL:'2000-01-01'},{TPX_MANAGED_DOMAIN_ACTIVATION_UNTIL:new Date(Date.now()+10800000).toISOString()}])assert.equal(managedScope({...e,...patch}),null);
 assert.equal(await managedEnabled(f.db,'other.travelprox.com',e),false);f.db.docs.delete(managedControlPath);assert.equal(await managedEnabled(f.db,host,e),false);
});
test('managed automatic activation attaches only the reserved exact host and retries idempotently',async()=>{
 const f=await fixture(),p=provider(),e=env(),adapters=managedAdapters(f.db,e,p);await reserve(f);
 await activateReservedDomains(f.db,f.uid,{env:e,adapters});assert.equal((await readSubscriberDomain(f.db,f.uid)).domain.effectiveConnected,true);
 await activateReservedDomains(f.db,f.uid,{env:e,adapters});assert.equal(p.calls.filter(c=>c.method==='POST').length,1);assert.equal(p.calls.some(c=>c.method==='DELETE'),false);
});
test('a same-scope wildcard avoids individual attachments; production wildcard never activates Preview',async()=>{
 for(const branch of [routingScope.gitBranch,null]){const p=provider({wildcard:true,branch}),verify=vercelDomainAdapter({...routingScope,getAccessToken:p.accessToken},p.request,{readOnly:true,allowWildcard:true,normalizeHost:registryHostname,checkTls:p.checkTls});if(branch){assert.equal((await verify(host)).tlsReady,true);}else await assert.rejects(()=>verify(host),/vercel-domain-missing/);assert.equal(p.calls.some(c=>c.method!=='GET'),false);}
});
test('foreign exact assignments cannot hide behind wildcard fallback',async()=>{
 let calls=0;const verify=vercelDomainAdapter({...routingScope,getAccessToken:async()=>'synthetic'},async()=>{calls++;return response({name:host,projectId:'foreign',gitBranch:routingScope.gitBranch,verified:true});},{allowWildcard:true,normalizeHost:registryHostname});await assert.rejects(()=>verify(host,async()=>assert.fail()),/scope-mismatch/);assert.equal(calls,1);
});
test('pausing during activation prevents the provider write; disconnect wins the final commit',async()=>{
 const f=await fixture(),e=env(),p=provider(),adapters=managedAdapters(f.db,e,p);
 await assert.rejects(()=>adapters.verifyDomain(host,async()=>{f.db.docs.set(managedControlPath,{paused:true,revision:2});}),/managed-activation-paused/);assert.equal(p.calls.some(c=>c.method==='POST'),false);
 f.db.docs.set(managedControlPath,{paused:false,revision:3});const reserved=await reserve(f);let release,started;const gate=new Promise(r=>release=r),began=new Promise(r=>started=r);
 const pending=subscriberDomainAction(f.db,f.uid,{action:'subdomain',operation:'verify',label,revision:reserved.domain.revision},{adapters:{scope:routingScope,verifyDomain:async()=>{started();await gate;return facts(host);}}});await began;await subscriberDomainAction(f.db,f.uid,{action:'subdomain',operation:'disconnect',label,revision:reserved.domain.revision});release();await assert.rejects(()=>pending,/domain-claim-changed/);assert.equal(await resolveConnectedCustomDomain(f.db,host,routingScope),null);
});
test('provider rate limits and outages apply bounded cooldown, never claim secure status or lose content',async()=>{
 for(const outage of [429,503]){const f=await fixture(),e=env(),p=provider({outage}),reserved=await reserve(f),before=structuredClone(f.db.docs.get('published/'+f.siteId));const r=await subscriberDomainAction(f.db,f.uid,{action:'subdomain',operation:'verify',label,revision:reserved.domain.revision},{adapters:managedAdapters(f.db,e,p)});assert.equal(r.domain.effectiveConnected,false);assert.equal(managedStatus(r.domain),'Action required');assert.deepEqual(f.db.docs.get('published/'+f.siteId),before);const claim=f.db.docs.get('customDomains/'+customDomainId(host));assert.ok(claim.attempt.nextCheckAt>Date.now()+20000);if(outage===429)assert.ok(claim.attempt.nextCheckAt>Date.now()+80000);}
});
test('TLS failure cannot activate; reserve before publication waits for content',async()=>{
 const f=await fixture(),e=env(),p=provider({tls:false});f.db.docs.delete('published/'+f.siteId);await reserve(f);await activateReservedDomains(f.db,f.uid,{env:e,adapters:managedAdapters(f.db,e,p)});assert.equal(p.calls.length,0);assert.equal((await readSubscriberDomain(f.db,f.uid)).domain.effectiveConnected,false);
});
test('custom provider mutations require a matching TXT proof and Business/First eligibility',async()=>{
 const f=await fixture(),hostname='cd4.example.com';let r=await customDomainAction(f.db,f.uid,{action:'domain',operation:'claim',hostname});r=await customDomainAction(f.db,f.uid,{action:'domain',operation:'challenge',hostname,revision:r.domain.revision});let writes=0;const automation={scope:routingScope,resolveTxt:async()=>[],verifyDomain:async()=>{writes++;return facts(hostname);}};
 const denied=await customDomainAction(f.db,f.uid,{action:'domain',operation:'verify',hostname,revision:r.domain.revision},{automation});assert.equal(writes,0);assert.equal(denied.domain.effectiveConnected,false);
 f.db.docs.get(f.path+'/entitlements/current').plan='economy';await assert.rejects(()=>customDomainAction(f.db,f.uid,{action:'domain',operation:'verify',hostname,revision:denied.domain.revision},{automation}),/custom-domain-membership-required/);
});
test('Super Admin controls are paged, revision-checked and audited; ordinary subscribers cannot invoke them',async()=>{
 const f=await fixture(),e=env(),original=structuredClone(f.db.docs.get('published/'+f.siteId));await reserve(f);await assert.rejects(()=>managedDomainAdmin(f.db,f.uid,{operation:'list'},{env:e}),/super-admin-required/);
 const listing=await managedDomainAdmin(f.db,'operator',{operation:'list'},{env:e});assert.equal(listing.domains[0].ownerUid,f.uid);assert.equal(JSON.stringify(listing).includes('hash'),false);
 const pause=await managedDomainAdmin(f.db,'operator',{operation:'pause',revision:1},{env:e});assert.equal(pause.paused,true);await assert.rejects(()=>managedDomainAdmin(f.db,'operator',{operation:'resume',revision:1},{env:e}),/domain-claim-changed/);
 const r=await managedDomainAdmin(f.db,'operator',{operation:'disconnect',hostname:host,revision:listing.domains[0].revision},{env:e});assert.equal(r.domain.status,'disconnected');const history=await managedDomainAdmin(f.db,'operator',{operation:'history',hostname:host},{env:e});assert.ok(history.events.length>=2);assert.deepEqual(f.db.docs.get('published/'+f.siteId),original);
});

test('operator retry recovers a rate-limited reservation and audits the real actor and committed revision',async()=>{
 const f=await fixture(),e=env(),p=provider(),adapters=managedAdapters(f.db,e,p);
 const reserved=await reserve(f),input={operation:'retry',hostname:host,revision:reserved.domain.revision};
 await managedDomainAdmin(f.db,'operator',{operation:'pause',revision:1},{env:e});
 await assert.rejects(()=>managedDomainAdmin(f.db,'operator',input,{env:e,adapters}),/managed-activation-paused/);
 assert.equal(p.calls.length,0);
 assert.equal(f.db.docs.get('customDomains/'+customDomainId(host)).revision,input.revision);
 await managedDomainAdmin(f.db,'operator',{operation:'resume',revision:2},{env:e});
 const failed=await managedDomainAdmin(f.db,'operator',input,{env:e,adapters:managedAdapters(f.db,e,provider({outage:429}))});
 assert.equal(failed.domain.effectiveConnected,false);
 await assert.rejects(()=>managedDomainAdmin(f.db,'operator',input,{env:e,adapters}),/domain-claim-changed/);
 input.revision=failed.domain.revision;
 await assert.rejects(()=>managedDomainAdmin(f.db,'operator',input,{env:e,adapters}),/domain-verification-rate-limited/);
 f.db.docs.get('customDomains/'+customDomainId(host)).attempt.nextCheckAt=0;
 const connected=await managedDomainAdmin(f.db,'operator',input,{env:e,adapters});
 assert.equal(connected.domain.effectiveConnected,true);
 assert.equal(p.calls.filter(call=>call.method==='POST').length,1);
 const history=await managedDomainAdmin(f.db,'operator',{operation:'history',hostname:host},{env:e});
 assert.ok(history.events.some(event=>event.actorUid==='operator'&&event.success&&event.revision===connected.domain.revision));
 const audit=[...f.db.docs.entries()].filter(([path])=>path.startsWith('platformAudit/')).map(([,entry])=>entry);
 assert.ok(audit.some(event=>event.actorUid==='operator'&&event.action==='managed-domain-retry'&&event.details.revision===connected.domain.revision));
 const data=structuredClone(f.db.docs.get('published/'+f.siteId));
 await managedDomainAdmin(f.db,'operator',{operation:'pause',revision:3},{env:e});
 assert.ok(await resolveConnectedCustomDomain(f.db,host,routingScope));
 await managedDomainAdmin(f.db,'operator',{operation:'disconnect',hostname:host,revision:connected.domain.revision},{env:e});
 assert.equal(await resolveConnectedCustomDomain(f.db,host,routingScope),null);
 assert.deepEqual(f.db.docs.get('published/'+f.siteId),data);
 assert.equal(p.calls.some(call=>call.method==='DELETE'),false);
});

test('customer-owned hostname auto-activates after explicit ownership verification and fresh provider proof',async()=>{
 const f=await fixture(),hostname='trips.example.com',e={...env(),TPX_MANAGED_DOMAIN_HOSTS:hostname};
 let claim=await customDomainAction(f.db,f.uid,{action:'domain',operation:'claim',hostname});
 claim=await customDomainAction(f.db,f.uid,{action:'domain',operation:'challenge',hostname,revision:claim.domain.revision});
 let txt=[[claim.verification.recordValue]],lookups=0,checks=0;
 const adapters={scope:routingScope,resolveTxt:async()=>{lookups++;return txt;},verifyDomain:async(host,before)=>{await before();checks++;return facts(host);}};
 await activateReservedDomains(f.db,f.uid,{env:e,adapters});
 assert.equal(lookups,0);
 await verifyCustomDomainOwnership(f.db,f.uid,{hostname,revision:claim.domain.revision},{resolveTxt:adapters.resolveTxt});
 txt=[];
 await activateReservedDomains(f.db,f.uid,{env:e,adapters});
 assert.equal(checks,0);
 assert.equal(await resolveConnectedCustomDomain(f.db,hostname,routingScope),null);
 const record=f.db.docs.get('customDomains/'+customDomainId(hostname));
 assert.equal(record.ownershipVerifiedAt,null);
 record.attempt.nextCheckAt=0;
 txt=[[claim.verification.recordValue]];
 await verifyCustomDomainOwnership(f.db,f.uid,{hostname,revision:record.revision},{resolveTxt:adapters.resolveTxt});
 await activateReservedDomains(f.db,f.uid,{env:e,adapters});
 assert.equal(checks,1);
 assert.equal((await resolveConnectedCustomDomain(f.db,hostname,routingScope)).publicationId,f.siteId);
});

test('pausing while the provider token is acquired prevents a queued attachment write',async()=>{
 const f=await fixture(),e=env(),p=provider();
 let calls=0;
 const adapters=managedAdapters(f.db,e,{...p,accessToken:async()=>{
  if(++calls===3)f.db.docs.set(managedControlPath,{paused:true,revision:2});
  return 'synthetic';
 }});
 await assert.rejects(()=>adapters.verifyDomain(host,async()=>{}),/managed-activation-paused/);
 assert.equal(p.calls.length,2);
 assert.ok(p.calls.every(call=>call.method==='GET'));
});
