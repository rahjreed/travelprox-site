import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createReadTransport,runVisitors} from '../scripts/lib/visitor-load.mjs';
import {authorizeVisitorLoad,visitorLoad} from '../server/public-visitor-load.js';
import {AuditStore} from './integration-fixture.js';
import {publicWorkload,workloadRoot} from '../server/public-workload.js';
import {createHandler} from '../api/public.js';

test('visitor route is separately gated and read-only against a closed fixture',async()=>{
  const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/multi-tenant-foundation',TPX_RC4_VISITORS_SECRET:'x'.repeat(40),TPX_RC4_VISITORS_EXPIRES_AT:new Date(2000).toISOString()},req={method:'GET',headers:{authorization:'Bearer '+env.TPX_RC4_VISITORS_SECRET},query:{workload:'rc4',user:'0',round:'0'}};
  authorizeVisitorLoad(req,env,1000);
  for(const patch of [{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'main'},{TPX_RC4_VISITORS_EXPIRES_AT:''},{TPX_RC4_VISITORS_SECRET:''}])assert.throws(()=>authorizeVisitorLoad(req,{...env,...patch},1000));
  assert.throws(()=>authorizeVisitorLoad({...req,method:'POST'},env,1000),{status:405});
  assert.throws(()=>authorizeVisitorLoad(req,env,2000),{status:404});
  const db=new AuditStore();await publicWorkload(db,{method:'POST',body:{action:'initialize'}},()=>{},1000);
  await assert.rejects(visitorLoad(db,req),{status:409});
  db.docs.set(workloadRoot,{closed:true,requests:135,cap:160,createdAt:1000});
  const baseline=structuredClone(db.docs);
  const result=await visitorLoad(db,req);assert.equal(result.type,'quiz');assert.equal(result.probe.user,0);
  const snapshot=await visitorLoad(db,{query:{workload:'rc4',mode:'snapshot'}});assert.equal(snapshot.state.closed,true);
  for(const query of [{workload:'rc4',user:'100',round:'0'},{workload:'rc4',user:'0',round:'4'},{workload:'rc4',user:'0',round:'0',path:'users/founder'}])await assert.rejects(visitorLoad(db,{query}),{status:400});
  assert.deepEqual(db.docs,baseline);
});

test('transport bounds sockets, drains complete bodies, records failures and enforces its cap',async t=>{
  let active=0,peak=0;const server=http.createServer((req,res)=>{active++;peak=Math.max(peak,active);if(req.url==='/drop'){req.socket.destroy();active--;return;}setTimeout(()=>{res.write('first');setTimeout(()=>{res.end('second');active--;},10);},10);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
  const transport=createReadTransport({sockets:2,maxRequests:7,timeoutMs:1000});t.after(()=>{transport.close();server.close();});
  const rows=await Promise.all(Array.from({length:6},(_,i)=>transport.get(origin,{label:String(i)})));
  assert.ok(rows.every(r=>r.status===200&&r.body==='firstsecond'));assert.ok(rows.some(r=>r.queueMs>10));assert.ok(peak<=2);assert.equal(transport.stats().peakInFlight,2);
  const dropped=await transport.get(origin+'/drop');assert.equal(dropped.status,0);assert.ok(dropped.error);
  await assert.rejects(transport.get(origin),/visitor-request-cap/);assert.equal(transport.rows.length,7);
});

test('virtual visitors overlap for the full hold and failures are drained without an early return',async()=>{
  const started=performance.now();
  const result=await runVisitors({users:5,durationMs:60,rounds:[0,20,40],visit:async()=>{},request:async()=>{}});
  assert.equal(result.peakActive,5);assert.ok(result.allActiveDurationMs>=55);assert.ok(result.lifecycle.every(v=>v.complete&&v.rounds===3));
  assert.ok(performance.now()-started>=55);
  const failed=await runVisitors({users:3,durationMs:50,rounds:[0],visit:async user=>{await new Promise(r=>setTimeout(r,user===0?5:25));if(user===0)throw Error('fixture-failure');},request:async()=>{}});
  assert.equal(failed.lifecycle.length,3);assert.equal(failed.failures.length,3);assert.ok(failed.durationMs>=20);
});

test('expired visitor HTTP dispatch never connects or authenticates subscriber identity',async t=>{
  const previous=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';t.after(()=>{if(previous===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=previous;});
  const logs=[],handler=createHandler({connect:async()=>{throw Error('unexpected-connection');},identity:async()=>{throw Error('unexpected-identity');},observe:r=>logs.push(r)}),result={};
  await handler({method:'GET',query:{workload:'rc4'},headers:{}},{setHeader(){},status(status){result.status=status;return this;},json(data){result.data=data;}});
  assert.equal(result.status,404);assert.equal(logs[0].event,'tpx.public-visitor-load');assert.equal(logs[0].transactions,0);
});

test('paced arrivals still sustain the full simultaneous visitor hold',async()=>{
  const result=await runVisitors({users:5,rampMs:30,roundSpreadMs:10,durationMs:60,rounds:[0,20,60],visit:async()=>{},request:async()=>{}});
  assert.equal(result.peakActive,5);assert.ok(result.allActiveDurationMs>=55);assert.ok(result.lifecycle.every(v=>v.complete&&v.rounds===3));
  assert.ok(result.lifecycle.at(-1).startedMs-result.lifecycle[0].startedMs>=20);
});
