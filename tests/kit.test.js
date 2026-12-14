import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {integrationFixture} from './integration-fixture.js';
import {recordMarketing} from '../server/public-marketing.js';
import {kitStatus,startKit,finishKit,configureKit,disconnectKit,drainKit,kitTags,decryptKit,encryptKit,syncKitPublication} from '../server/kit.js';
import {createHandler} from '../api/kit.js';
import {kitRequest} from '../server/kit-provider.js';
import {HttpError} from '../server/http.js';
const keys=['VERCEL_ENV','TPX_KIT_CONNECT_ENABLED','TPX_KIT_CLIENT_ID','TPX_KIT_CLIENT_SECRET','TPX_KIT_TOKEN_KEY'],saved=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
before(()=>Object.assign(process.env,{VERCEL_ENV:'preview',TPX_KIT_CONNECT_ENABLED:'true',TPX_KIT_CLIENT_ID:'local-client',TPX_KIT_CLIENT_SECRET:'local-secret',TPX_KIT_TOKEN_KEY:'ef'.repeat(32)}));
after(()=>{for(const k of keys)if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];});
function provider(accountId=17){
  const calls=[],subscribers=new Map(),tags=new Set(),failure=[];let counter=100,refreshes=0;
  const request=async(url,options)=>{assert.ok(url.startsWith('https://api.kit.com/v4/'));assert.equal(options.redirect,'error');const u=new URL(url),data=options.body?(options.headers['Content-Type']==='application/json'?JSON.parse(options.body):Object.fromEntries(new URLSearchParams(options.body))):null;calls.push({path:u.pathname,query:u.searchParams.toString(),data,authorization:options.headers.Authorization});const rejected=failure.findIndex(f=>f.path===u.pathname);if(rejected>=0){const f=failure.splice(rejected,1)[0];return Response.json({errors:['provider body must never leak']},{status:f.status,headers:{'retry-after':String(f.delay||60)}});}
    if(u.pathname==='/v4/oauth/token'){if(data.grant_type==='refresh_token')refreshes++;return Response.json({access_token:'local-access-'+refreshes,refresh_token:'local-refresh-'+refreshes,expires_in:7200});}
    if(u.pathname==='/v4/oauth/revoke')return new Response('',{status:200});
    assert.match(options.headers.Authorization,/^Bearer local-access-/);
    if(u.pathname==='/v4/account')return Response.json({account:{id:accountId,name:'Isolated Kit '+accountId}});
    if(u.pathname==='/v4/tags'&&options.method==='GET')return Response.json({tags:[{id:7,name:'Approved travel'},{id:8,name:'Approved quiz'}],pagination:{has_next_page:false}});
    if(u.pathname==='/v4/subscribers'&&options.method==='GET'){assert.equal(u.searchParams.get('status'),'all');return Response.json({subscribers:[...subscribers.values()].filter(s=>s.email_address===u.searchParams.get('email_address'))});}
    if(u.pathname==='/v4/subscribers'&&options.method==='POST'){const old=subscribers.get(data.email_address),subscriber=old||{id:counter++,state:data.state,first_name:data.first_name,email_address:data.email_address};subscribers.set(data.email_address,subscriber);return Response.json({subscriber});}
    if(/^\/v4\/subscribers\/\d+$/.test(u.pathname))return Response.json({subscriber:[...subscribers.values()].find(s=>s.id===Number(u.pathname.split('/').pop()))});
    if(/^\/v4\/tags\/\d+\/subscribers\/\d+$/.test(u.pathname)){tags.add(u.pathname);return Response.json({subscriber:{id:Number(u.pathname.split('/').pop())}});}
    throw Error('Unexpected provider call '+u.pathname);
  };
  return {request,calls,subscribers,tags,failure,get refreshes(){return refreshes;}};
}
async function connect(f,p){const start=await startKit(f.db,f.uid);await finishKit(f.db,start.nonce,'local-code',start.nonce,p.request);return start;}
async function enable(f,p,settings={scope:'travel',quizIds:[],tagIds:[]}){const status=await kitStatus(f.db,f.uid);await configureKit(f.db,f.uid,{settings,revision:status.revision,acknowledged:true},p.request);}
const submission=(f,eventId,extra={})=>({action:'submit',id:f.quizId,eventId,source:'Kit local',answers:[0,1],name:'Synthetic Lead',email:eventId+'@example.invalid',contactConsent:true,marketingConsent:true,...extra});
const recordPath=f=>f.path+'/integrations/kit';

