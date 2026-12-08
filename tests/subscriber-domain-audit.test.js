import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {AuditStore} from './integration-fixture.js';
import {provisionIndividual} from '../server/accounts.js';
import {createSubscriberDomainTestHandler} from '../server/subscriber-domain-test.js';
import {subscriberAuditEnabled,subscriberAuditHostname as hostname,liveFunnelAuditHostname,liveFunnelAuditEnabled} from '../server/domain-test-scope.js';
import {routingScope} from '../server/domain-hosts.js';
import {customDomainId,resolveConnectedCustomDomain} from '../server/custom-domains.js';
import {readPublication} from '../server/public-marketing.js';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:routingScope.gitBranch,TPX_CUSTOM_DOMAIN_PROJECT_ID:routingScope.projectId,TPX_CUSTOM_DOMAIN_TEAM_ID:routingScope.teamId,TPX_CUSTOM_DOMAIN_GIT_BRANCH:routingScope.gitBranch,TPX_CUSTOM_DOMAIN_AUTOMATION:'false',TPX_SUBSCRIBER_DOMAIN_AUDIT_UNTIL:new Date(Date.now()+3600000).toISOString()};
const prior=process.env.VERCEL_ENV;before(()=>{process.env.VERCEL_ENV='preview';});after(()=>{if(prior===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=prior;});
async function fixture(multi=false){
 const expectedHost=multi?liveFunnelAuditHostname:hostname;
 const db=new AuditStore(),account=await provisionIndividual(db,{uid:'founder',email:'founder@example.invalid',name:'Founder'}),path='workspaces/'+account.workspaceId;
 db.docs.set('platformAdmins/founder',{active:true,role:'super-admin'});db.docs.set(path+'/entitlements/current',{plan:'first',status:'active',source:'complimentary',lifetime:true,validUntil:null});db.docs.set(path+'/billing/test',{protected:true});
 let absent=false;
 const adaptersFactory=()=>({scope:routingScope,verifyDomain:async host=>{assert.equal(host,expectedHost);if(absent)throw new Error('vercel-domain-missing');return {...routingScope,hostname:host,verified:true,configured:true,tlsReady:true,tlsExpiresAt:Date.now()+86400000};}});
 const handler=createSubscriberDomainTestHandler({identity:async()=>({uid:'founder'}),connect:async()=>db,env:{...env,TPX_LIVE_FUNNEL_AUDIT_UNTIL:new Date(Date.now()+3600000).toISOString()},adaptersFactory,multi});
 const invoke=async(operation,extra={},headers={})=>{for(const[p,m]of db.docs)if(p.startsWith('platformDomainTests/'))db.docs.set(p,{...m,retryAt:0});const result={};await handler({method:'POST',headers:{host:'preview.travelprox.com',origin:'https://preview.travelprox.com',...headers},body:{operation,...extra}},{setHeader(){},status(code){result.status=code;return this;},json(data){result.data=data;return this;}});return result;};
 return {db,path,handler,invoke,removeProvider:()=>{absent=true;}};
}
test('audit window is exact Preview project/team/branch and never enables automation',()=>{
 assert.equal(subscriberAuditEnabled(env),true);
 for(const change of [{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'main'},{TPX_CUSTOM_DOMAIN_PROJECT_ID:'other'},{TPX_CUSTOM_DOMAIN_TEAM_ID:'other'},{TPX_SUBSCRIBER_DOMAIN_AUDIT_UNTIL:''},{TPX_SUBSCRIBER_DOMAIN_AUDIT_UNTIL:new Date(Date.now()+10800000).toISOString()}])assert.equal(subscriberAuditEnabled({...env,...change}),false);
 assert.equal(env.TPX_CUSTOM_DOMAIN_AUTOMATION,'false');
});
test('operator, origin and fixed input restrictions prevent fixture writes',async()=>{
 const f=await fixture(),count=f.db.docs.size;
 assert.equal((await f.invoke('prepare',{}, {origin:'https://evil.example'})).status,403);
 assert.equal((await f.invoke('prepare',{hostname:'victim.travelprox.com'})).data.error,'unexpected-field');
 f.db.docs.set('platformAdmins/founder',{active:false,role:'super-admin'});
 assert.equal((await f.invoke('prepare')).status,403);assert.equal(f.db.docs.size,count);
});
test('real API lifecycle uses two isolated temporary accounts and preserves founder billing and lifetime access',async()=>{
 const f=await fixture(),protectedBefore=structuredClone([...f.db.docs]);
 const prepared=await f.invoke('prepare');assert.equal(prepared.status,200,JSON.stringify(prepared.data));assert.equal(prepared.data.domain.hostname,hostname);assert.equal(prepared.data.domain.status,'pending');
 const evidence=await f.invoke('evidence');assert.equal(evidence.status,200);assert.equal(evidence.data.otherWorkspaceLeads,0);assert.equal(evidence.data.protectedFounderRecordsUnchanged,true);assert.notEqual(evidence.data.siteId,evidence.data.foreignSiteId);
 const verified=await f.invoke('verify');assert.equal(verified.status,200);assert.equal(verified.data.domain.status,'connected');
 const claim=f.db.docs.get('customDomains/'+customDomainId(hostname));assert.equal(claim.kind,'subscriber');assert.equal(claim.provider.tlsReady,true);
 const disconnected=await f.invoke('disconnect');assert.equal(disconnected.data.domain.status,'disconnected');
 assert.equal(await resolveConnectedCustomDomain(f.db,hostname,{scope:routingScope}),null);
 assert.equal((await f.invoke('cleanup')).data.error,'domain-audit-remove-attachment-first');
 f.removeProvider();const cleaned=await f.invoke('cleanup');assert.equal(cleaned.status,200);assert.equal(cleaned.data.protectedFounderRecordsUnchanged,true);assert.equal(cleaned.data.fixtureMembershipsRevoked,true);
 assert.equal([...f.db.docs.keys()].some(p=>p.startsWith('published/')),false);
 for(const[p,v]of protectedBefore)assert.deepEqual(f.db.docs.get(p),v);
 assert.equal((await f.invoke('prepare')).data.error,'domain-audit-completed');
 const cleanedEvidence=await f.invoke('evidence');assert.equal(cleanedEvidence.status,200);assert.equal(cleanedEvidence.data.cleanedAt,cleaned.data.cleanedAt);assert.equal(cleanedEvidence.data.protectedFounderRecordsUnchanged,true);
});
test('foreign claim is never reassigned and revoked operator cannot clean fixtures',async()=>{
 const f=await fixture(),claim={kind:'subscriber',hostname,ownerUid:'someone-else',workspaceId:'foreign',publicationId:'foreign_site',status:'pending'};
 f.db.docs.set('customDomains/'+customDomainId(hostname),claim);
 assert.equal((await f.invoke('prepare')).data.error,'subdomain-unavailable');assert.deepEqual(f.db.docs.get('customDomains/'+customDomainId(hostname)),claim);
 f.db.docs.set('platformAdmins/founder',{active:false,role:'super-admin'});assert.equal((await f.invoke('cleanup')).status,403);
});

test('live multi-funnel audit is restricted to its new approved host and an independent expiry window',()=>{
 assert.equal(liveFunnelAuditEnabled(env),false);assert.equal(liveFunnelAuditEnabled({...env,TPX_LIVE_FUNNEL_AUDIT_UNTIL:new Date(Date.now()+3600000).toISOString()}),true);
 assert.notEqual(liveFunnelAuditHostname,hostname);assert.equal(liveFunnelAuditEnabled({...env,VERCEL_ENV:'production',TPX_LIVE_FUNNEL_AUDIT_UNTIL:new Date(Date.now()+3600000).toISOString()}),false);
});
test('live fixture seeds distinct root and three destinations, enforces capacity, swaps, pauses and safely cleans up',async()=>{
 const f=await fixture(true);for(const stage of ['prepare','seed-core','seed-destinations','seed-reserve','verify']){const result=await f.invoke(stage);assert.equal(result.status,200,stage+JSON.stringify(result.data));}
 let evidence=(await f.invoke('evidence')).data;assert.equal(evidence.funnels.published,4);assert.equal(evidence.funnels.items.length,6);assert.equal(evidence.otherWorkspaceLeads,0);
 const paths=evidence.funnels.items,site=slug=>paths.find(i=>slug==='primary'?i.root:i.slug===slug).site;
 for(const [slug,title]of [['primary','Root'],['greece','Greece'],['africa','Africa'],['china','China']]){const publication=await readPublication(f.db,site(slug));assert.equal(publication.data.brandName,title+' Independent Live Audit');const quiz=await readPublication(f.db,publication.quizId);assert.equal(quiz.data.title,title+' live quiz');}
 assert.equal((await f.invoke('fill-limit')).data.quotaRejectionVerified,true);assert.equal((await f.invoke('swap-in')).data.retryVerified,true);await assert.rejects(readPublication(f.db,site('greece')),/publication-unavailable/);assert.equal((await readPublication(f.db,site('replacement'))).type,'site');
 assert.equal((await f.invoke('root-off')).status,200);await assert.rejects(readPublication(f.db,site('primary')),/publication-unavailable/);assert.equal((await readPublication(f.db,site('china'))).type,'site');assert.equal((await f.invoke('inspect')).data.domain.effectiveConnected,true);
 assert.equal((await f.invoke('root-on')).status,200);assert.equal((await f.invoke('economy')).data.published,2);await assert.rejects(readPublication(f.db,site('china')),/publication-unavailable/);assert.equal((await f.invoke('business')).data.published,5);
 assert.equal((await f.invoke('swap-back')).status,200);assert.equal((await readPublication(f.db,site('greece'))).type,'site');assert.equal((await f.invoke('china-off')).status,200);await assert.rejects(readPublication(f.db,site('china')),/publication-unavailable/);assert.equal((await f.invoke('china-on')).status,200);
 assert.equal((await f.invoke('disconnect')).data.domain.status,'disconnected');assert.equal((await f.invoke('cleanup')).data.error,'domain-audit-remove-attachment-first');f.removeProvider();const cleanup=await f.invoke('cleanup');assert.equal(cleanup.status,200);assert.equal(cleanup.data.protectedFounderRecordsUnchanged,true);for(const[p,record]of f.db.docs)if(p.endsWith('/publishing/current'))assert.deepEqual(record.publishedIds,[]);
 assert.equal((await f.invoke('prepare')).data.error,'domain-audit-completed');
});

test('resuming expired live fixtures renews both evidence readers without rewriting content or accepting foreign grants',async()=>{
 const f=await fixture(true);for(const stage of ['prepare','seed-core'])assert.equal((await f.invoke(stage)).status,200);
 const manifest=[...f.db.docs].find(([p])=>p.startsWith('platformDomainTests/'))[1];
 const primary='workspaces/'+manifest.workspaceId+'/entitlements/current',other='workspaces/'+manifest.otherWorkspaceId+'/entitlements/current';
 for(const p of [primary,other])f.db.docs.set(p,{...f.db.docs.get(p),validUntil:'2026-01-01T00:00:00.000Z'});
 assert.equal((await f.invoke('evidence')).data.error,'membership-required');
 const content=[...f.db.docs].filter(([p])=>p.startsWith('published/')||p.includes('/funnels/')||p.includes('/publishing/')||p.startsWith(f.path));
 assert.equal((await f.invoke('business')).status,200);
 const evidence=await f.invoke('evidence');assert.equal(evidence.status,200);assert.equal(evidence.data.otherWorkspaceLeads,0);assert.equal(evidence.data.protectedFounderRecordsUnchanged,true);
 for(const[p,v]of content)assert.deepEqual(f.db.docs.get(p),v);
 assert.ok(Date.parse(f.db.docs.get(other).validUntil)>Date.now());
 for(const change of [{source:'stripe'},{lifetime:true},{status:'revoked'}]){
  const original=f.db.docs.get(other);f.db.docs.set(other,{...original,...change});const before=structuredClone(f.db.docs.get(primary));
  assert.equal((await f.invoke('economy')).data.error,'live-audit-fixture-collision');assert.deepEqual(f.db.docs.get(primary),before);f.db.docs.set(other,original);
 }
});

test('CD4 cleanup requests exact provider evidence and can finish under a compatible wildcard',async()=>{
 const {managedAuditHostname}=await import('../server/subscriber-domain-test.js');
 const {managedControlPath}=await import('../server/managed-domains.js');
 const {db}=await fixture();
 db.docs.set(managedControlPath,{paused:false,revision:1});
 const managedEnv={...env,TPX_MANAGED_DOMAIN_HOSTS:managedAuditHostname,TPX_MANAGED_DOMAIN_ACTIVATION_UNTIL:new Date(Date.now()+3600000).toISOString()};
 let attached=true;
 const handler=createSubscriberDomainTestHandler({
  identity:async()=>({uid:'founder'}),connect:async()=>db,env:managedEnv,multi:true,managed:true,
  adaptersFactory:(_db,_env,{allowWildcard=true}={})=>({
   scope:routingScope,
   verifyDomain:async hostname=>{
    assert.equal(hostname,managedAuditHostname);
    if(!attached&&!allowWildcard)throw Error('vercel-domain-missing');
    return {...routingScope,hostname,verified:true,configured:true,tlsReady:true,tlsExpiresAt:Date.now()+86400000};
   }
  })
 });
 async function invoke(operation){
  for(const [path,manifest] of db.docs)if(path.startsWith('platformDomainTests/'))db.docs.set(path,{...manifest,retryAt:0});
  const response={};
  await handler({method:'POST',headers:{host:'preview.travelprox.com',origin:'https://preview.travelprox.com'},body:{operation}},{
   setHeader(){},status(code){response.status=code;return this;},json(data){response.data=data;return this;}
  });
  return response;
 }
 assert.equal((await invoke('prepare')).status,200);
 assert.equal((await invoke('inspect')).data.domain.effectiveConnected,true);
 assert.equal((await invoke('disconnect')).status,200);
 assert.equal((await invoke('cleanup')).data.error,'domain-audit-remove-attachment-first');
 attached=false;
 const result=await invoke('cleanup');
 assert.equal(result.status,200,JSON.stringify(result.data));
 assert.equal(result.data.providerAttachmentAbsent,true);
 assert.equal(result.data.protectedFounderRecordsUnchanged,true);
});
