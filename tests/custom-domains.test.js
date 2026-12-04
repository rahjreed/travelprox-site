import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCustomDomain} from '../server/domain-names.js';
import {customDomainAction,readCustomDomain,verifyCustomDomainOwnership,verifyCustomDomainProvider,resolveConnectedCustomDomain,customDomainId,customDomainOrigin} from '../server/custom-domains.js';
import {provisionIndividual,accountSummary} from '../server/accounts.js';
import {saveMemberState,publishAsset} from '../server/member.js';
import {readPublication} from '../server/public-marketing.js';
import {encode,decode} from '../server/firestore.js';
import {createHandler} from '../api/member.js';
import {HttpError} from '../server/http.js';
class Store {
  docs=new Map();queue=Promise.resolve();
  async runTransaction(fn){const previous=this.queue;let done;this.queue=new Promise(r=>done=r);await previous;const copy=structuredClone(this.docs);let writing=false;try{const result=await fn({get:async key=>{assert.equal(writing,false);return structuredClone(copy.get(key)||null);},set:(key,value,create)=>{writing=true;if(create)assert.equal(copy.has(key),false);copy.set(key,structuredClone(value));},delete:key=>{writing=true;copy.delete(key);}});this.docs=copy;return result;}finally{done();}}
}
const owner={uid:'domain-owner',email:'owner@example.invalid',name:'Owner'},other={uid:'domain-other',email:'other@example.invalid',name:'Other'};
const website={template:'travel-education',brandName:'Agency',primary:'#0f172a',accent:'#fbbf24',domain:'',whiteLabel:false};
async function fixture(){
  const db=new Store(),now=Date.now(),workspaces={};
  for(const user of [owner,other]){const {workspaceId}=await provisionIndividual(db,user);workspaces[user.uid]=workspaceId;db.docs.set('workspaces/'+workspaceId+'/entitlements/current',{status:'active',source:'subscription',plan:'business',lifetime:false,validUntil:new Date(now+7*86400000).toISOString()});db.docs.set('workspaces/'+workspaceId+'/billing/test',{status:'complete',currentPlan:'business',customerId:'cus_'+user.uid});await saveMemberState(db,user.uid,{resource:'website',data:{...website},revision:0});await publishAsset(db,user.uid,{type:'site',publish:true});}
  return {db,now,workspaces,workspaceId:workspaces[owner.uid]};
}
const host='travel.example.com';
const claim=(f,uid=owner.uid,hostname=host)=>customDomainAction(f.db,uid,{action:'domain',operation:'claim',hostname},{now:f.now});
const challenge=(f,revision,uid=owner.uid)=>customDomainAction(f.db,uid,{action:'domain',operation:'challenge',hostname:host,revision},{now:f.now});
const reject=(fn,code)=>assert.rejects(fn,e=>e.message===code);
const config={projectId:'prj_target',teamId:'team_target',gitBranch:'preview/multi-tenant-foundation'};
const facts=(f,args)=>({...args,verified:true,configured:true,tlsReady:true,observedAt:new Date(f.now).toISOString()});
async function verified(f,t){
  const old=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';t.after(()=>{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;});
  const first=await claim(f),issued=await challenge(f,first.domain.revision);
  const txt=await verifyCustomDomainOwnership(f.db,owner.uid,{hostname:host,revision:issued.domain.revision},{now:f.now,resolveTxt:async name=>{assert.equal(name,'_tpx-verify.'+host);return [[issued.verification.recordValue.slice(0,30),issued.verification.recordValue.slice(30)]];}});
  const result=await verifyCustomDomainProvider(f.db,owner.uid,{hostname:host,revision:txt.domain.revision},{...config,now:f.now,verify:async args=>facts(f,args)});
  return result;
}
test('normalization canonicalizes case, trailing dot and IDN while retaining explicit subdomains',()=>{
  assert.equal(normalizeCustomDomain(' Travel.Example.COM. '),host);assert.equal(normalizeCustomDomain('BÜCHER.de'),'xn--bcher-kva.de');assert.equal(customDomainId(host),customDomainId('TRAVEL.EXAMPLE.COM.'));assert.equal(normalizeCustomDomain('www.agency.co.uk'),'www.agency.co.uk');
});
for(const invalid of ['https://example.com','example.com/path','example.com:443','me@example.com','*.example.com','example.com?x=1','example.com#x','127.0.0.1','0x7f.1','[::1]','localhost','internal.local','com','co.uk','github.io','my-site.github.io','my-site.vercel.app','example..com','-bad.com','bad-.com','bad_name.com','ex ample.com','exa\u0000mple.com','exam\u200bple.com','example.com..','%65xample.com','a'.repeat(64)+'.com'])test('reject invalid or private hostname '+JSON.stringify(invalid),()=>{
  assert.throws(()=>normalizeCustomDomain(invalid),e=>e.status===400);
});
test('platform domains are reserved, and public-suffix validation cannot be bypassed by case or IDNA separators',()=>{
  for(const name of ['travelprox.com','preview.TRAVELPROX.com.','callistadigital.com','www.callistadigital.com','user.vercel。app'])assert.throws(()=>normalizeCustomDomain(name),e=>e.status===400);
});
test('only eligible Business and First Class owners can claim a published site domain',async()=>{
  for(const plan of ['launch','economy','business','first']){const f=await fixture();f.db.docs.get('workspaces/'+f.workspaceId+'/entitlements/current').plan=plan;if(['business','first'].includes(plan))assert.equal((await claim(f)).domain.status,'pending');else await reject(()=>claim(f),'custom-domain-membership-required');}
  const f=await fixture();f.db.docs.delete('published/'+f.workspaceId+'_site');await reject(()=>claim(f),'published-website-required');f.db.docs.get('workspaces/'+f.workspaceId+'/entitlements/current').validUntil='2000-01-01';await reject(()=>claim(f),'custom-domain-membership-required');
});
test('saved domain preferences normalize without claiming, connecting or changing published URLs',async()=>{
  const f=await fixture();await saveMemberState(f.db,owner.uid,{resource:'website',revision:1,data:{...website,domain:' BÜCHER.de. '}});assert.equal(f.db.docs.get('workspaces/'+f.workspaceId+'/state/website').data.domain,'xn--bcher-kva.de');assert.equal((await readCustomDomain(f.db,owner.uid)).domain,null);
  const published=await publishAsset(f.db,owner.uid,{type:'site',publish:true});assert.equal(published.url,'/p/?id='+f.workspaceId+'_site');assert.equal((await readPublication(f.db,published.id)).data.domain,'xn--bcher-kva.de');
  await reject(()=>saveMemberState(f.db,owner.uid,{resource:'website',revision:2,data:{...website,domain:'https://example.com'}}),'invalid-domain');
});
test('concurrent duplicate claims are atomic, idempotent and cannot cross workspace ownership',async()=>{
  const f=await fixture(),results=await Promise.allSettled([claim(f),claim(f,other.uid,'TRAVEL.EXAMPLE.COM.'),claim(f)]);
  assert.equal([...f.db.docs.keys()].filter(k=>k.startsWith('customDomains/')).length,1);assert.ok(results.some(r=>r.status==='fulfilled'));assert.equal(results.filter(r=>r.status==='rejected').length,1);
  const existing=f.db.docs.get('customDomains/'+customDomainId(host)),uid=existing.ownerUid;
  assert.equal((await claim(f,uid)).domain.revision,1);const intruder=uid===owner.uid?other.uid:owner.uid;
  await reject(()=>claim(f,intruder),'domain-already-claimed');await reject(()=>challenge(f,1,intruder),'domain-claim-not-found');await reject(()=>customDomainAction(f.db,intruder,{action:'domain',operation:'disconnect',hostname:host,revision:1}),'domain-claim-not-found');
});
test('one workspace claim and reserved disconnected tombstones prevent silent domain reassignment',async()=>{
  const f=await fixture(),first=await claim(f);await reject(()=>claim(f,owner.uid,'different.example.com'),'workspace-domain-already-claimed');
  const result=await customDomainAction(f.db,owner.uid,{action:'domain',operation:'disconnect',hostname:host,revision:first.domain.revision},{now:f.now});assert.equal(result.domain.status,'disconnected');await reject(()=>claim(f,other.uid),'domain-already-claimed');assert.equal((await claim(f)).domain.status,'pending');
});
test('TXT challenges are random, hashed, bound to workspace/host and cannot be forged by caller flags',async()=>{
  const f=await fixture(),first=await claim(f),issued=await challenge(f,first.domain.revision),raw=JSON.stringify([...f.db.docs.values()]);
  assert.equal(issued.domain.status,'verification_required');assert.match(issued.verification.recordValue,/^tpx-domain-verification=[a-f0-9]{64}$/);assert.equal(raw.includes(issued.verification.recordValue),false);assert.equal(JSON.stringify(await readCustomDomain(f.db,owner.uid)).includes(issued.verification.recordValue),false);
  for(const extra of [{verified:true},{workspaceId:f.workspaces[other.uid]},{status:'connected'},{ownerUid:other.uid}])await reject(()=>customDomainAction(f.db,owner.uid,{action:'domain',operation:'challenge',hostname:host,revision:issued.domain.revision,...extra}),'invalid-domain-action');
  await reject(()=>customDomainAction(f.db,owner.uid,{action:'domain',operation:'connect',hostname:host}),'invalid-domain-action');
});
test('wrong and expired DNS proofs fail closed; rotating invalidates old proofs',async()=>{
  const f=await fixture(),a=await claim(f),one=await challenge(f,a.domain.revision),two=await challenge(f,one.domain.revision);
  const failed=await verifyCustomDomainOwnership(f.db,owner.uid,{hostname:host,revision:two.domain.revision},{now:f.now,resolveTxt:async()=>[[one.verification.recordValue]]});assert.equal(failed.domain.status,'failed');
  const retry=await verifyCustomDomainOwnership(f.db,owner.uid,{hostname:host,revision:failed.domain.revision},{now:f.now,resolveTxt:async()=>[[two.verification.recordValue]]});assert.equal(retry.domain.status,'verification_required');assert.equal(retry.domain.verification.ownershipVerified,true);
  await reject(()=>verifyCustomDomainOwnership(f.db,owner.uid,{hostname:host,revision:retry.domain.revision},{now:f.now+86400001,resolveTxt:async()=>[[two.verification.recordValue]]}),'domain-challenge-expired');
});
test('TXT verification alone never connects a domain; CD1 has no configured DNS/provider adapters',async()=>{
  const f=await fixture(),first=await claim(f),issued=await challenge(f,first.domain.revision);
  await reject(()=>verifyCustomDomainOwnership(f.db,owner.uid,{hostname:host,revision:issued.domain.revision}),'domain-verifier-not-configured');
  const checked=await verifyCustomDomainOwnership(f.db,owner.uid,{hostname:host,revision:issued.domain.revision},{now:f.now,resolveTxt:async()=>[[issued.verification.recordValue]]});assert.equal(checked.domain.status,'verification_required');assert.equal(checked.domain.effectiveConnected,false);
  await reject(()=>verifyCustomDomainProvider(f.db,owner.uid,{hostname:host,revision:checked.domain.revision}),'domain-provider-not-configured');assert.equal(await resolveConnectedCustomDomain(f.db,host,config),null);
});
test('connected requires fresh provider ownership, DNS configuration, TLS and exact project/workspace binding',async t=>{
  const f=await fixture(),old=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';t.after(()=>{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;});
  const first=await claim(f),issued=await challenge(f,first.domain.revision),checked=await verifyCustomDomainOwnership(f.db,owner.uid,{hostname:host,revision:issued.domain.revision},{now:f.now,resolveTxt:async()=>[[issued.verification.recordValue]]});
  for(const change of [{verified:false},{tlsReady:false},{configured:false},{projectId:'other'},{teamId:'other'},{gitBranch:'production'},{workspaceId:f.workspaces[other.uid]},{hostname:'other.example.com'},{observedAt:'2000-01-01'}])await reject(()=>verifyCustomDomainProvider(f.db,owner.uid,{hostname:host,revision:checked.domain.revision},{...config,now:f.now,verify:async args=>({...facts(f,args),...change})}),'domain-provider-not-verified');
  const result=await verifyCustomDomainProvider(f.db,owner.uid,{hostname:host,revision:checked.domain.revision},{...config,now:f.now,verify:async args=>facts(f,args)});assert.equal(result.domain.status,'connected');assert.deepEqual(await resolveConnectedCustomDomain(f.db,host,{...config,now:f.now}),{publicationId:f.workspaceId+'_site',publishedUrl:'/p/?id='+f.workspaceId+'_site'});
});
test('disconnect and challenge rotation during DNS checks defeat stale worker responses',async()=>{
  const f=await fixture(),first=await claim(f),issued=await challenge(f,first.domain.revision);
  await reject(()=>verifyCustomDomainOwnership(f.db,owner.uid,{hostname:host,revision:issued.domain.revision},{now:f.now,resolveTxt:async()=>{await customDomainAction(f.db,owner.uid,{action:'domain',operation:'disconnect',hostname:host,revision:issued.domain.revision},{now:f.now});return [[issued.verification.recordValue]];}}),'domain-claim-changed');assert.equal((await readCustomDomain(f.db,owner.uid)).domain.status,'disconnected');
});
test('downgrade, unpublished site, stale verification and foreign project deny resolution while original URLs survive',async t=>{
  const f=await fixture();await verified(f,t);assert.equal(await resolveConnectedCustomDomain(f.db,host,{...config,projectId:'foreign',now:f.now}),null);assert.equal(await resolveConnectedCustomDomain(f.db,host,{...config,now:f.now+86400001}),null);
  f.db.docs.get('workspaces/'+f.workspaceId+'/entitlements/current').plan='economy';assert.equal(await resolveConnectedCustomDomain(f.db,host,{...config,now:f.now}),null);assert.equal((await readPublication(f.db,f.workspaceId+'_site')).type,'site');
  const state=await readCustomDomain(f.db,owner.uid);assert.equal(state.domain.eligible,false);assert.equal((await customDomainAction(f.db,owner.uid,{action:'domain',operation:'disconnect',hostname:host,revision:state.domain.revision})).domain.status,'disconnected');
  f.db.docs.delete('published/'+f.workspaceId+'_site');assert.equal(await resolveConnectedCustomDomain(f.db,host,config),null);
});
test('domain operations preserve founder lifetime, Super Admin, billing records, site URLs and XP',async()=>{
  const f=await fixture(),grantPath='workspaces/'+f.workspaceId+'/entitlements/current';f.db.docs.set(grantPath,{status:'active',source:'complimentary',plan:'first',lifetime:true,validUntil:null});f.db.docs.set('platformAdmins/'+owner.uid,{active:true,role:'super-admin'});
  const protectedPaths=[grantPath,'platformAdmins/'+owner.uid,'workspaces/'+f.workspaceId+'/billing/test','published/'+f.workspaceId+'_site','workspaces/'+f.workspaceId+'/state/accomplishments'];const before=protectedPaths.map(k=>structuredClone(f.db.docs.get(k)));
  const c=await claim(f);await challenge(f,c.domain.revision);assert.deepEqual(protectedPaths.map(k=>f.db.docs.get(k)),before);assert.equal((await accountSummary(f.db,owner.uid)).superAdmin,true);assert.equal((await accountSummary(f.db,owner.uid)).entitlements.lifetime,true);
});
test('Firestore codec round trips domain challenge records without plaintext proofs or lost revisions',async()=>{
  const f=await fixture(),first=await claim(f);await challenge(f,first.domain.revision);for(const [k,v]of f.db.docs)f.db.docs.set(k,decode(encode(v)));assert.equal((await readCustomDomain(f.db,owner.uid)).domain.revision,2);
});
test('member API enforces authentication, preview scope, origin, exact fields and tenant inference',async t=>{
  const f=await fixture(),old=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';t.after(()=>{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;});
  const handler=createHandler({identity:async req=>{if(req.headers.authorization!=='Bearer fixture')throw new HttpError(401,'authentication-required');return owner;},connect:async()=>f.db});
  const call=async({method='POST',headers={authorization:'Bearer fixture',origin:customDomainOrigin},body={action:'domain',operation:'claim',hostname:host},query={}}={})=>{const res={setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;}};await handler({method,headers,body,query},res);return res;};
  assert.equal((await call({headers:{}})).code,401);assert.equal((await call({headers:{authorization:'Bearer fixture',origin:'https://foreign.example'}})).code,403);assert.equal((await call({body:{action:'domain',operation:'claim',hostname:host,status:'connected'}})).code,400);
  assert.equal((await call()).data.domain.status,'pending');assert.equal((await call({method:'GET',query:{action:'domains',workspaceId:f.workspaces[other.uid]}})).data.domain.hostname,host);
  process.env.VERCEL_ENV='production';assert.equal((await call()).code,404);
});
