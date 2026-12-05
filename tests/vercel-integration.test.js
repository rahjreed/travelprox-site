import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encode,decode} from '../server/firestore.js';
import {integrationConfig,integrationCallback,integrationOrigin,vercelScope,installationPath,validateVercelReturn,startVercelInstallation,finishVercelInstallation,integrationAccessToken,vercelInstallationStatus,rejectIntegrationToken} from '../server/vercel-integration.js';
import {domainAutomationConfig,vercelDomainAdapter} from '../server/domain-verification.js';
import {createHandler} from '../api/admin.js';
import {authorizationDestination} from '../public/super-admin/domain-integration/destination.js';

class Store{
  docs=new Map();queue=Promise.resolve();
  async runTransaction(fn){const previous=this.queue;let done;this.queue=new Promise(r=>done=r);await previous;const copy=structuredClone(this.docs);let writing=false;try{const result=await fn({get:async key=>{assert.equal(writing,false);return structuredClone(copy.get(key)||null);},set:(key,value,create)=>{writing=true;if(create)assert.equal(copy.has(key),false);copy.set(key,decode(encode(value)));},delete:key=>{writing=true;copy.delete(key);}});this.docs=copy;return result;}finally{done();}}
}
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:vercelScope.gitBranch,VERCEL_PROJECT_ID:vercelScope.projectId,
  TPX_CUSTOM_DOMAIN_PROJECT_ID:vercelScope.projectId,TPX_CUSTOM_DOMAIN_TEAM_ID:vercelScope.teamId,TPX_CUSTOM_DOMAIN_GIT_BRANCH:vercelScope.gitBranch,
  TPX_VERCEL_INTEGRATION_AUTH_ENABLED:'true',TPX_VERCEL_INTEGRATION_CLIENT_ID:'oac_fixture',TPX_VERCEL_INTEGRATION_CLIENT_SECRET:'fixture_secret_not_real',TPX_VERCEL_INTEGRATION_TOKEN_KEY:'a'.repeat(64)};
const config=integrationConfig(env),id='icfg_fixture',uid='operator',token='fixture_vercel_token_not_real';
const scopes=['read:integration-configuration','read-write:project','read-write:domain'];
const bound={status:'connected',installationId:id,clientId:config.clientId,...vercelScope};
const configuration={id,integrationId:config.clientId,teamId:config.teamId,projects:[config.projectId],scopes,status:'ready'};
const reply=(data,status=200)=>Response.json(data,{status});
const rejected=(fn,code)=>assert.rejects(fn,error=>error.message===code);
function fixture(){const db=new Store();db.docs.set('platformAdmins/'+uid,{active:true,role:'super-admin'});return db;}
function provider({exchange={},mint={},installation={},project={},error,delay}={}){
  const calls=[];
  const request=async(url,options)=>{
    calls.push({url:String(url),options});assert.equal(options.redirect,'error');
    if(String(url).endsWith('/oauth/access_token')){
      const body=new URLSearchParams(options.body);
      if(body.has('code')){assert.equal(body.get('redirect_uri'),integrationCallback);return reply({installation_id:id,team_id:config.teamId,access_token:'unused_exchange_token',...exchange});}
      assert.equal(body.get('grant_type'),'client_credentials');assert.equal(body.get('installation_id'),id);assert.equal(body.has('scope'),false);
      assert.equal(options.headers.Authorization,'Basic '+Buffer.from(config.clientId+':'+config.clientSecret).toString('base64'));
      if(delay)await delay();if(error)return reply({error:{code:error,message:'sensitive upstream text must not escape'}},400);
      return reply({access_token:token,expires_in:3600,installation_id:id,team_id:config.teamId,token_type:'Bearer',scope:scopes.join(' '),...mint});
    }
    assert.equal(options.headers.Authorization,'Bearer '+token);
    if(String(url).includes('/integrations/configuration/'))return reply({...configuration,...installation});
    if(String(url).includes('/v9/projects/'))return reply({id:config.projectId,accountId:config.teamId,...project});
    assert.fail('unexpected request');
  };
  return {request,calls};
}
async function session(db){const result=await startVercelInstallation(db,uid,config);return {cookie:result.nonce,query:{code:'valid_code',state:result.nonce,configurationId:id,teamId:config.teamId,source:'external'}};}
async function installed(){const db=fixture(),s=await session(db),p=provider();await finishVercelInstallation(db,s.query,s.cookie,config,p.request);return {db,p,s};}

