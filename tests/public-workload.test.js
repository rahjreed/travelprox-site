import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AuditStore} from './integration-fixture.js';
import {authorizePublicWorkload,publicWorkload,workloadRoot,workloadPrefix,workloadIds,workloadStore,workloadCap} from '../server/public-workload.js';
import {observePublicStore,publicObservation} from '../server/public-observation.js';
import {createPublicAttemptLimiter} from '../server/public-rate-limit.js';
import {createHandler} from '../api/public.js';

test('workload authorization fails closed on environment, branch, expiry and credential',()=>{
  const secret='x'.repeat(40),env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/multi-tenant-foundation',TPX_RC3_WORKLOAD_EXPIRES_AT:new Date(2000).toISOString(),TPX_RC3_WORKLOAD_SECRET:secret},req={headers:{authorization:'Bearer '+secret}};
  assert.doesNotThrow(()=>authorizePublicWorkload(req,env,1000));
  for(const patch of [{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'main'},{TPX_RC3_WORKLOAD_EXPIRES_AT:''},{TPX_RC3_WORKLOAD_SECRET:''}])assert.throws(()=>authorizePublicWorkload(req,{...env,...patch},1000));
  assert.throws(()=>authorizePublicWorkload(req,env,2000));
  assert.throws(()=>authorizePublicWorkload({headers:{}},env,1000));
});

test('real marketing path in fixture preserves external records, consent, replay, limits and other tenant',async()=>{
  const db=new AuditStore(),before={data:{leads:99}};
  db.docs.set('workspaces/subscriber/state/analytics',before);
  const limiter=createPublicAttemptLimiter(),post=input=>publicWorkload(db,{method:'POST',body:input,headers:{'x-vercel-forwarded-for':'192.0.2.1'}},limiter,61000);
  await post({action:'initialize'});
  const submit=i=>({action:'submit',id:workloadIds[0],eventId:'rc3-submit-'+i,source:'RC3 workload',name:'RC3 synthetic lead',email:'rc3@example.invalid',answers:[0],contactConsent:true,marketingConsent:false});
  const first=await post(submit(0));
  for(let i=1;i<30;i++)await post(submit(i));
  await assert.rejects(post(submit(30)),{status:429});
  assert.deepEqual(await post(submit(0)),first);
  await assert.rejects(post({...submit(0),source:'RC3 conflict'}),{status:409});
  await post({...submit(31),id:workloadIds[1]});
  const snapshot=await publicWorkload(db,{method:'GET'},limiter,61000);
  assert.equal(snapshot.tenants[0].analytics.leads,30);
  assert.equal(snapshot.tenants[0].leads.length,30);
  assert.equal(snapshot.tenants[0].budgets.submit.total,30);
  assert.equal(snapshot.tenants[1].analytics.leads,1);
  assert.ok(snapshot.tenants[0].leads.every(lead=>lead.ownerUid==='rc3-owner-a'&&lead.contactConsent&&!lead.marketingConsent));
  assert.deepEqual(await db.get('workspaces/subscriber/state/analytics'),before);
  assert.ok([...db.docs.keys()].every(path=>path==='workspaces/subscriber/state/analytics'||path===workloadRoot||path.startsWith(workloadPrefix)));
  await assert.rejects(post({...submit(32),email:'someone@gmail.com'}),{status:400});
  await assert.rejects(post({...submit(32),id:'subscriber'}),{status:400});
  await post({action:'close'});
  await assert.rejects(post(submit(32)),{status:409});
  await assert.rejects(post({action:'initialize'}),{status:409});
  await assert.rejects(workloadStore(db).runTransaction(tx=>tx.get('users/subscriber')),{status:400});
});

