import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {AuditStore} from './integration-fixture.js';
import {provisionIndividual} from '../server/accounts.js';
import {createSubscriberDomainTestHandler} from '../server/subscriber-domain-test.js';
import {subscriberAuditEnabled,subscriberAuditHostname as hostname} from '../server/domain-test-scope.js';
import {routingScope} from '../server/domain-hosts.js';
import {customDomainId,resolveConnectedCustomDomain} from '../server/custom-domains.js';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:routingScope.gitBranch,TPX_CUSTOM_DOMAIN_PROJECT_ID:routingScope.projectId,TPX_CUSTOM_DOMAIN_TEAM_ID:routingScope.teamId,TPX_CUSTOM_DOMAIN_GIT_BRANCH:routingScope.gitBranch,TPX_CUSTOM_DOMAIN_AUTOMATION:'false',TPX_SUBSCRIBER_DOMAIN_AUDIT_UNTIL:new Date(Date.now()+3600000).toISOString()};
const prior=process.env.VERCEL_ENV;before(()=>{process.env.VERCEL_ENV='preview';});after(()=>{if(prior===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=prior;});
async function fixture(){
 const db=new AuditStore(),account=await provisionIndividual(db,{uid:'founder',email:'founder@example.invalid',name:'Founder'}),path='workspaces/'+account.workspaceId;
 db.docs.set('platformAdmins/founder',{active:true,role:'super-admin'});db.docs.set(path+'/entitlements/current',{plan:'first',status:'active',source:'complimentary',lifetime:true,validUntil:null});db.docs.set(path+'/billing/test',{protected:true});
 let absent=false;
 const adaptersFactory=()=>({scope:routingScope,verifyDomain:async host=>{assert.equal(host,hostname);if(absent)throw new Error('vercel-domain-missing');return {...routingScope,hostname:host,verified:true,configured:true,tlsReady:true,tlsExpiresAt:Date.now()+86400000};}});
 const handler=createSubscriberDomainTestHandler({identity:async()=>({uid:'founder'}),connect:async()=>db,env,adaptersFactory});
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
});
test('foreign claim is never reassigned and revoked operator cannot clean fixtures',async()=>{
 const f=await fixture(),claim={kind:'subscriber',hostname,ownerUid:'someone-else',workspaceId:'foreign',publicationId:'foreign_site',status:'pending'};
 f.db.docs.set('customDomains/'+customDomainId(hostname),claim);
 assert.equal((await f.invoke('prepare')).data.error,'subdomain-unavailable');assert.deepEqual(f.db.docs.get('customDomains/'+customDomainId(hostname)),claim);
 f.db.docs.set('platformAdmins/founder',{active:false,role:'super-admin'});assert.equal((await f.invoke('cleanup')).status,403);
});