test('authentication is gated to Preview, exact project/team/branch and server credentials; static token cannot enable it',()=>{
  assert.ok(config);assert.equal(domainAutomationConfig(env),null);
  for(const patch of [{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'main'},{VERCEL_PROJECT_ID:'other'},{TPX_CUSTOM_DOMAIN_PROJECT_ID:'other'},{TPX_CUSTOM_DOMAIN_TEAM_ID:'other'},{TPX_CUSTOM_DOMAIN_GIT_BRANCH:'main'},{TPX_VERCEL_INTEGRATION_AUTH_ENABLED:'false'},{TPX_VERCEL_INTEGRATION_CLIENT_ID:''},{TPX_VERCEL_INTEGRATION_CLIENT_SECRET:'bad\nsecret'},{TPX_VERCEL_INTEGRATION_TOKEN_KEY:''}])assert.equal(integrationConfig({...env,...patch}),null);
  assert.equal(integrationConfig({TPX_CUSTOM_DOMAIN_VERCEL_TOKEN:token,TPX_CUSTOM_DOMAIN_AUTOMATION:'true'}),null);
});
test('return URLs reject non-Vercel origins, credentials, control characters, alternate schemes and unrelated paths',()=>{
  assert.equal(validateVercelReturn('https://vercel.com/integrations/tpx-domain-manager/new?complete=1'),'https://vercel.com/integrations/tpx-domain-manager/new?complete=1');
  for(const value of ['//evil.test','https://vercel.com.evil.test/integrations/new','https://evil.test','https://user@vercel.com/integrations/a','javascript:alert(1)','http://vercel.com/integrations/a','https://vercel.com/login','https://vercel.com/integrations/a#x','https://vercel.com/integrations/\\evil','https://vercel.com/integrations/\n'])assert.throws(()=>validateVercelReturn(value),/invalid-vercel-return/);
});
test('only Super Admins can start; nonce is hashed, short lived and rate limited',async()=>{
  const db=fixture();await rejected(()=>startVercelInstallation(db,'member',config),'super-admin-required');
  const result=await startVercelInstallation(db,uid,config);assert.match(result.nonce,/^[A-Za-z0-9_-]{43}$/);assert.equal(new URL(result.url).searchParams.get('state'),result.nonce);
  assert.equal(JSON.stringify([...db.docs]).includes(result.nonce),false);
  await rejected(()=>startVercelInstallation(db,uid,config),'vercel-installation-start-limited');
});
test('authorization targets the eligible private team dashboard with state, never a public Marketplace or sign-in-with-Vercel route',async()=>{
  const result=await startVercelInstallation(fixture(),uid,config),url=new URL(authorizationDestination(result.url));
  assert.equal(url.pathname,'/roger-reeds-projects/~/integrations/tpx-domain-manager');
  assert.deepEqual([...url.searchParams],[['state',result.nonce]]);
  for(const invalid of ['https://vercel.com/integrations/tpx-domain-manager/new?state='+result.nonce,
    'https://vercel.com/other-team/~/integrations/tpx-domain-manager?state='+result.nonce,
    'https://vercel.com/roger-reeds-projects/~/integrations/other?state='+result.nonce,
    result.url+'&state='+result.nonce,result.url+'&redirect_uri=https://evil.test',result.url.replace('vercel.com','vercel.com.evil.test'),result.url+'#fragment',result.url.replace('https://','https://user@')])assert.throws(()=>authorizationDestination(invalid));
});
test('private dashboard callback source still requires the same browser state, operator and verified installation binding',async()=>{
  const db=fixture(),s=await session(db),p=provider();s.query.source='marketplace';
  await rejected(()=>finishVercelInstallation(db,{...s.query,state:undefined},s.cookie,config,p.request),'invalid-vercel-installation');
  assert.equal(p.calls.length,0);
  await finishVercelInstallation(db,s.query,s.cookie,config,p.request);
  assert.equal(db.docs.get(installationPath).status,'connected');
  await rejected(()=>finishVercelInstallation(db,s.query,s.cookie,config,p.request),'expired-vercel-installation');
});
test('callback verifies exchange, fresh client-credentials token, installation and project; no plaintext token persists',async()=>{
  const {db,p,s}=await installed();assert.equal(p.calls.length,4);assert.equal(db.docs.get(installationPath).status,'connected');
  assert.equal((await vercelInstallationStatus(db,uid,config)).automationEnabled,false);
  const serialized=JSON.stringify([...db.docs]);for(const secret of [s.cookie,token,'unused_exchange_token',config.clientSecret])assert.equal(serialized.includes(secret),false);
  assert.equal(await integrationAccessToken(db,config,{request:()=>assert.fail('should use encrypted cache')}),token);
  await rejected(()=>finishVercelInstallation(db,s.query,s.cookie,config,p.request),'expired-vercel-installation');
});
test('callback rejects forged, absent, expired, reused sessions and withdrawn operator rights before exchange',async()=>{
  for(const change of ['cookie','state','expired','used','role','team','id','source','next']){
    const db=fixture(),s=await session(db),p=provider(),path=[...db.docs.keys()].find(k=>k.startsWith('vercelInstallSessions/'));
    if(change==='cookie')s.cookie='wrong';if(change==='state')s.query.state='wrong';
    if(change==='expired')db.docs.get(path).expiresAt=0;if(change==='used')db.docs.get(path).used=true;
    if(change==='role')db.docs.delete('platformAdmins/'+uid);if(change==='team')s.query.teamId='team_other';if(change==='id')s.query.configurationId='../other';if(change==='source')s.query.source='deploy-button';if(change==='next')s.query.next='https://evil.test';
    await assert.rejects(()=>finishVercelInstallation(db,s.query,s.cookie,config,p.request));assert.equal(p.calls.length,0);
  }
});
test('simultaneous callbacks consume authorization only once',async()=>{
  const db=fixture(),s=await session(db),p=provider();const results=await Promise.allSettled([finishVercelInstallation(db,s.query,s.cookie,config,p.request),finishVercelInstallation(db,s.query,s.cookie,config,p.request)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(p.calls.filter(c=>new URLSearchParams(c.options.body).has('code')).length,1);
});
test('callback fails closed for wrong exchange, token or configuration ownership and excessive scopes',async()=>{
  for(const options of [{exchange:{installation_id:'icfg_other'}},{exchange:{team_id:'team_other'}},{mint:{installation_id:'icfg_other'}},{mint:{team_id:'team_other'}},{mint:{scope:'read:project'}},{mint:{scope:scopes.join(' ')+' read:billing'}},{installation:{integrationId:'oac_other'}},{installation:{teamId:'team_other'}},{installation:{projects:undefined}},{installation:{projects:[config.projectId,'prj_other']}},{installation:{projects:['prj_other']}},{installation:{disabledAt:1}},{installation:{status:'uninstalled'}},{project:{accountId:'team_other'}}]){
    const db=fixture(),s=await session(db),p=provider(options);await rejected(()=>finishVercelInstallation(db,s.query,s.cookie,config,p.request),'vercel-installation-scope-mismatch');assert.equal(db.docs.has(installationPath),false);
  }
});
test('renewal before expiry is single-flight and returns server-verified encrypted tokens',async()=>{
  const {db}=await installed(),cache=db.docs.get('vercelIntegrationTokens/'+id);cache.expiresAt=Date.now()+119000;
  const p=provider(),tokens=await Promise.all(Array.from({length:15},()=>integrationAccessToken(db,config,{request:p.request})));
  assert.ok(tokens.every(t=>t===token));assert.equal(p.calls.length,3);assert.ok(db.docs.get('vercelIntegrationTokens/'+id).expiresAt>Date.now()+3500000);
});
test('distributed lease waits for another worker and reuses its token; abandoned lease can recover',async()=>{
  const {db}=await installed(),path='vercelIntegrationTokens/'+id,cache=structuredClone(db.docs.get(path));let at=Date.now();
  db.docs.set(path,{...cache,expiresAt:at-1,leaseUntil:at+1000,leaseId:'other-worker'});let waited=0;
  assert.equal(await integrationAccessToken(db,config,{now:()=>at,request:()=>assert.fail('other worker owns lease'),sleep:async()=>{waited++;at+=150;db.docs.set(path,cache);}}),token);assert.equal(waited,1);
  db.docs.set(path,{...cache,expiresAt:at-1,leaseUntil:at-1,leaseId:'abandoned'});const p=provider();assert.equal(await integrationAccessToken(db,config,{now:()=>at,request:p.request}),token);assert.equal(p.calls.length,3);
});
test('key rotation renews rather than exposing or returning undecryptable cached data',async()=>{
  const {db}=await installed(),p=provider();assert.equal(await integrationAccessToken(db,{...config,tokenKey:'b'.repeat(64)},{request:p.request}),token);assert.equal(p.calls.length,3);
});
test('revoked installation and changed project grants invalidate cache and require reauthorization',async()=>{
  for(const options of [{error:'invalid_grant'},{installation:{projects:['prj_other']}}]){
    const {db}=await installed();db.docs.get('vercelIntegrationTokens/'+id).expiresAt=0;
    const p=provider(options);await assert.rejects(()=>integrationAccessToken(db,config,{request:p.request}));assert.equal(db.docs.get(installationPath).status,'reauthorization-required');
    await rejected(()=>integrationAccessToken(db,config,{request:p.request}),'vercel-installation-required');
  }
});
test('authentication failures are sanitized, clear stale tokens and back off without repeated token requests',async()=>{
  const {db}=await installed();db.docs.get('vercelIntegrationTokens/'+id).expiresAt=0;const p=provider({error:'invalid_client'});
  await rejected(()=>integrationAccessToken(db,config,{request:p.request}),'vercel-auth-rejected');await rejected(()=>integrationAccessToken(db,config,{request:p.request}),'vercel-auth-rejected');assert.equal(p.calls.length,1);assert.equal(JSON.stringify([...db.docs]).includes('sensitive upstream'),false);
});
test('domain API permission failure revokes cached authorization and does not replay a mutation',async()=>{
  const {db}=await installed();let requests=0;
  const adapter=vercelDomainAdapter({...vercelScope,getAccessToken:()=>integrationAccessToken(db,config),rejectAccessToken:t=>rejectIntegrationToken(db,config,t)},async()=>{requests++;return reply({},403);});
  await rejected(()=>adapter('travel.example.com',()=>assert.fail('must not mutate')),'vercel-permission-required');assert.equal(requests,1);assert.equal(db.docs.get(installationPath).status,'reauthorization-required');assert.equal(db.docs.has('vercelIntegrationTokens/'+id),false);
});
test('authentication does not alter memberships, tenant data or founder privileges',async()=>{
  const db=fixture(),protectedData={status:'active',source:'complimentary',plan:'first',lifetime:true};db.docs.set('workspaces/founder/entitlements/current',protectedData);
  const before=structuredClone(db.docs.get('platformAdmins/'+uid)),s=await session(db),p=provider();await finishVercelInstallation(db,s.query,s.cookie,config,p.request);
  assert.deepEqual(db.docs.get('workspaces/founder/entitlements/current'),protectedData);assert.deepEqual(db.docs.get('platformAdmins/'+uid),before);
});
test('existing admin API serves cookie-bound installation callback without adding a function',async t=>{
  const old=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';t.after(()=>{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;});
  const db=fixture(),p=provider(),handler=createHandler({identity:async()=>({uid}),connect:async()=>db,config:()=>config,request:p.request});
  async function call(overrides={}){const result={headers:{},code:0};const res={setHeader(k,v){result.headers[k]=v;},status(v){result.code=v;return this;},json(v){result.data=v;return this;},end(){return this;}};await handler({method:'POST',headers:{host:'preview.travelprox.com',origin:integrationOrigin},query:{action:'vercel-integration'},body:{operation:'start'},...overrides},res);return result;}
  assert.equal((await call({headers:{host:'preview.travelprox.com',origin:'https://evil.test'}})).code,403);
  assert.equal((await call({headers:{host:'other.vercel.app',origin:integrationOrigin}})).code,404);
  const started=await call();assert.equal(started.code,200);const cookie=started.headers['Set-Cookie'];assert.match(cookie,/HttpOnly; Secure; SameSite=Lax; Path=\//);
  const state=new URL(started.data.url).searchParams.get('state');const result=await call({method:'GET',headers:{host:'preview.travelprox.com',cookie:cookie.split(';')[0]},query:{action:'vercel-callback',code:'valid_code',state,configurationId:id,teamId:config.teamId,source:'external',next:'https://vercel.com/integrations/tpx-domain-manager/new'}});
  assert.equal(result.code,303);assert.equal(result.headers.Location,'https://vercel.com/integrations/tpx-domain-manager/new');assert.match(result.headers['Set-Cookie'],/Max-Age=0/);assert.equal(result.headers['Referrer-Policy'],'no-referrer');
  assert.equal((await call({method:'GET',headers:{host:'preview.travelprox.com'},query:{action:'vercel-callback'}})).code,400);
  process.env.VERCEL_ENV='production';assert.equal((await call()).code,404);
});

test('real private callback construction: a query-bearing Redirect URL swallows code into action; query-free dispatch succeeds without Firebase bearer',async t=>{
  const old=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';t.after(()=>{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;});
  const db=fixture(),p=provider(),s=await session(db);let identityCalls=0;
  const handler=createHandler({identity:async()=>{identityCalls++;throw Object.assign(new Error('unexpected-identity-call'),{status:401});},connect:async()=>db,config:()=>config,request:p.request});
  const appended=new URLSearchParams({code:'fixture_code',configurationId:id,state:s.cookie,teamId:config.teamId,source:'marketplace',next:'https://vercel.com/roger-reeds-projects/~/integrations/'+id+'/installed'});
  const original=new URL(integrationOrigin+'/api/admin?action=vercel-callback?'+appended);
  assert.equal(original.searchParams.has('code'),false);assert.equal(original.searchParams.get('action'),'vercel-callback?code=fixture_code');
  async function call(query,cookie=s.cookie){const result={headers:{}};const res={setHeader(k,v){result.headers[k]=v;},status(v){result.status=v;return this;},json(v){result.data=v;return this;},end(){return this;}};await handler({method:'GET',headers:{host:'preview.travelprox.com',...(cookie?{cookie:'__Host-tpx-vercel-install='+cookie}:{})},query},res);return result;}
  const malformed=await call(Object.fromEntries(original.searchParams));assert.equal(malformed.status,400);assert.equal(malformed.data.error,'vercel-callback-url-misconfigured');assert.equal(p.calls.length,0);
  assert.equal(new URL(integrationCallback).search,'');
  const corrected=new URL(integrationCallback+'?'+appended),query=Object.fromEntries(corrected.searchParams);
  const missingCookie=await call(query,'');assert.equal(missingCookie.status,400);assert.equal(p.calls.length,0);
  const wrongState=await call({...query,state:'a'.repeat(43)});assert.equal(wrongState.status,400);assert.equal(p.calls.length,0);
  const result=await call(query);assert.equal(result.status,303);assert.equal(identityCalls,0);assert.equal(db.docs.get(installationPath).status,'connected');assert.equal(p.calls.length,4);
  const exchange=new URLSearchParams(p.calls[0].options.body);assert.equal(exchange.get('redirect_uri'),integrationOrigin+'/api/admin');
  assert.match(result.headers['Set-Cookie'],/HttpOnly; Secure; SameSite=Lax; Path=\/; Max-Age=0/);
  const replay=await call(query);assert.equal(replay.status,400);assert.equal(p.calls.length,4);
});

test('callback identification never grants normal admin requests a bearer-authentication exemption',async t=>{
  const old=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';t.after(()=>{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;});
  const {HttpError}=await import('../server/http.js');let identities=0;
  const handler=createHandler({identity:async()=>{identities++;throw new HttpError(401,'authentication-required');},connect:()=>assert.fail('must reject before database'),config:()=>config});
  for(const req of [{method:'GET',query:{}},{method:'GET',query:{action:'session'}},{method:'POST',query:{},body:{action:'membership'}},{method:'GET',query:{action:'directory',code:'injected'}}]){
    const result={};const res={setHeader(){},status(v){result.status=v;return this;},json(v){result.data=v;return this;}};await handler({...req,headers:{host:'preview.travelprox.com'}},res);assert.equal(result.status,401);
  }
  assert.equal(identities,4);
});