test('durable workload cap cannot be reset or exceeded',async()=>{
  const db=new AuditStore(),limiter=()=>{},post=body=>publicWorkload(db,{method:'POST',body,headers:{}},limiter,61000);
  await post({action:'initialize'});
  await db.runTransaction(async tx=>{const state=await tx.get(workloadRoot);tx.set(workloadRoot,{...state,requests:workloadCap});});
  await assert.rejects(post({action:'view',id:workloadIds[0],eventId:'rc3-view-0',source:'RC3 workload'}),{status:409});
  assert.equal((await db.get(workloadRoot)).requests,workloadCap);
});

test('HTTP fixture authorizes before connecting, serves shared public reads and closes them',async t=>{
  const keys=['VERCEL_ENV','VERCEL_GIT_COMMIT_REF','TPX_RC3_WORKLOAD_SECRET','TPX_RC3_WORKLOAD_EXPIRES_AT'],old=keys.map(k=>process.env[k]);
  Object.assign(process.env,{VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/multi-tenant-foundation',TPX_RC3_WORKLOAD_SECRET:'x'.repeat(40),TPX_RC3_WORKLOAD_EXPIRES_AT:new Date(Date.now()+60000).toISOString()});
  t.after(()=>keys.forEach((key,i)=>{if(old[i]===undefined)delete process.env[key];else process.env[key]=old[i];}));
  let connections=0;const db=new AuditStore(),logs=[],handler=createHandler({connect:async()=>{connections++;return db;},observe:row=>logs.push(row)});
  const request=async(body,authorized=true,publicationId)=>{
    const result={},req=Object.assign(Object.create({get headers(){return authorized?{authorization:'Bearer '+process.env.TPX_RC3_WORKLOAD_SECRET}:{};}}),{method:body?'POST':'GET',body:body&&JSON.stringify(body),query:{workload:'rc3',...(publicationId?{publicationId}:{})}});
    await handler(req,{setHeader(){},status(code){result.status=code;return this;},json(data){result.data=data;}});return result;
  };
  assert.equal((await request(null,false)).status,401);assert.equal(connections,0);
  assert.equal((await request({action:'initialize'})).status,200);
  const read=await request(null,true,workloadIds[0]);assert.equal(read.status,200);assert.equal(read.data.type,'quiz');
  assert.equal(logs.at(-1).action,'read');assert.ok(logs.at(-1).reads>0);
  assert.equal((await request(null,true,'subscriber')).status,400);
  assert.equal((await request({action:'close'})).status,200);assert.equal(logs.at(-1).action,'close');
  assert.equal((await request(null,true,workloadIds[0])).status,409);
});

test('telemetry counts retries without paths or private payloads and cannot alter responses',async t=>{
  const metrics={transactions:0,retries:0,reads:0,queries:0,writeAttempts:0,trustedIngress:true};
  const db={runTransaction:async fn=>{const tx={get:async()=>null,set:()=>{}};await fn(tx);return fn(tx);}};
  await observePublicStore(db,metrics).runTransaction(async tx=>{await tx.get('private/path');tx.set('private/path',{email:'secret@example.invalid'});});
  assert.deepEqual(metrics,{transactions:2,retries:1,reads:2,queries:0,writeAttempts:2,trustedIngress:true});
  const observed=publicObservation({body:{action:'submit',email:'secret@example.invalid'},headers:{authorization:'secret','x-vercel-forwarded-for':'192.0.2.1'}},429,{error:'public-write-rate-limited'},12.6,metrics);
  assert.equal(observed.durationMs,13);assert.equal(observed.status,429);
  for(const privateValue of ['secret','192.0.2.1','private/path'])assert.ok(!JSON.stringify(observed).includes(privateValue));
  const old=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';t.after(()=>{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;});
  const result={},handler=createHandler({connect:async()=>{throw Error('must-not-connect');},observe:()=>{throw Error('logger-failed');}});
  await handler({method:'POST',headers:{},body:{action:'invalid'}},{setHeader(){},status(code){result.status=code;return this;},json(data){result.data=data;}});
  assert.equal(result.status,400);assert.deepEqual(result.data,{error:'invalid-action'});
});
