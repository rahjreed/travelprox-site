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
import {domainAutomationConfig,trustedTxtResolver,vercelDomainAdapter as runtimeDomainAdapter} from '../server/domain-verification.js';
const vercelDomainAdapter=(config,request)=>runtimeDomainAdapter(config,request,{canMutate:()=>true,checkTls:async()=>({tlsReady:false})});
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
test('only eligible Business and First Class owners can reserve a domain before publishing',async()=>{
  for(const plan of ['launch','economy','business','first','first_arcade']){const f=await fixture();f.db.docs.get('workspaces/'+f.workspaceId+'/entitlements/current').plan=plan;if(['business','first','first_arcade'].includes(plan))assert.equal((await claim(f)).domain.status,'pending');else await reject(()=>claim(f),'custom-domain-membership-required');}
  const f=await fixture();f.db.docs.delete('published/'+f.workspaceId+'_site');assert.equal((await claim(f)).domain.effectiveConnected,false);f.db.docs.get('workspaces/'+f.workspaceId+'/entitlements/current').validUntil='2000-01-01';await reject(()=>claim(f),'custom-domain-membership-required');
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

const previewEnv={
  VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/multi-tenant-foundation',
  TPX_CUSTOM_DOMAIN_AUTOMATION:'true',TPX_CUSTOM_DOMAIN_GIT_BRANCH:'preview/multi-tenant-foundation',
  TPX_CUSTOM_DOMAIN_TEST_HOSTNAME:'travel.example.com',TPX_CUSTOM_DOMAIN_MUTATIONS_UNTIL:new Date(Date.now()+600000).toISOString(),
  TPX_CUSTOM_DOMAIN_PROJECT_ID:'prj_Aq1TPI8o96wpIBAJkATXtw4LOgPn',
  TPX_CUSTOM_DOMAIN_TEAM_ID:'team_4DmeYQFJsRmDgmNg1LLsxfid',
  TPX_VERCEL_INTEGRATION_AUTH_ENABLED:'true',TPX_VERCEL_INTEGRATION_CLIENT_ID:'oac_fixture',
  TPX_VERCEL_INTEGRATION_CLIENT_SECRET:'fixture_secret_not_real',TPX_VERCEL_INTEGRATION_TOKEN_KEY:'a'.repeat(64)
};
const providerConfig={...domainAutomationConfig(previewEnv),token:'fixture_token_not_a_secret',getAccessToken:async()=>providerConfig.token};
const {projectId,teamId,gitBranch}=providerConfig;
const scope={projectId,teamId,gitBranch};
const providerDomain={name:host,projectId,gitBranch,verified:false,redirect:null,customEnvironmentId:null,
  verification:[{type:'TXT',domain:'_vercel.example.com',value:'vc-domain-verify='+host+',proof'}]};
const providerDns={
  misconfigured:true,recommendedIPv4:[{rank:1,value:['192.0.2.25','invalid']}],
  recommendedCNAME:[{rank:2,value:'unique-target.example.net.'}]
};
const response=(data,status=200,headers)=>Response.json(data,{status,headers});
const begin=async f=>challenge(f,(await claim(f)).domain.revision);
const verify=(f,issued,automation,options={})=>customDomainAction(f.db,owner.uid,{
  action:'domain',operation:'verify',hostname:host,revision:issued.domain.revision
},{now:f.now,automation,...options});
const testAutomation=(issued,output={})=>({
  scope,resolveTxt:async()=>[[issued.verification.recordValue]],
  verifyDomain:async()=>({hostname:host,...scope,verified:true,configured:true,ownershipRecords:[],records:[],...output})
});

test('CD2A automation requires all credentials and the exact runtime project, team and preview branch',()=>{
  assert.ok(providerConfig);
  for(const override of [
    {VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'preview/other'},{VERCEL_GIT_COMMIT_REF:undefined},
    {VERCEL_PROJECT_ID:'prj_other'},{TPX_CUSTOM_DOMAIN_AUTOMATION:'false'},
    {TPX_VERCEL_INTEGRATION_CLIENT_SECRET:''},{TPX_VERCEL_INTEGRATION_CLIENT_SECRET:'bad\nheader'},
    {TPX_VERCEL_INTEGRATION_AUTH_ENABLED:'false'},{TPX_VERCEL_INTEGRATION_TOKEN_KEY:''},
    {TPX_CUSTOM_DOMAIN_PROJECT_ID:'prj_other'},{TPX_CUSTOM_DOMAIN_TEAM_ID:'team_other'},
    {TPX_CUSTOM_DOMAIN_GIT_BRANCH:'main'}
  ])assert.equal(domainAutomationConfig({...previewEnv,...override}),null);
});

test('the trusted HTTPS resolver retries transient DNS and returns only exact-owner TXT chunks',async()=>{
  const name='_tpx-verify.'+host;
  let calls=0;
  const resolver=trustedTxtResolver(async(url,options)=>{
    assert.equal(url.origin,'https://dns.google');
    assert.equal(url.searchParams.get('name'),name);
    assert.equal(url.searchParams.get('type'),'TXT');
    assert.equal(options.redirect,'error');
    assert.ok(options.signal instanceof AbortSignal);
    if(++calls===1)return response({Status:2});
    return response({Status:0,Answer:[
      {name,type:5,data:'alias.example.net.'},
      {name:'alias.example.net.',type:16,data:'"attacker-controlled"'},
      {name:name.toUpperCase()+'.',type:16,data:'"tpx-domain-verification=" "abcd"'},
      {name,type:16,data:'"contains spaces"'}
    ]});
  });
  assert.deepEqual(await resolver(name),[['tpx-domain-verification=','abcd']]);
  assert.equal(calls,2);
  await reject(()=>resolver('_tpx-verify.127.0.0.1'),'invalid-domain');
  assert.equal(calls,2);
  assert.deepEqual(await trustedTxtResolver(async()=>response({Status:3}))(name),[]);
  let failures=0;
  await reject(()=>trustedTxtResolver(async()=>{failures++;throw new Error('network');})(name),'dns-lookup-failed');
  assert.equal(failures,2);
});

test('live Google DNS unquoted TXT representation verifies the exact workspace challenge',async()=>{
  const f=await fixture(),issued=await begin(f),name='_tpx-verify.'+host;
  const resolveTxt=trustedTxtResolver(async()=>response({Status:0,TC:false,Answer:[
    {name:name+'.',type:16,TTL:60,data:issued.verification.recordValue},
    {name:'foreign.example.net.',type:16,data:issued.verification.recordValue},
    {name,type:16,data:'invalid value'},
    {name,type:16,data:'"unterminated'}
  ]}));
  assert.deepEqual(await resolveTxt(name),[[issued.verification.recordValue]]);
  const result=await customDomainAction(f.db,owner.uid,{action:'domain',operation:'verify',hostname:host,revision:issued.domain.revision},{now:f.now,automation:{resolveTxt,scope:config,verifyDomain:async hostname=>({...config,hostname,verified:true,configured:true})}});
  assert.equal(result.domain.verification.ownershipVerified,true);
});

test('CD2A never contacts Vercel when disabled, the challenge is expired, or TXT proof fails',async()=>{
  const f=await fixture(),issued=await begin(f);
  let providerCalls=0;
  const automation={...testAutomation(issued),resolveTxt:async()=>[['incorrect']],verifyDomain:async()=>{providerCalls++;}};
  await reject(()=>verify(f,issued,null),'domain-automation-not-configured');
  await reject(()=>verify(f,issued,automation,{now:f.now+86400001}),'domain-challenge-expired');
  const result=await verify(f,issued,automation);
  assert.equal(providerCalls,0);
  assert.equal(result.domain.failure,'txt-not-found');
  assert.equal(result.domain.integration.status,'txt_required');
  assert.equal(result.domain.verification.ownershipVerified,false);
});

test('the Vercel adapter scopes every request, only attaches once, and retrieves actual ranked records',async()=>{
  const calls=[];
  let domain=null;
  let mutations=0;
  const adapter=vercelDomainAdapter(providerConfig,async(url,options)=>{
    calls.push([options.method,url.pathname]);
    assert.equal(url.origin,'https://api.vercel.com');
    assert.equal(url.searchParams.get('teamId'),teamId);
    assert.equal(options.headers.Authorization,'Bearer '+providerConfig.token);
    assert.equal(options.redirect,'error');
    if(url.pathname.endsWith('/config')){
      assert.equal(url.pathname,'/v6/domains/'+host+'/config');
      assert.equal(url.searchParams.get('projectIdOrName'),projectId);
      return response(providerDns);
    }
    if(url.pathname.endsWith('/verify')){
      assert.equal(url.pathname,'/v9/projects/'+projectId+'/domains/'+host+'/verify');
      assert.equal(options.method,'POST');
      return response({error:{code:'missing_verification'}},400);
    }
    if(options.method==='POST'){
      assert.equal(url.pathname,'/v10/projects/'+projectId+'/domains');
      assert.deepEqual(JSON.parse(options.body),{name:host,gitBranch});
      domain=providerDomain;
      throw new Error('lost response after add');
    }
    assert.equal(url.pathname,'/v9/projects/'+projectId+'/domains/'+host);
    return domain?response(domain):response({error:{code:'not_found'}},404);
  });
  const result=await adapter(host,async()=>{mutations++;});
  assert.equal(result.verified,false);
  assert.equal(result.configured,false);
  assert.deepEqual(result.records,[{type:'A',value:'192.0.2.25',rank:1},{type:'CNAME',value:'unique-target.example.net.',rank:2}]);
  assert.deepEqual(result.ownershipRecords,[{type:'TXT',name:'_vercel.example.com',value:providerDomain.verification[0].value}]);
  assert.equal(mutations,2);
  domain={...providerDomain,verified:true};
  const reconciled=await adapter(host,()=>assert.fail('verified attachment needs no mutation'));
  assert.equal(reconciled.verified,true);
  assert.deepEqual(reconciled.ownershipRecords,[]);
  assert.equal(calls.filter(([method,path])=>method==='POST'&&path.endsWith('/domains')).length,1);
});

test('Vercel conflicts and scope mismatches never cause reassignment, deletion or DNS writes',async()=>{
  const calls=[];
  const adapter=vercelDomainAdapter(providerConfig,async(url,{method})=>{
    calls.push([url.pathname,method]);
    return method==='GET'?response({},404):response({error:{code:'domain_already_in_use'}},409);
  });
  await reject(()=>adapter(host,async()=>{}),'vercel-domain-conflict');
  assert.deepEqual(calls.map(call=>call[1]),['GET','POST','GET']);
  for(const change of [{projectId:'prj_other'},{name:'other.example.com'},{gitBranch:null},{gitBranch:'main'},
    {redirect:'other.example.com'},{customEnvironmentId:'env_123'}]){
    const foreign=vercelDomainAdapter(providerConfig,async()=>response({...providerDomain,...change}));
    await reject(()=>foreign(host,()=>assert.fail('unexpected mutation')),'vercel-domain-scope-mismatch');
  }
});

test('Vercel reads retry once on transient errors, while permission failures and rate limits surface safely',async()=>{
  let calls=0;
  const denied=vercelDomainAdapter(providerConfig,async()=>{
    if(++calls===1)return response({},503);
    return response({message:providerConfig.token},403);
  });
  await assert.rejects(()=>denied(host,()=>assert.fail('unexpected mutation')),error=>
    error.message==='vercel-permission-required'&&!JSON.stringify(error).includes(providerConfig.token));
  assert.equal(calls,2);
  let limitedCalls=0;
  const limited=vercelDomainAdapter(providerConfig,async()=>{limitedCalls++;return response({},429,{'Retry-After':'180'});});
  await assert.rejects(()=>limited(host,()=>assert.fail('unexpected mutation')),error=>
    error.message==='vercel-rate-limited'&&error.retryAfterMs===180000);
  assert.equal(limitedCalls,1);
});

test('CD2A shows ownership and DNS progress without granting a connection',async()=>{
  const f=await fixture(),issued=await begin(f);
  const pending=await verify(f,issued,testAutomation(issued,{verified:false,configured:false,
    ownershipRecords:[{type:'TXT',name:'_vercel.example.com',value:'provider-proof'}],
    records:[{type:'CNAME',value:'unique-target.example.net.',rank:1}]
  }));
  assert.equal(pending.domain.status,'verification_required');
  assert.equal(pending.domain.integration.status,'vercel_ownership_required');
  assert.equal(pending.domain.integration.dnsRecords[0].name,host);
  assert.equal(pending.domain.integration.ownershipRecords[0].value,'provider-proof');
  await reject(()=>verify(f,pending,testAutomation(issued)),'domain-verification-rate-limited');
  const dns=await verify(f,pending,testAutomation(issued,{configured:false}),{now:f.now+30000});
  assert.equal(dns.domain.integration.status,'dns_configuration_required');
  const result=await verify(f,dns,testAutomation(issued),{now:f.now+60000});
  assert.equal(result.domain.integration.status,'provider_verified');
  assert.equal(result.domain.verification.ownershipVerified,true);
  assert.equal(result.domain.status,'verification_required');
  assert.equal(result.domain.effectiveConnected,false);
  assert.equal(await resolveConnectedCustomDomain(f.db,host,scope),null);
  assert.equal((await readPublication(f.db,f.workspaceId+'_site')).type,'site');
  const stored=f.db.docs.get('customDomains/'+customDomainId(host));
  assert.deepEqual(decode(encode(stored)),stored);
  for(const secret of [issued.verification.recordValue,providerConfig.token])assert.equal(JSON.stringify([...f.db.docs.values()]).includes(secret),false);
});

test('CD2A checks owner, pointer, membership and publication before network activity and before writes',async()=>{
  const f=await fixture(),issued=await begin(f);
  const noDns={...testAutomation(issued),resolveTxt:()=>assert.fail('unexpected DNS')};
  const input={action:'domain',operation:'verify',hostname:host,revision:issued.domain.revision};
  await reject(()=>customDomainAction(f.db,other.uid,input,{automation:noDns,now:f.now}),'domain-claim-not-found');
  const pointer='workspaces/'+f.workspaceId+'/domains/primary',saved=f.db.docs.get(pointer);
  f.db.docs.delete(pointer);
  await reject(()=>verify(f,issued,noDns),'domain-pointer-mismatch');
  f.db.docs.set(pointer,saved);
  const site='published/'+f.workspaceId+'_site',publication=f.db.docs.get(site);
  f.db.docs.delete(site);
  await reject(()=>verify(f,issued,noDns),'published-website-required');
  f.db.docs.set(site,publication);
  const grant=f.db.docs.get('workspaces/'+f.workspaceId+'/entitlements/current');
  grant.plan='economy';
  await reject(()=>verify(f,issued,noDns),'custom-domain-membership-required');
  grant.plan='business';
  await reject(()=>verify(f,issued,{...testAutomation(issued),verifyDomain:async(hostname,guard)=>{
    assert.equal(hostname,host);
    f.db.docs.get('workspaces/'+f.workspaceId+'/entitlements/current').plan='economy';
    await guard();
    assert.fail('provider write after downgrade');
  }}),'custom-domain-membership-required');
  assert.equal((await readCustomDomain(f.db,owner.uid)).domain.verification.ownershipVerified,false);
});

test('CD2A serializes checks and blocks stale worker writes after lease expiry and disconnect',async()=>{
  const f=await fixture(),issued=await begin(f);
  let started,release,now=f.now;
  const waiting=new Promise(resolve=>{started=resolve;});
  const pending=verify(f,issued,{
    ...testAutomation(issued),
    resolveTxt:async()=>{started();await new Promise(resolve=>{release=resolve;});return [[issued.verification.recordValue]];},
    verifyDomain:()=>assert.fail('stale worker called the provider')
  },{get now(){return now;}});
  await waiting;
  assert.equal((await readCustomDomain(f.db,owner.uid,{now})).domain.integration.status,'checking');
  await reject(()=>verify(f,issued,testAutomation(issued)),'domain-verification-in-progress');
  await reject(()=>challenge(f,issued.domain.revision),'domain-verification-in-progress');
  const disconnect=()=>customDomainAction(f.db,owner.uid,{
    action:'domain',operation:'disconnect',hostname:host,revision:issued.domain.revision
  },{now});
  // Disconnect is an immediate kill switch, including an in-flight verifier.
  assert.equal((await disconnect()).domain.status,'disconnected');
  release();
  await reject(()=>pending,'domain-claim-changed');
  assert.equal((await readCustomDomain(f.db,owner.uid,{now})).domain.integration,null);
});

test('CD2A retains the rate limit after challenge rotation and obeys provider Retry-After',async()=>{
  const f=await fixture(),issued=await begin(f),automation=testAutomation(issued);
  automation.verifyDomain=async()=>{throw Object.assign(new HttpError(503,'vercel-rate-limited'),{retryAfterMs:180000});};
  const result=await verify(f,issued,automation);
  assert.equal(result.domain.failure,'vercel-rate-limited');
  assert.equal(result.domain.integration.nextCheckAt,new Date(f.now+180000).toISOString());
  const rotated=await challenge(f,result.domain.revision);
  await reject(()=>verify(f,rotated,testAutomation(rotated),{now:f.now+179999}),'domain-verification-rate-limited');
  assert.equal((await verify(f,rotated,testAutomation(rotated),{now:f.now+180000})).domain.integration.status,'provider_verified');
});

test('member verification uses server adapters only, and a disabled deployment fails closed',async t=>{
  const saved=process.env.VERCEL_ENV;
  process.env.VERCEL_ENV='preview';
  t.after(()=>{if(saved===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=saved;});
  const f=await fixture(),issued=await begin(f);
  let enabled=false;
  const handler=createHandler({identity:async()=>owner,connect:async()=>f.db,domainConfig:()=>enabled?providerConfig:null,
    domainAdapters:configuration=>configuration?testAutomation(issued):null});
  const submit=async(extra={},origin=customDomainOrigin,method='POST')=>{
    const res={setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;return this;}};
    await handler({method,headers:{origin},query:{action:'domains'},
      body:{action:'domain',operation:'verify',hostname:host,revision:issued.domain.revision,...extra}},res);
    return res;
  };
  assert.equal((await submit()).data.error,'domain-automation-not-configured');
  assert.equal((await submit({},customDomainOrigin,'GET')).data.automationEnabled,false);
  enabled=true;
  for(const extra of [{verified:true},{projectId:'prj_other'},{workspaceId:'other'},{token:'caller-token'}]){
    assert.equal((await submit(extra)).code,400);
  }
  assert.equal((await submit({},'https://foreign.example')).code,403);
  assert.equal((await submit()).data.domain.integration.status,'provider_verified');
  const state=await submit({},customDomainOrigin,'GET');
  assert.equal(state.data.automationEnabled,true);
  assert.equal(JSON.stringify(state.data).includes(providerConfig.token),false);
});