test('OAuth is single use, cookie bound, encrypted, tenant bound and paused after connect',async()=>{
  const f=await integrationFixture(),p=provider(),start=await startKit(f.db,f.uid);const url=new URL(start.url);assert.equal(url.searchParams.get('redirect_uri'),'https://preview.travelprox.com/api/kit?callback=1');assert.ok(!start.url.includes('local-secret'));
  await assert.rejects(finishKit(f.db,start.nonce,'code','wrong',p.request),/invalid-oauth-state/);assert.equal(p.calls.length,0);
  await finishKit(f.db,start.nonce,'code',start.nonce,p.request);await assert.rejects(finishKit(f.db,start.nonce,'code',start.nonce,p.request),/expired-oauth-state/);
  const raw=await f.db.get(recordPath(f)),status=await kitStatus(f.db,f.uid);assert.equal(status.connected,true);assert.equal(status.syncEnabled,false);assert.ok(!JSON.stringify(raw).includes('local-access'));assert.ok(!JSON.stringify(status).includes('tokens'));assert.throws(()=>decryptKit(raw.tokens,f.other.workspaceId));assert.equal((await kitStatus(f.db,f.other.uid)).connected,false);
});
test('expired/replaced OAuth and disconnect during callback cannot connect a workspace',async()=>{
  const f=await integrationFixture(),p=provider(),first=await startKit(f.db,f.uid),next=await startKit(f.db,f.uid);await assert.rejects(finishKit(f.db,first.nonce,'code',first.nonce,p.request),/workspace-access-denied/);assert.equal(p.calls.length,0);
  const statePath=[...f.db.docs.keys()].find(k=>k.startsWith('kitOAuth/')&&!f.db.docs.get(k).used&&f.db.docs.get(k).expiresAt);for(const [k,v]of f.db.docs)if(k.startsWith('kitOAuth/'))v.expiresAt=0;assert.ok(statePath);await assert.rejects(finishKit(f.db,next.nonce,'code',next.nonce,p.request),/expired-oauth-state/);
  const third=await startKit(f.db,f.uid);await disconnectKit(f.db,f.uid,p.request);await assert.rejects(finishKit(f.db,third.nonce,'code',third.nonce,p.request),/workspace-access-denied/);assert.equal((await kitStatus(f.db,f.uid)).connected,false);
});
test('one Kit account cannot mix two TPX workspaces, and inactive owners cannot connect',async()=>{
  const f=await integrationFixture(),p=provider();await connect(f,p);const other={...f,...f.other};const attempt=await startKit(f.db,other.uid);await assert.rejects(finishKit(f.db,attempt.nonce,'code',attempt.nonce,p.request),/kit-account-already-assigned/);assert.equal((await kitStatus(f.db,other.uid)).connected,false);
  f.db.docs.get(f.other.path+'/entitlements/current').status='revoked';await assert.rejects(startKit(f.db,other.uid),/membership-required/);assert.equal((await kitStatus(f.db,other.uid)).eligible,false);
});
test('API enforces verified identity, Preview boundary, strict origin and action fields without provider access',async()=>{
  const f=await integrationFixture(),p=provider(),response=()=>({headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(v){this.value=v;return this;},end(){return this;}}),handler=createHandler({identity:async()=>({uid:f.uid}),connect:async()=>f.db,request:p.request});
  for(const input of [{headers:{origin:'https://evil.invalid'},body:{action:'connect'},code:403},{headers:{origin:'https://preview.travelprox.com'},body:{action:'connect',workspaceId:f.other.workspaceId},code:400},{headers:{origin:'https://preview.travelprox.com'},body:{action:'sync',revision:0},code:400}]){const res=response();await handler({method:'POST',query:{},...input},res);assert.equal(res.code,input.code);}
  const forged=response();await createHandler({identity:async()=>{throw new HttpError(403,'email-verification-required');},connect:async()=>{throw Error('not allowed');}})({method:'GET',headers:{},query:{}},forged);assert.equal(forged.code,403);
  process.env.VERCEL_ENV='production';try{const res=response();await handler({method:'GET',headers:{},query:{}},res);assert.equal(res.code,404);}finally{process.env.VERCEL_ENV='preview';}assert.equal(p.calls.length,0);
});
test('configuration validates owned quizzes/account tags, explicit acknowledgement and optimistic revision',async()=>{
  const f=await integrationFixture(),p=provider();await connect(f,p);const status=await kitStatus(f.db,f.uid),base={revision:status.revision,acknowledged:true};assert.equal((await kitTags(f.db,f.uid,p.request)).tags.length,2);
  for(const settings of [{scope:'selected',quizIds:['foreign-quiz'],tagIds:[]},{scope:'selected',quizIds:[],tagIds:[]},{scope:'travel',quizIds:[],tagIds:['999']}])await assert.rejects(configureKit(f.db,f.uid,{...base,settings},p.request),/kit-invalid-/);
  await assert.rejects(configureKit(f.db,f.uid,{...base,acknowledged:false,settings:{scope:'travel',quizIds:[],tagIds:[]}},p.request),/invalid-integration-preferences/);
  await enable(f,p,{scope:'selected',quizIds:['audit-quiz'],tagIds:['7']});await assert.rejects(configureKit(f.db,f.uid,{...base,settings:{scope:'off',quizIds:[],tagIds:[]}},p.request),/save-conflict/);
});
test('lead and queue commit atomically, identical retries do not enqueue twice, minimal payload and tags stay in owner account',async()=>{
  const f=await integrationFixture(),p=provider(),b=provider(18);await connect(f,p);await enable(f,p,{scope:'selected',quizIds:['audit-quiz'],tagIds:['7']});const other={...f,...f.other};await connect(other,b);await enable(other,b);
  const otherBefore=structuredClone([...f.db.docs].filter(([k])=>k.startsWith(f.other.path+'/')));const input=submission(f,'kit-lead-1');await recordMarketing(f.db,input);await recordMarketing(f.db,input);assert.equal(Object.keys((await f.db.get(f.path+'/kitQueue/current')).jobs).length,1);await assert.rejects(recordMarketing(f.db,{...input,email:'different@example.invalid'}),/event-conflict/);
  const before=await f.db.get(f.path+'/members/'+f.uid+'/leads/'+input.eventId);await drainKit(f.db,f.uid,p.request);await drainKit(f.db,f.uid,p.request);const writes=p.calls.filter(c=>c.path==='/v4/subscribers'&&c.data);assert.equal(writes.length,1);assert.deepEqual(writes[0].data,{email_address:input.email,first_name:'Synthetic',state:'active'});assert.equal(p.tags.size,1);assert.ok(p.tags.has('/v4/tags/7/subscribers/100'));assert.deepEqual(await f.db.get(f.path+'/members/'+f.uid+'/leads/'+input.eventId),before);assert.deepEqual([...f.db.docs].filter(([k])=>k.startsWith(f.other.path+'/')),otherBefore);assert.equal(b.subscribers.size,0);assert.equal((await kitStatus(f.db,f.uid)).totals.synced,1);
});
test('contact-only, legacy/missing marketing consent, business quiz and paused sync do not transfer',async()=>{
  const f=await integrationFixture(),p=provider();await connect(f,p);await enable(f,p);await recordMarketing(f.db,submission(f,'contact-only',{marketingConsent:false}));const asset=f.db.docs.get('published/'+f.quizId);asset.data.type='business';await recordMarketing(f.db,submission(f,'business-only'));asset.data.type='travel';await enable(f,p,{scope:'off',quizIds:[],tagIds:[]});await recordMarketing(f.db,submission(f,'paused-lead'));await drainKit(f.db,f.uid,p.request);assert.equal(p.subscribers.size,0);assert.equal(await f.db.get(f.path+'/kitQueue/current'),null);assert.ok(await f.db.get(f.path+'/members/'+f.uid+'/leads/contact-only'));
});
test('suppressed provider contacts are never resubscribed or tagged; existing active contacts are deduplicated',async()=>{
  const f=await integrationFixture(),p=provider();await connect(f,p);await enable(f,p,{scope:'travel',quizIds:[],tagIds:['7']});for(const [i,state]of ['cancelled','bounced','complained','inactive','active'].entries()){const input=submission(f,'state-'+i);p.subscribers.set(input.email,{id:200+i,email_address:input.email,state});await recordMarketing(f.db,input);await drainKit(f.db,f.uid,p.request);}assert.equal(p.calls.filter(c=>c.path==='/v4/subscribers'&&c.data).length,0);assert.equal(p.tags.size,1);assert.equal((await kitStatus(f.db,f.uid)).totals.suppressed,4);
});
test('transient errors retry with persisted backoff, provider errors are sanitized, permanent failures stop',async()=>{
  const f=await integrationFixture(),p=provider();await connect(f,p);await enable(f,p);await recordMarketing(f.db,submission(f,'retry-lead'));p.failure.push({path:'/v4/subscribers',status:429,delay:120});await drainKit(f.db,f.uid,p.request);let job=await f.db.get(f.path+'/kitJobs/retry-lead');assert.equal(job.status,'pending');assert.ok(job.nextAt>Date.now()+110000);assert.ok(!JSON.stringify(job).includes('provider body'));const calls=p.calls.length;await drainKit(f.db,f.uid,p.request);assert.equal(p.calls.length,calls);f.db.docs.get(f.path+'/kitJobs/retry-lead').nextAt=0;await drainKit(f.db,f.uid,p.request);assert.equal((await f.db.get(f.path+'/kitJobs/retry-lead')).status,'synced');
  await recordMarketing(f.db,submission(f,'reject-lead'));p.failure.push({path:'/v4/subscribers',status:422});await drainKit(f.db,f.uid,p.request);assert.equal((await f.db.get(f.path+'/kitJobs/reject-lead')).status,'failed');assert.equal((await kitStatus(f.db,f.uid)).pending,0);
});
test('single-use refresh rotates once under concurrent workers; disconnect cannot race an in-flight transfer',async()=>{
  const f=await integrationFixture(),p=provider();await connect(f,p);await enable(f,p);const raw=f.db.docs.get(recordPath(f)),tokens=decryptKit(raw.tokens,f.workspaceId);raw.tokens=encryptKit({...tokens,expiresAt:0},f.workspaceId);await recordMarketing(f.db,submission(f,'rotated-lead'));let release,entered;const reached=new Promise(r=>entered=r),gate=new Promise(r=>release=r);const delayed=async(url,options)=>{if(url.endsWith('/oauth/token')){entered();await gate;}return p.request(url,options);};const run=drainKit(f.db,f.uid,delayed);await reached;await assert.rejects(drainKit(f.db,f.uid,p.request),/kit-busy-retry/);await assert.rejects(disconnectKit(f.db,f.uid,p.request),/kit-busy-retry/);release();await run;assert.equal(p.refreshes,1);assert.equal(decryptKit((await f.db.get(recordPath(f))).tokens,f.workspaceId).refresh_token,'local-refresh-1');
});
test('settings changes, disconnect and lost membership prevent queued data transfer while preserving records',async()=>{
  const f=await integrationFixture(),p=provider();await connect(f,p);await enable(f,p);await recordMarketing(f.db,submission(f,'stale-settings'));await enable(f,p,{scope:'off',quizIds:[],tagIds:[]});await drainKit(f.db,f.uid,p.request);assert.equal((await f.db.get(f.path+'/kitJobs/stale-settings')).status,'suppressed');await enable(f,p);await recordMarketing(f.db,submission(f,'disconnect-lead'));const before=await f.db.get(f.path+'/members/'+f.uid+'/leads/disconnect-lead');f.db.docs.get(f.path+'/entitlements/current').status='revoked';await assert.rejects(drainKit(f.db,f.uid,p.request),/membership-required/);assert.deepEqual(await disconnectKit(f.db,f.uid,p.request),{connected:false,syncEnabled:false,revocationPending:false});assert.deepEqual(await f.db.get(f.path+'/members/'+f.uid+'/leads/disconnect-lead'),before);assert.equal(p.subscribers.size,0);assert.equal((await kitStatus(f.db,f.uid)).pending,0);assert.equal((await f.db.get(recordPath(f))).revocation,null);
});
test('failed provider revocation stops local sync immediately and is retryable without entitlement',async()=>{
  const f=await integrationFixture(),p=provider();await connect(f,p);p.failure.push({path:'/v4/oauth/revoke',status:503});const result=await disconnectKit(f.db,f.uid,p.request);assert.equal(result.revocationPending,true);assert.equal((await kitStatus(f.db,f.uid)).connected,false);assert.ok(!JSON.stringify(await kitStatus(f.db,f.uid)).includes('local-refresh'));await assert.rejects(startKit(f.db,f.uid),/kit-revocation-pending/);assert.equal((await disconnectKit(f.db,f.uid,p.request)).revocationPending,false);
});
test('provider timeout/network errors and redirects never expose raw upstream errors',async()=>{
  await assert.rejects(kitRequest('subscribers',{},async()=>{throw Error('private-token');}),e=>e.message==='kit-temporary-failure'&&!e.message.includes('private-token'));await assert.rejects(kitRequest('subscribers',{},async()=>Response.json({private:'secret'},{status:500})),/kit-temporary-failure/);
});
test('revoked refresh tokens stop sync and require reconnect without losing the queued lead',async()=>{
  const f=await integrationFixture(),p=provider();await connect(f,p);await enable(f,p);const record=f.db.docs.get(recordPath(f));record.tokens=encryptKit({...decryptKit(record.tokens,f.workspaceId),expiresAt:0},f.workspaceId);await recordMarketing(f.db,submission(f,'revoked-refresh'));p.failure.push({path:'/v4/oauth/token',status:400});await assert.rejects(drainKit(f.db,f.uid,p.request),/kit-reconnect-required/);const state=await kitStatus(f.db,f.uid);assert.equal(state.status,'reconnect-required');assert.equal(state.syncEnabled,false);assert.equal(state.pending,1);assert.ok(await f.db.get(f.path+'/members/'+f.uid+'/leads/revoked-refresh'));assert.equal(p.subscribers.size,0);
});
test('queue overflow and exhausted retries are visible failures while TPX leads remain intact',async()=>{
  const f=await integrationFixture(),p=provider();await connect(f,p);await enable(f,p);f.db.docs.set(f.path+'/kitQueue/current',{jobs:Object.fromEntries(Array.from({length:200},(_,i)=>['full-'+i,true]))});await recordMarketing(f.db,submission(f,'overflow-lead'));assert.equal((await f.db.get(f.path+'/kitJobs/overflow-lead')).error,'queue-full');assert.equal((await kitStatus(f.db,f.uid)).totals.failed,1);assert.ok(await f.db.get(f.path+'/members/'+f.uid+'/leads/overflow-lead'));
  f.db.docs.set(f.path+'/kitQueue/current',{jobs:{}});await recordMarketing(f.db,submission(f,'exhausted-lead'));for(let n=0;n<6;n++){f.db.docs.get(f.path+'/kitJobs/exhausted-lead').nextAt=0;p.failure.push({path:'/v4/subscribers',status:503});await drainKit(f.db,f.uid,p.request);}const job=await f.db.get(f.path+'/kitJobs/exhausted-lead');assert.equal(job.status,'failed');assert.equal(job.attempts,6);assert.equal((await kitStatus(f.db,f.uid)).pending,0);assert.ok(await f.db.get(f.path+'/members/'+f.uid+'/leads/exhausted-lead'));
});
test('legacy OAuth scaffold records cannot start syncing or silently migrate to active settings',async()=>{
  const f=await integrationFixture(),p=provider();f.db.docs.set(recordPath(f),{status:'connected',tokens:encryptKit({access_token:'old',refresh_token:'old'},f.workspaceId),syncEnabled:false});const state=await kitStatus(f.db,f.uid);assert.equal(state.connected,false);assert.equal(state.requiresDisconnect,true);assert.equal(state.syncEnabled,false);await recordMarketing(f.db,submission(f,'legacy-connection'));assert.equal(await f.db.get(f.path+'/kitQueue/current'),null);await assert.rejects(drainKit(f.db,f.uid,p.request),/kit-connect-required/);assert.equal(p.calls.length,0);
});
test('disabled integration and absent NTTS publication perform no provider requests or lead mutations',async()=>{
  const f=await integrationFixture(),p=provider();await syncKitPublication(f.db,'ntts-no-live-workspace',p.request);process.env.TPX_KIT_CONNECT_ENABLED='false';try{await recordMarketing(f.db,submission(f,'disabled-kit'));await syncKitPublication(f.db,f.quizId,p.request);assert.equal((await kitStatus(f.db,f.uid)).syncEnabled,false);await assert.rejects(startKit(f.db,f.uid),/integration-not-configured/);assert.equal(p.calls.length,0);}finally{process.env.TPX_KIT_CONNECT_ENABLED='true';}
});
test('Firestore rules deny browser access to credentials/jobs; authenticated controls preserve demo/CSV boundary',async()=>{
  const [rules,client,demo,api]=await Promise.all(['firestore.rules','public/member/kit.js','public/dashboard-preview/business/leads/index.html','api/kit.js'].map(p=>readFile(p,'utf8')));assert.match(rules,/allow read, write: if false/);assert.ok(!rules.includes('match /integrations'));assert.ok(!client.includes('client_secret'));assert.ok(!client.includes('access_token'));assert.ok(client.includes('acknowledged:acknowledge.checked'));assert.ok(!demo.includes('/member/kit.js'));assert.ok(api.includes('HttpOnly; Secure; SameSite=Lax; Path=/'));
});
test('Account exposes Kit management outside the paid Lead Studio gate, without changing billing behavior',async()=>{
  const [profile,dashboard,client]=await Promise.all(['public/member/profile.js','public/member/dashboard.js','public/member/client.js'].map(p=>readFile(p,'utf8')));assert.ok(profile.includes("kitButton.textContent='Manage Kit connection'"));assert.ok(profile.includes('mountKit({container:kitArea,send:request})'));assert.ok(profile.includes('kitControls?.dispose()'));assert.ok(dashboard.indexOf("location.pathname==='/dashboard/account/'")<dashboard.indexOf('const state=await request()'));assert.ok(client.includes("'/dashboard/account/'"));
});
