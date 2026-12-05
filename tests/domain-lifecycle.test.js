import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {publicTlsAddress,tlsReadiness} from '../server/domain-tls.js';
import {mutationWindow,controlledTestHostname} from '../server/domain-test-scope.js';
import {normalizeCustomDomain} from '../server/domain-names.js';
import {providerLease,customDomainAction,customDomainId,resolveConnectedCustomDomain} from '../server/custom-domains.js';
import {ensureDomainFresh} from '../server/domain-maintenance.js';
import {routingScope} from '../server/domain-hosts.js';
import {provisionIndividual} from '../server/accounts.js';
import {saveMemberState,publishAsset} from '../server/member.js';
import {vercelDomainAdapter} from '../server/domain-verification.js';
import {createPreviewTokenProvider} from '../server/gcp-preview.js';
import {Firestore} from '../server/firestore.js';
import {createDomainTestHandler} from '../server/domain-test.js';

const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:routingScope.gitBranch,TPX_CUSTOM_DOMAIN_PROJECT_ID:routingScope.projectId,TPX_CUSTOM_DOMAIN_TEAM_ID:routingScope.teamId,TPX_CUSTOM_DOMAIN_GIT_BRANCH:routingScope.gitBranch};
const saved={};before(()=>{for(const [k,v]of Object.entries(env)){saved[k]=process.env[k];process.env[k]=v;}});after(()=>{for(const [k,v]of Object.entries(saved)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
class Store{
 docs=new Map();queue=Promise.resolve();async get(path){return structuredClone(this.docs.get(path)||null);}async list(){return [];}
 async runTransaction(fn){const previous=this.queue;let done;this.queue=new Promise(r=>done=r);await previous;let writing=false;const next=structuredClone(this.docs);try{const result=await fn({get:async key=>{assert.equal(writing,false);return structuredClone(next.get(key)||null);},set:(key,value)=>{writing=true;next.set(key,structuredClone(value));},delete:key=>{writing=true;next.delete(key);}});this.docs=next;return result;}finally{done();}}
}
const host='travel.example.com',uid='lifecycle-owner';
async function fixture(){
 const db=new Store(),{workspaceId}=await provisionIndividual(db,{uid,email:'test@example.invalid',name:'Test'}),path='workspaces/'+workspaceId;
 db.docs.set(path+'/entitlements/current',{status:'active',source:'complimentary',plan:'first',lifetime:true,validUntil:null});
 await saveMemberState(db,uid,{resource:'website',revision:0,data:{template:'travel-education',brandName:'Test',primary:'#0f172a',accent:'#fbbf24',domain:'',whiteLabel:true}});await publishAsset(db,uid,{type:'site',publish:true});
 const claim=await customDomainAction(db,uid,{action:'domain',operation:'claim',hostname:host}),challenge=await customDomainAction(db,uid,{action:'domain',operation:'challenge',hostname:host,revision:claim.domain.revision});
 return {db,path,claimPath:'customDomains/'+customDomainId(host),challenge};
}
const facts=now=>({...routingScope,hostname:host,verified:true,configured:true,tlsReady:true,tlsExpiresAt:now+86400000});
async function connected(){const f=await fixture();const result=await customDomainAction(f.db,uid,{action:'domain',operation:'verify',hostname:host,revision:f.challenge.domain.revision},{automation:{scope:routingScope,resolveTxt:async()=>[[f.challenge.verification.recordValue]],verifyDomain:async()=>facts(Date.now())}});assert.equal(result.domain.status,'connected');return f;}

test('TLS probing blocks private/reserved/mapped addresses and pins public DNS answers with strict SNI verification',async()=>{
 for(const ip of ['127.0.0.1','10.0.0.1','169.254.169.254','100.64.0.1','192.168.1.1','0.0.0.0','224.0.0.1','::1','::ffff:8.8.8.8','fc00::1','2001:db8::1','2002::1',undefined])assert.equal(publicTlsAddress(ip),false);
 assert.equal(publicTlsAddress('8.8.8.8'),true);assert.equal(publicTlsAddress('2606:4700:4700::1111'),true);
 let dialed=false;const denied=tlsReadiness({resolve:async()=>[{address:'127.0.0.1'}],dial:()=>{dialed=true;}});assert.equal((await denied(host)).tlsReady,false);assert.equal(dialed,false);
 const at=Date.now();let options,destroyed=false;
 // Separate mock uses the TLS callback, as the real Node client does.
 const ready=tlsReadiness({resolve:async()=>[{address:'8.8.8.8'}],dial:(input,callback)=>{options=input;const socket=new EventEmitter();socket.authorized=true;socket.destroy=()=>{destroyed=true;};socket.getPeerCertificate=()=>({subjectaltname:'DNS:'+host,valid_from:new Date(at-10000).toUTCString(),valid_to:new Date(at+86400000).toUTCString()});queueMicrotask(callback);return socket;}});
 assert.equal((await ready(host)).tlsReady,true);assert.equal(options.host,'8.8.8.8');assert.equal(options.servername,host);assert.equal(options.port,443);assert.equal(options.rejectUnauthorized,true);assert.equal(destroyed,true);
});
test('wrong certificate, DNS failure and TLS timeout never report readiness',async()=>{
 const failure=tlsReadiness({resolve:async()=>{throw Error('private detail');}});assert.deepEqual(await failure(host),{tlsReady:false,failure:'tls-dns-unavailable'});
 const probe=tlsReadiness({timeoutMs:5,resolve:async()=>[{address:'8.8.8.8'}],dial:()=>{const socket=new EventEmitter();socket.destroy=()=>{};return socket;}});assert.equal((await probe(host)).failure,'tls-timeout');
 const wrong=tlsReadiness({resolve:async()=>[{address:'8.8.8.8'}],dial:(_,done)=>{const socket=new EventEmitter();socket.authorized=true;socket.destroy=()=>{};socket.getPeerCertificate=()=>({subjectaltname:'DNS:other.example.com',valid_from:'Jan 1 00:00:00 2020 GMT',valid_to:'Jan 1 00:00:00 2030 GMT'});queueMicrotask(done);return socket;}});assert.equal((await wrong(host)).tlsReady,false);
});
test('temporary mutation gates expire, bind one hostname and preserve reserved platform domains',()=>{
 const scoped={...env,TPX_CUSTOM_DOMAIN_AUTOMATION:'true',TPX_CUSTOM_DOMAIN_TEST_HOSTNAME:controlledTestHostname,TPX_CUSTOM_DOMAIN_MUTATIONS_UNTIL:new Date(Date.now()+600000).toISOString()};
 assert.equal(mutationWindow(controlledTestHostname,scoped),true);assert.equal(mutationWindow('other.callistadigital.com',scoped),false);assert.equal(mutationWindow(controlledTestHostname,{...scoped,TPX_CUSTOM_DOMAIN_AUTOMATION:'false'}),false);assert.equal(mutationWindow(controlledTestHostname,{...scoped,TPX_CUSTOM_DOMAIN_MUTATIONS_UNTIL:'2000-01-01'}),false);
 assert.throws(()=>normalizeCustomDomain(controlledTestHostname));assert.throws(()=>normalizeCustomDomain('callistadigital.com'));assert.throws(()=>normalizeCustomDomain('www.callistadigital.com'));
});
test('initial connection requires confirmed TLS and creates a short expiring provider lease',async()=>{
 const f=await fixture();const pending=await customDomainAction(f.db,uid,{action:'domain',operation:'verify',hostname:host,revision:f.challenge.domain.revision},{automation:{scope:routingScope,resolveTxt:async()=>[[f.challenge.verification.recordValue]],verifyDomain:async()=>({...facts(Date.now()),tlsReady:false})}});
 assert.equal(pending.domain.status,'verification_required');assert.equal(pending.domain.integration.status,'tls_required');assert.equal(await resolveConnectedCustomDomain(f.db,host,routingScope),null);
 const ready=await connected(),provider=ready.db.docs.get(ready.claimPath).provider;assert.equal(provider.schemaVersion,2);assert.equal(provider.tlsReady,true);assert.ok(provider.validUntil<=Date.now()+600000);assert.ok(await resolveConnectedCustomDomain(ready.db,host,routingScope));
 assert.throws(()=>providerLease({...facts(Date.now()),tlsExpiresAt:0},routingScope,Date.now()));
});
test('periodic checks are bounded and cached; expired leases renew only with fresh TXT, provider and TLS evidence',async()=>{
 const f=await connected();let at=Date.now(),calls=0;
 const options={env,now:()=>at,resolveTxt:async()=>[[f.challenge.verification.recordValue]],verify:async()=>{calls++;return facts(at);}};
 assert.equal(await ensureDomainFresh(f.db,host,options),true);assert.equal(calls,0);at+=610000;
 assert.equal(await ensureDomainFresh(f.db,host,options),true);assert.equal(calls,1);assert.equal(await ensureDomainFresh(f.db,host,options),true);assert.equal(calls,1);
});
test('missing TXT, transferred provider scope and missing attachments immediately invalidate content eligibility',async()=>{
 for(const kind of ['txt','scope','missing']){const f=await connected(),at=Date.now()+610000;const result=await ensureDomainFresh(f.db,host,{env,now:()=>at,resolveTxt:async()=>kind==='txt'?[]:[[f.challenge.verification.recordValue]],verify:async()=>{if(kind==='missing')throw Error('vercel-domain-missing');return {...facts(at),teamId:'team_other'};}});assert.equal(result,false);assert.equal(f.db.docs.get(f.claimPath).status,'failed');assert.equal(await resolveConnectedCustomDomain(f.db,host,{...routingScope,now:at}),null);}
});
test('transient failures fail closed with retry backoff and a later valid check can recover',async()=>{
 const f=await connected();let at=Date.now()+610000,calls=0,fail=true;
 const options={env,now:()=>at,resolveTxt:async()=>[[f.challenge.verification.recordValue]],verify:async()=>{calls++;if(fail)throw Error('vercel-unavailable');return facts(at);}};
 assert.equal(await ensureDomainFresh(f.db,host,options),false);assert.equal(await ensureDomainFresh(f.db,host,options),false);assert.equal(calls,1);at+=31000;fail=false;assert.equal(await ensureDomainFresh(f.db,host,options),true);assert.equal(calls,2);
});
test('disconnect wins a race against an in-flight periodic check',async()=>{
 const f=await connected(),at=Date.now()+610000;let release,started;const begun=new Promise(r=>started=r);
 const pending=ensureDomainFresh(f.db,host,{env,now:()=>at,resolveTxt:async()=>[[f.challenge.verification.recordValue]],verify:async()=>{started();await new Promise(r=>release=r);return facts(at);}});await begun;
 const claim=f.db.docs.get(f.claimPath);await customDomainAction(f.db,uid,{action:'domain',operation:'disconnect',hostname:host,revision:claim.revision});release();assert.equal(await pending,false);assert.equal(f.db.docs.get(f.claimPath).status,'disconnected');
});
test('read-only revalidation cannot attach missing domains and cleanup never removes a foreign assignment',async()=>{
 let writes=0;const config={...routingScope,getAccessToken:async()=>'fixture_token'};
 const absent=vercelDomainAdapter(config,async(_,options)=>{if(options.method!=='GET')writes++;return Response.json({}, {status:404});},{readOnly:true});await assert.rejects(()=>absent(host,()=>assert.fail()),/vercel-domain-missing/);assert.equal(writes,0);
 const foreign=vercelDomainAdapter(config,async()=>Response.json({name:host,projectId:'other',gitBranch:routingScope.gitBranch}),{canMutate:()=>true});await assert.rejects(()=>foreign.remove(host,()=>assert.fail()),/vercel-domain-scope-mismatch/);
 let removed=false;const own=vercelDomainAdapter(config,async(_,options)=>{if(options.method==='DELETE'){writes++;removed=true;return Response.json({});}return removed?Response.json({}, {status:404}):Response.json({name:host,projectId:routingScope.projectId,gitBranch:routingScope.gitBranch});},{canMutate:()=>true});assert.deepEqual(await own.remove(host,async()=>{}),{removed:true});assert.equal(writes,1);
});
test('GCP keyless credentials are identity-bound, short-lived, single-flight and renewed before expiry',async()=>{
 let at=Date.now(),identity='oidc_one',calls=0;const request=async url=>{calls++;return Response.json(String(url).includes('sts.googleapis')?{access_token:'federated'}:{accessToken:'short_lived_'+identity,expireTime:new Date(at+600000).toISOString()});};
 const token=createPreviewTokenProvider({oidc:async()=>identity,request,env,now:()=>at});assert.equal((await Promise.all([token(),token(),token()])).length,3);assert.equal(calls,2);await token();assert.equal(calls,2);at+=550001;await token();assert.equal(calls,4);identity='oidc_two';assert.equal(await token(),'short_lived_oidc_two');assert.equal(calls,6);
});
test('Firestore memoization is per transaction attempt and clones data; it never permits reads after writes',async()=>{
 let calls=0;const db=new Firestore('fixture');db.call=async path=>path.endsWith(':beginTransaction')?{transaction:'snapshot'}:{};db.get=async()=>{calls++;return {value:1};};
 await db.runTransaction(async tx=>{const [a,b]=await Promise.all([tx.get('one'),tx.get('one')]);a.value=9;assert.equal(b.value,1);tx.set('one',{value:2});assert.throws(()=>tx.get('one'),/reads-before-writes/);});assert.equal(calls,1);await db.runTransaction(tx=>tx.get('one'));assert.equal(calls,2);
});
test('controlled test operations reject ordinary subscribers and unconfigured hosts before touching fixtures',async()=>{
 const db=new Store(),handler=createDomainTestHandler({identity:async()=>({uid:'ordinary'}),connect:async()=>db,env:{...env,TPX_CUSTOM_DOMAIN_TEST_HOSTNAME:controlledTestHostname}});
 const result={};const res={setHeader(){},status(status){result.status=status;return this;},json(data){result.data=data;return this;}};
 await handler({method:'POST',headers:{host:'preview.travelprox.com',origin:'https://preview.travelprox.com'},body:{operation:'prepare'}},res);assert.equal(result.status,403);assert.equal(db.docs.size,0);
});
test('authorized preparation creates an isolated fixture and exact TXT challenge while preserving founder records',async t=>{
 const original=process.env.TPX_CUSTOM_DOMAIN_TEST_HOSTNAME;process.env.TPX_CUSTOM_DOMAIN_TEST_HOSTNAME=controlledTestHostname;t.after(()=>{if(original===undefined)delete process.env.TPX_CUSTOM_DOMAIN_TEST_HOSTNAME;else process.env.TPX_CUSTOM_DOMAIN_TEST_HOSTNAME=original;});
 const db=new Store(),operator='founder',grant={status:'active',source:'complimentary',plan:'first',lifetime:true,validUntil:null};
 db.docs.set('platformAdmins/'+operator,{active:true,role:'super-admin'});db.docs.set('workspaces/founder/entitlements/current',grant);
 const handler=createDomainTestHandler({identity:async()=>({uid:operator}),connect:async()=>db,env:{...env,TPX_CUSTOM_DOMAIN_TEST_HOSTNAME:controlledTestHostname}});
 const result={};const res={setHeader(){},status(status){result.status=status;return this;},json(data){result.data=data;return this;}};
 await handler({method:'POST',headers:{host:'preview.travelprox.com',origin:'https://preview.travelprox.com'},body:{operation:'prepare'}},res);
 assert.equal(result.status,200);assert.equal(result.data.verification.recordName,'_tpx-verify.'+controlledTestHostname);assert.match(result.data.verification.recordValue,/^tpx-domain-verification=[a-f0-9]{64}$/);
 const record=[...db.docs.entries()].find(([path])=>path.startsWith('platformDomainTests/'))[1];assert.ok(record.uid.startsWith('domain-test-'));assert.equal(record.operatorUid,operator);
 assert.equal(db.docs.get('published/'+record.workspaceId+'_site').ownerUid,record.uid);assert.deepEqual(db.docs.get('workspaces/founder/entitlements/current'),grant);assert.equal(db.docs.get('platformAdmins/'+operator).role,'super-admin');
 const serialized=JSON.stringify([...db.docs]);assert.equal(serialized.includes(result.data.verification.recordValue),false);
});
