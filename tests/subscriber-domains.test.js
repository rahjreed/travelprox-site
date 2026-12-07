import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {subscriberLabel,isSubscriberHostname} from '../server/subdomain-names.js';
import {subscriberDomainAction,readSubscriberDomain} from '../server/subscriber-domains.js';
import {provisionIndividual} from '../server/accounts.js';
import {saveMemberState,publishAsset} from '../server/member.js';
import {readPublication} from '../server/public-marketing.js';
import {customDomainId,resolveConnectedCustomDomain,customDomainAction} from '../server/custom-domains.js';
import {routingScope,requestDestination} from '../server/domain-hosts.js';
import {hostPublicationStore} from '../server/domain-routing.js';
import {ensureDomainFresh} from '../server/domain-maintenance.js';
import {createHandler} from '../api/member.js';
import {vercelDomainAdapter} from '../server/domain-verification.js';
import {registryHostname} from '../server/custom-domains.js';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:routingScope.gitBranch,TPX_CUSTOM_DOMAIN_PROJECT_ID:routingScope.projectId,TPX_CUSTOM_DOMAIN_TEAM_ID:routingScope.teamId,TPX_CUSTOM_DOMAIN_GIT_BRANCH:routingScope.gitBranch,TPX_CUSTOM_DOMAIN_AUTOMATION:'false'};
const prior={};before(()=>{for(const[k,v]of Object.entries(env)){prior[k]=process.env[k];process.env[k]=v;}});after(()=>{for(const[k,v]of Object.entries(prior)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
class Store{
 docs=new Map();queue=Promise.resolve();
 async get(path){return structuredClone(this.docs.get(path)||null);}
 async runTransaction(fn){const previous=this.queue;let done;this.queue=new Promise(r=>done=r);await previous;const copy=structuredClone(this.docs);let writing=false;try{const value=await fn({get:async path=>{assert.equal(writing,false);return structuredClone(copy.get(path)||null);},set:(path,data,create)=>{writing=true;if(create)assert.equal(copy.has(path),false);copy.set(path,structuredClone(data));},delete:path=>{writing=true;copy.delete(path);}});this.docs=copy;return value;}finally{done();}}
}
async function fixture(){const db=new Store(),ids={};for(const uid of ['alice','bob']){const{workspaceId}=await provisionIndividual(db,{uid,email:uid+'@example.invalid',name:uid});ids[uid]=workspaceId;db.docs.set('workspaces/'+workspaceId+'/entitlements/current',{status:'active',source:'complimentary',lifetime:true,plan:'business',validUntil:null});await saveMemberState(db,uid,{resource:'website',revision:0,data:{template:'travel-education',brandName:uid,primary:'#0f172a',accent:'#fbbf24',whiteLabel:true}});await publishAsset(db,uid,{type:'site',publish:true});}return{db,ids};}
const claim=(db,uid='alice',label='alice-agency')=>subscriberDomainAction(db,uid,{action:'subdomain',operation:'claim',label});
const facts=(hostname,extra={})=>({...routingScope,hostname,verified:true,configured:true,tlsReady:true,tlsExpiresAt:Date.now()+86400000,...extra});
const adapters=extra=>({scope:routingScope,verifyDomain:async(host,beforeMutation)=>{assert.equal(typeof beforeMutation,'function');return facts(host,extra);}});
async function connect(f){const reserved=await claim(f.db);return subscriberDomainAction(f.db,'alice',{action:'subdomain',operation:'verify',label:'alice-agency',revision:reserved.domain.revision},{adapters:adapters()});}
const rejects=(fn,message)=>assert.rejects(fn,error=>error.message===message);
test('subscriber labels canonicalize and reject platform infrastructure, spoofing and invalid labels',()=>{
 assert.equal(subscriberLabel(' Alice-Agency '),'alice-agency');assert.equal(isSubscriberHostname('alice-agency.travelprox.com'),true);
 for(const value of ['www','preview','api','admin','billing','login','mail','status','cdn','abc.def','abc/travel','abc?x=1','xn--example','ab','123','-agency','agency-','a'.repeat(41),'a\nfoo'])assert.throws(()=>subscriberLabel(value));
 for(const host of ['travelprox.com','www.travelprox.com','abc.travelprox.com.evil.net','a.b.travelprox.com','ABC.travelprox.com'])assert.equal(isSubscriberHostname(host),false);
 assert.equal(requestDestination({headers:{host:'alice-agency.travelprox.com'}},env).platform,false);
});
test('concurrent reservations are unique, idempotent, workspace-bound and never activate routing',async()=>{
 const f=await fixture(),results=await Promise.allSettled([claim(f.db),claim(f.db,'bob')]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results[1].reason.message,'subdomain-unavailable');
 const first=results[0].value,again=await claim(f.db);assert.equal(first.domain.revision,again.domain.revision);assert.equal(first.domain.effectiveConnected,false);
 assert.equal(await resolveConnectedCustomDomain(f.db,'alice-agency.travelprox.com',routingScope),null);
 await rejects(()=>claim(f.db,'alice','different-agency'),'workspace-subdomain-already-reserved');
 assert.equal((await readSubscriberDomain(f.db,'bob')).domain,null);
 await rejects(()=>customDomainAction(f.db,'alice',{action:'domain',operation:'claim',hostname:'alice-agency.travelprox.com'}),'reserved-domain');
});
test('website memberships can reserve before publishing; activation still requires content and preserves billing and roles',async()=>{
 const f=await fixture(),path='workspaces/'+f.ids.alice+'/entitlements/current',grant=f.db.docs.get(path);f.db.docs.set('platformRoles/alice',{role:'super_admin',active:true});f.db.docs.set('workspaces/'+f.ids.alice+'/billing/current',{sentinel:true});
 const protectedBefore=structuredClone([...f.db.docs].filter(([key])=>/entitlements|platformRoles|billing/.test(key)));
 await claim(f.db);assert.deepEqual([...f.db.docs].filter(([key])=>/entitlements|platformRoles|billing/.test(key)),protectedBefore);
 f.db.docs.set(path,{...grant,plan:'launch'});await rejects(()=>claim(f.db),'website-membership-required');
 f.db.docs.set(path,{...grant,plan:'economy'});assert.equal((await claim(f.db)).domain.eligible,true);
 f.db.docs.delete('published/'+f.ids.alice+'_site');const reserved=await claim(f.db);assert.equal(reserved.domain.effectiveConnected,false);await rejects(()=>subscriberDomainAction(f.db,'alice',{action:'subdomain',operation:'verify',label:'alice-agency',revision:reserved.domain.revision},{adapters:adapters()}),'published-website-required');
});
test('read-only verified scope and TLS are required; failed checks never activate a reservation',async()=>{
 for(const patch of [{verified:false},{configured:false},{tlsReady:false},{projectId:'other'},{teamId:'other'},{gitBranch:'main'},{hostname:'foreign.travelprox.com'},{tlsExpiresAt:Date.now()+1000}]){
  const f=await fixture(),reserved=await claim(f.db),result=await subscriberDomainAction(f.db,'alice',{action:'subdomain',operation:'verify',label:'alice-agency',revision:reserved.domain.revision},{adapters:adapters(patch)});assert.equal(result.domain.effectiveConnected,false);assert.equal(result.domain.status,'pending');
 }
 const f=await fixture(),reserved=await claim(f.db);const result=await subscriberDomainAction(f.db,'alice',{action:'subdomain',operation:'verify',label:'alice-agency',revision:reserved.domain.revision},{adapters:{scope:routingScope,verifyDomain:async()=>{throw Error('vercel-domain-missing');}}});assert.equal(result.domain.failure,'platform-activation-pending');
});
test('subscriber host routes only to its owned publication; downgrade, unpublish and disconnection revoke access',async()=>{
 const f=await fixture();await connect(f);const host='alice-agency.travelprox.com';
 const scoped=hostPublicationStore(f.db,{headers:{host},url:'/api/public'});const site=await readPublication(scoped.db,f.ids.alice+'_site');assert.equal(site.data.brandName,'alice');
 await rejects(()=>readPublication(scoped.db,f.ids.bob+'_site'),'publication-unavailable');
 const grantPath='workspaces/'+f.ids.alice+'/entitlements/current',grant=f.db.docs.get(grantPath);f.db.docs.set(grantPath,{...grant,plan:'economy'});
 assert.equal((await readPublication(scoped.db,f.ids.alice+'_site')).data.whiteLabel,false);assert.ok(await resolveConnectedCustomDomain(f.db,host,routingScope));
 f.db.docs.set(grantPath,{...grant,plan:'launch'});assert.equal(await resolveConnectedCustomDomain(f.db,host,routingScope),null);
 f.db.docs.set(grantPath,{...grant,status:'revoked'});
 const state=await readSubscriberDomain(f.db,'alice');assert.equal(state.eligible,false);await subscriberDomainAction(f.db,'alice',{action:'subdomain',operation:'disconnect',label:'alice-agency',revision:state.domain.revision});assert.equal(await resolveConnectedCustomDomain(f.db,host,routingScope),null);
 await rejects(()=>claim(f.db,'bob'),'subdomain-unavailable');
});
test('disconnect wins over an in-flight provider check and revalidation never needs a customer TXT for TPX-owned names',async()=>{
 const f=await fixture(),reserved=await claim(f.db);let release,started;const began=new Promise(r=>started=r),wait=new Promise(r=>release=r);
 const checking=subscriberDomainAction(f.db,'alice',{action:'subdomain',operation:'verify',label:'alice-agency',revision:reserved.domain.revision},{adapters:{scope:routingScope,verifyDomain:async host=>{started();await wait;return facts(host);}}});await began;
 await subscriberDomainAction(f.db,'alice',{action:'subdomain',operation:'disconnect',label:'alice-agency',revision:reserved.domain.revision});release();await rejects(()=>checking,'domain-claim-changed');
 const again=await claim(f.db);await subscriberDomainAction(f.db,'alice',{action:'subdomain',operation:'verify',label:'alice-agency',revision:again.domain.revision},{adapters:adapters()});
 const host='alice-agency.travelprox.com',path='customDomains/'+customDomainId(host),record=f.db.docs.get(path);f.db.docs.set(path,{...record,provider:{...record.provider,nextCheckAt:0}});
 assert.equal(await ensureDomainFresh(f.db,host,{env,verify:async host=>facts(host),resolveTxt:()=>{throw Error('must-not-ask-for-platform-TXT');}}),true);
});
test('member endpoints require identity, same Preview origin and exact fields; namespace and white-label status are server-derived',async()=>{
 const f=await fixture();const handler=createHandler({identity:async()=>({uid:'alice'}),connect:async()=>f.db});
 async function call(body,origin='https://preview.travelprox.com',query={}){const out={};await handler({method:body?'POST':'GET',headers:{origin},body,query},{setHeader(){},status(s){out.status=s;return this;},json(data){out.data=data;return this;}});return out;}
 assert.equal((await call({action:'subdomain',operation:'claim',label:'alice-agency'},'https://evil.example')).status,403);
 assert.equal((await call({action:'subdomain',operation:'claim',label:'alice-agency',workspaceId:f.ids.bob})).status,400);
 assert.equal((await call({action:'subdomain',operation:'claim',label:'alice-agency'})).status,200);
 const result=await call(null,undefined,{action:'domain-settings'});assert.equal(result.data.subscriber.whiteLabel,true);assert.equal(result.data.custom.eligible,true);assert.equal(result.data.custom.automationEnabled,false);
 const denial=createHandler({identity:async()=>{throw new (await import('../server/http.js')).HttpError(401,'authentication-required');},connect:async()=>{throw Error('must-not-connect');}}),out={};await denial({method:'GET',headers:{},query:{action:'domain-settings'}},{setHeader(){},status(s){out.status=s;return this;},json(){}});assert.equal(out.status,401);
});
test('member ownership verification works with automation disabled and never calls the provider',async t=>{
 const f=await fixture(),handler=createHandler({identity:async()=>({uid:'alice'}),connect:async()=>f.db,domainConfig:()=>null});
 async function call(body){const out={};await handler({method:'POST',headers:{origin:'https://preview.travelprox.com'},body},{setHeader(){},status(s){out.status=s;return this;},json(data){out.data=data;return this;}});return out;}
 const claim=await call({action:'domain',operation:'claim',hostname:'trips.example.com'}),issued=await call({action:'domain',operation:'challenge',hostname:'trips.example.com',revision:claim.data.domain.revision});
 const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);let calls=0;
 globalThis.fetch=async url=>{calls++;assert.equal(url.origin,'https://dns.google');return new Response(JSON.stringify({Status:0,Answer:[{name:issued.data.verification.recordName,type:16,data:issued.data.verification.recordValue}]}),{status:200});};
 const checked=await call({action:'domain',operation:'ownership',hostname:'trips.example.com',revision:issued.data.domain.revision});assert.equal(checked.status,200);assert.equal(checked.data.domain.verification.ownershipVerified,true);assert.equal(checked.data.domain.effectiveConnected,false);assert.equal(calls,1);
});
test('real adapter in subscriber mode cannot attach missing names or POST provider verification',async()=>{
 let writes=0;const request=async(url,options)=>{if(options.method!=='GET')writes++;return new Response(JSON.stringify({error:{code:'not_found'}}),{status:404});};
 const verify=vercelDomainAdapter({...routingScope,getAccessToken:async()=>'synthetic'},request,{readOnly:true,normalizeHost:registryHostname});
 await rejects(()=>verify('alice-agency.travelprox.com',async()=>{throw Error('must-not-mutate');}),'vercel-domain-missing');
 await rejects(()=>verify.remove('trips.example.com',async()=>{throw Error('must-not-mutate');}),'vercel-read-only-adapter');assert.equal(writes,0);
});
